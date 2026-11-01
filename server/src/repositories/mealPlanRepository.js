import { q, transaction } from '../db/database.js';
import { Food } from '../domain/Food.js';
import { MealPlan, MealPlanItem } from '../domain/MealPlan.js';

function loadItems(planId) {
  return q
    .all(
      `SELECT f.*, i.id AS item_id, i.plan_id, i.plan_date, i.meal_type, i.grams AS item_grams
       FROM meal_plan_items i JOIN foods f ON f.id = i.food_id WHERE i.plan_id = ? ORDER BY i.plan_date, i.id`,
      planId,
    )
    .map((r) => new MealPlanItem({ id: r.item_id, planId: r.plan_id, planDate: r.plan_date, mealType: r.meal_type, food: Food.fromRow(r), grams: r.item_grams }));
}

export const MealPlanRepository = {
  insert(plan) {
    return transaction(() => {
      const { lastInsertRowid } = q.run(
        'INSERT INTO meal_plans (user_id, created_by, source, title, start_date, end_date, target_kcal, note, ai_advice, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        plan.userId,
        plan.createdBy,
        plan.source,
        plan.title,
        plan.startDate,
        plan.endDate,
        plan.targetKcal,
        plan.note,
        plan.aiAdvice,
        plan.status,
      );
      const id = Number(lastInsertRowid);
      for (const it of plan.items) q.run('INSERT INTO meal_plan_items (plan_id, plan_date, meal_type, food_id, grams) VALUES (?, ?, ?, ?, ?)', id, it.planDate, it.mealType, it.food.id, it.grams);
      return this.findById(id);
    });
  },

  findById(id) {
    const r = q.get('SELECT * FROM meal_plans WHERE id = ?', id);
    return r ? MealPlan.fromRow(r, loadItems(id)) : null;
  },

  listByUser(userId) {
    return q.all("SELECT * FROM meal_plans WHERE user_id = ? AND status <> 'ARCHIVED' ORDER BY created_at DESC, id DESC", userId).map((r) => MealPlan.fromRow(r, loadItems(r.id)));
  },

  /** Thực đơn đang áp dụng chứa ngày cho trước (ưu tiên thực đơn chuyên gia kê). */
  activeOn(userId, date) {
    const r = q.get(
      "SELECT * FROM meal_plans WHERE user_id = ? AND status = 'ACTIVE' AND ? BETWEEN start_date AND end_date ORDER BY (source = 'EXPERT') DESC, created_at DESC LIMIT 1",
      userId,
      date,
    );
    return r ? MealPlan.fromRow(r, loadItems(r.id)) : null;
  },

  setAdvice(id, advice) {
    q.run('UPDATE meal_plans SET ai_advice = ? WHERE id = ?', advice, id);
  },

  setStatus(id, status) {
    q.run('UPDATE meal_plans SET status = ? WHERE id = ?', status, id);
  },

  delete(id) {
    q.run('DELETE FROM meal_plans WHERE id = ?', id);
  },

  groceryChecks(planId) {
    return new Set(q.all('SELECT food_id FROM grocery_checks WHERE plan_id = ? AND checked = 1', planId).map((r) => r.food_id));
  },

  setGroceryCheck(planId, foodId, checked) {
    q.run(
      'INSERT INTO grocery_checks (plan_id, food_id, checked) VALUES (?, ?, ?) ON CONFLICT(plan_id, food_id) DO UPDATE SET checked = excluded.checked',
      planId,
      foodId,
      checked ? 1 : 0,
    );
  },
};
