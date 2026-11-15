import { q, transaction } from '../db/database.js';
import { Food } from '../domain/Food.js';

const ITEM_SELECT = `SELECT f.*, i.id AS item_id, i.plan_date, i.meal_type, i.member_id, i.grams AS item_grams, i.shared
  FROM family_plan_items i JOIN foods f ON f.id = i.food_id`;

/** Thực đơn gia đình nhiều ngày: mỗi dòng là phần của MỘT thành viên ở MỘT bữa. */
export const FamilyPlanRepository = {
  insert({ householdId, title, startDate, endDate, budgetVnd, items }) {
    return transaction(() => {
      const { lastInsertRowid } = q.run('INSERT INTO family_plans (household_id, title, start_date, end_date, budget_vnd) VALUES (?, ?, ?, ?, ?)', householdId, title, startDate, endDate, budgetVnd);
      const id = Number(lastInsertRowid);
      for (const it of items) {
        q.run('INSERT INTO family_plan_items (family_plan_id, plan_date, meal_type, member_id, food_id, grams, shared) VALUES (?, ?, ?, ?, ?, ?, ?)', id, it.planDate, it.mealType, it.memberId, it.food.id, it.grams, it.shared ? 1 : 0);
      }
      return id;
    });
  },

  findById(id) {
    const plan = q.get('SELECT * FROM family_plans WHERE id = ?', id);
    if (!plan) return null;
    const items = q.all(`${ITEM_SELECT} WHERE i.family_plan_id = ? ORDER BY i.plan_date, i.id`, id).map((r) => ({
      id: r.item_id,
      planDate: r.plan_date,
      mealType: r.meal_type,
      memberId: r.member_id,
      grams: r.item_grams,
      shared: !!r.shared,
      food: Food.fromRow(r),
    }));
    return { id: plan.id, householdId: plan.household_id, title: plan.title, startDate: plan.start_date, endDate: plan.end_date, budgetVnd: plan.budget_vnd, createdAt: plan.created_at, items };
  },

  listByHousehold(householdId) {
    return q
      .all('SELECT id, title, start_date, end_date, created_at FROM family_plans WHERE household_id = ? ORDER BY start_date DESC, id DESC', householdId)
      .map((p) => ({ id: p.id, title: p.title, startDate: p.start_date, endDate: p.end_date, createdAt: p.created_at }));
  },

  delete(id) {
    q.run('DELETE FROM family_plans WHERE id = ?', id);
  },
};

/** Một lần ghi "cả mâm"; các phần ăn nằm trong diary_entries (family_meal_id). */
export const FamilyMealRepository = {
  insert({ householdId, mealDate, mealType, familyPlanId = null, createdBy }) {
    const { lastInsertRowid } = q.run('INSERT INTO family_meals (household_id, meal_date, meal_type, family_plan_id, created_by) VALUES (?, ?, ?, ?, ?)', householdId, mealDate, mealType, familyPlanId, createdBy);
    return Number(lastInsertRowid);
  },

  findById(id) {
    const r = q.get('SELECT * FROM family_meals WHERE id = ?', id);
    return r && { id: r.id, householdId: r.household_id, mealDate: r.meal_date, mealType: r.meal_type, familyPlanId: r.family_plan_id, createdAt: r.created_at };
  },

  listByDate(householdId, date) {
    return q
      .all('SELECT * FROM family_meals WHERE household_id = ? AND meal_date = ? ORDER BY id', householdId, date)
      .map((r) => ({ id: r.id, householdId: r.household_id, mealDate: r.meal_date, mealType: r.meal_type, familyPlanId: r.family_plan_id, createdAt: r.created_at }));
  },

  /** Các phần ăn (dòng nhật ký) của một mâm. */
  shares(familyMealId) {
    return q.all('SELECT user_id, food_id, grams FROM diary_entries WHERE family_meal_id = ? ORDER BY id', familyMealId).map((r) => ({ memberId: r.user_id, foodId: r.food_id, grams: r.grams }));
  },

  delete(id) {
    q.run('DELETE FROM family_meals WHERE id = ?', id);
  },
};
