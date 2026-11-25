import { Dependent } from '../domain/User.js';
import { MEAL_TYPES } from '../domain/enums.js';
import { Household, HouseholdRepository } from '../repositories/householdRepository.js';
import { UserRepository } from '../repositories/userRepository.js';
import { ProfileService } from './profileService.js';
import { badRequest, check, forbidden, notFound } from '../utils/common.js';
import { transaction as dbTransaction } from '../db/database.js';

const MAX_MEMBERS = 10;
const BODY_KEYS = ['gender', 'birthDate', 'heightCm', 'weightKg', 'bodyFatPct', 'activityLevel'];
const GOAL_KEYS = ['goalType', 'targetWeightKg', 'weeklyRateKg', 'conditions', 'dietType', 'eatingStart', 'eatingEnd', 'excludedKeywords', 'dailyBudgetVnd', 'vegetarianDays'];
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

/** Chỉ người dùng thật (không phải chuyên gia/quản trị, không phải thành viên phụ thuộc) mới quản lý gia đình. */
function assertOwner(user) {
  if (!user || user.role !== 'USER' || user instanceof Dependent) throw forbidden('Chỉ tài khoản người dùng mới quản lý được gia đình');
}

/** Hồ sơ rút gọn của một thành viên để hiển thị và lập thực đơn. */
function memberView(user, relation, isSelf) {
  const { body, goal, target } = ProfileService.getContext(user.id);
  return {
    id: user.id,
    fullName: user.fullName,
    relation: isSelf ? relation || 'Tôi' : relation,
    isSelf,
    gender: body.gender,
    birthDate: body.birthDate,
    age: body.getAge(),
    isChild: body.isComplete() ? body.isChild() : false,
    heightCm: body.heightCm,
    weightKg: body.weightKg,
    activityLevel: body.activityLevel,
    goalType: goal.goalType,
    conditions: goal.conditions,
    dietType: goal.dietType,
    vegetarianDays: goal.vegetarianDays,
    excludedKeywords: goal.excludedKeywords,
    targetKcal: target?.calories ?? null,
  };
}

export const HouseholdService = {
  MAX_MEMBERS,

  /** Trạng thái gia đình; chưa tạo hộ thì chỉ có chính người dùng. */
  get(owner) {
    assertOwner(owner);
    const household = HouseholdRepository.findByOwner(owner.id);
    if (!household) return { household: null, members: [memberView(owner, 'Tôi', true)] };
    return { household: household.toJSON(), members: this.memberRows(household).map(({ user, relation }) => memberView(user, relation, user.id === owner.id)) };
  },

  /** Tạo hộ khi cần (lần đầu thêm thành viên hoặc lưu cài đặt). */
  ensure(owner) {
    assertOwner(owner);
    const existing = HouseholdRepository.findByOwner(owner.id);
    if (existing) return existing;
    const lastName = owner.fullName.trim().split(/\s+/).slice(-2).join(' ');
    const h = HouseholdRepository.insert(new Household({ ownerId: owner.id, name: `Nhà ${lastName}` }));
    HouseholdRepository.addMember(h.id, owner.id, 'Tôi');
    return h;
  },

  update(owner, data) {
    const h = this.ensure(owner);
    const meals = Array.isArray(data.sharedMeals) ? [...new Set(data.sharedMeals)] : h.sharedMeals;
    for (const m of meals) check.oneOf(m, 'Bữa ăn chung', MEAL_TYPES);
    if (!meals.length) throw badRequest('Chọn ít nhất một bữa ăn chung của cả nhà');
    h.name = check.string(data.name ?? h.name, 'Tên gia đình', { min: 2, max: 60 });
    h.sharedMeals = MEAL_TYPES.filter((m) => meals.includes(m));
    h.dailyBudgetVnd = check.number(data.dailyBudgetVnd ?? h.dailyBudgetVnd, 'Ngân sách đi chợ/ngày', { min: 30000, max: 10000000 });
    HouseholdRepository.update(h);
    return this.get(owner);
  },

  addMember(owner, data) {
    const h = this.ensure(owner);
    if (HouseholdRepository.members(h.id).length >= MAX_MEMBERS) throw badRequest(`Mỗi gia đình tối đa ${MAX_MEMBERS} thành viên`);
    const fullName = check.string(data.fullName, 'Họ tên', { min: 2, max: 100 });
    const relation = check.string(data.relation, 'Quan hệ', { min: 1, max: 30 });
    const dep = dbTransaction(() => {
      const user = UserRepository.createDependent({ ownerId: owner.id, fullName });
      this.saveProfile(user, data);
      HouseholdRepository.addMember(h.id, user.id, relation);
      return user;
    });
    return memberView(dep, relation, false);
  },

  updateMember(owner, id, data) {
    const { household, user } = this.ownMember(owner, id);
    if (user.id === owner.id) throw badRequest('Hồ sơ của bạn sửa ở trang "Hồ sơ & mục tiêu"');
    const fullName = check.string(data.fullName ?? user.fullName, 'Họ tên', { min: 2, max: 100 });
    const relation = check.string(data.relation, 'Quan hệ', { min: 1, max: 30 });
    dbTransaction(() => {
      this.saveProfile(user, data, { merge: true });
      UserRepository.updateName(user.id, fullName);
      HouseholdRepository.setRelation(household.id, user.id, relation);
    });
    return memberView(UserRepository.findById(user.id), relation, false);
  },

  /** Xóa thành viên phụ thuộc: hồ sơ, nhật ký, thực đơn của họ bị xóa theo (ON DELETE CASCADE). */
  removeMember(owner, id) {
    const { user } = this.ownMember(owner, id);
    if (user.id === owner.id) throw badRequest('Không thể tự xóa bản thân khỏi gia đình');
    UserRepository.delete(user.id);
  },

  /** Thành viên kèm ngữ cảnh dinh dưỡng – dùng cho lập thực đơn và chia mâm. */
  members(owner) {
    const household = HouseholdRepository.findByOwner(owner.id);
    if (!household) return { household: null, members: [{ user: owner, relation: 'Tôi', ctx: ProfileService.getContext(owner.id) }] };
    return { household, members: this.memberRows(household).map((m) => ({ ...m, ctx: ProfileService.getContext(m.user.id) })) };
  },

  memberRows(household) {
    return HouseholdRepository.members(household.id)
      .map((m) => ({ user: UserRepository.findById(m.userId), relation: m.relation }))
      .filter((m) => m.user);
  },

  ownMember(owner, id) {
    assertOwner(owner);
    const household = HouseholdRepository.findByOwner(owner.id);
    const memberId = Number(id);
    const row = household && HouseholdRepository.members(household.id).find((m) => m.userId === memberId);
    if (!row) throw notFound('Không tìm thấy thành viên trong gia đình của bạn');
    return { household, user: UserRepository.findById(memberId), relation: row.relation };
  },

  /**
   * Lưu chỉ số + mục tiêu của thành viên. merge = true (khi sửa): giữ nguyên các trường form không gửi
   * (cân nặng mục tiêu, tốc độ, ngân sách, khung giờ ăn, % mỡ...).
   */
  saveProfile(user, data, { merge = false } = {}) {
    if (merge) {
      const { body, goal } = ProfileService.getContext(user.id);
      ProfileService.updateBody(user.id, { ...body.toJSON(), ...pick(data, BODY_KEYS) }, { minAge: 2 });
      ProfileService.updateGoal(user.id, { ...goal.toJSON(), ...pick(data, GOAL_KEYS) });
      return;
    }
    ProfileService.updateBody(user.id, data, { minAge: 2 });
    ProfileService.updateGoal(user.id, {
      goalType: data.goalType ?? 'MAINTAIN',
      targetWeightKg: data.targetWeightKg ?? null,
      weeklyRateKg: data.weeklyRateKg ?? 0.5,
      conditions: data.conditions ?? [],
      dietType: data.dietType ?? 'NORMAL',
      excludedKeywords: data.excludedKeywords ?? [],
      vegetarianDays: data.vegetarianDays ?? 'NONE',
      dailyBudgetVnd: data.dailyBudgetVnd ?? 150000,
    });
  },
};

