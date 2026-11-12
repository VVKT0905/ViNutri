import { q } from '../db/database.js';
import { parseJSON } from '../utils/common.js';

/** Hộ gia đình: một người quản lý (owner) + các thành viên (gồm chính owner). */
export class Household {
  constructor({ id = null, ownerId, name, sharedMeals = ['DINNER'], dailyBudgetVnd = 300000, createdAt = null }) {
    Object.assign(this, { id, ownerId, name, sharedMeals, dailyBudgetVnd, createdAt });
  }

  isShared(mealType) {
    return this.sharedMeals.includes(mealType);
  }

  toJSON() {
    return { id: this.id, name: this.name, sharedMeals: this.sharedMeals, dailyBudgetVnd: this.dailyBudgetVnd, createdAt: this.createdAt };
  }

  static fromRow(r) {
    if (!r) return null;
    return new Household({ id: r.id, ownerId: r.owner_id, name: r.name, sharedMeals: parseJSON(r.shared_meals, ['DINNER']), dailyBudgetVnd: r.daily_budget_vnd, createdAt: r.created_at });
  }
}

export const HouseholdRepository = {
  findByOwner(ownerId) {
    return Household.fromRow(q.get('SELECT * FROM households WHERE owner_id = ?', ownerId));
  },

  insert(h) {
    const { lastInsertRowid } = q.run('INSERT INTO households (owner_id, name, shared_meals, daily_budget_vnd) VALUES (?, ?, ?, ?)', h.ownerId, h.name, JSON.stringify(h.sharedMeals), h.dailyBudgetVnd);
    return Household.fromRow(q.get('SELECT * FROM households WHERE id = ?', Number(lastInsertRowid)));
  },

  update(h) {
    q.run('UPDATE households SET name = ?, shared_meals = ?, daily_budget_vnd = ? WHERE id = ?', h.name, JSON.stringify(h.sharedMeals), h.dailyBudgetVnd, h.id);
    return this.findByOwner(h.ownerId);
  },

  /** Thành viên theo thứ tự hiển thị: [{ userId, relation, sortOrder }]. */
  members(householdId) {
    return q
      .all('SELECT user_id, relation, sort_order FROM household_members WHERE household_id = ? ORDER BY sort_order, user_id', householdId)
      .map((r) => ({ userId: r.user_id, relation: r.relation, sortOrder: r.sort_order }));
  },

  addMember(householdId, userId, relation) {
    const next = q.get('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM household_members WHERE household_id = ?', householdId).n;
    q.run('INSERT INTO household_members (household_id, user_id, relation, sort_order) VALUES (?, ?, ?, ?)', householdId, userId, relation, next);
  },

  setRelation(householdId, userId, relation) {
    q.run('UPDATE household_members SET relation = ? WHERE household_id = ? AND user_id = ?', relation, householdId, userId);
  },
};
