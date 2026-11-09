import { q } from '../db/database.js';
import { BodyProfile } from '../domain/BodyProfile.js';
import { Goal } from '../domain/Goal.js';
import { NutritionTarget } from '../domain/NutritionTarget.js';

export const ProfileRepository = {
  getBody(userId) {
    return BodyProfile.fromRow(q.get('SELECT * FROM body_profiles WHERE user_id = ?', userId), userId);
  },

  saveBody(p) {
    q.run(
      `INSERT INTO body_profiles (user_id, gender, birth_date, height_cm, weight_kg, body_fat_pct, activity_level, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET gender = excluded.gender, birth_date = excluded.birth_date, height_cm = excluded.height_cm,
         weight_kg = excluded.weight_kg, body_fat_pct = excluded.body_fat_pct, activity_level = excluded.activity_level, updated_at = excluded.updated_at`,
      p.userId,
      p.gender,
      p.birthDate,
      p.heightCm,
      p.weightKg,
      p.bodyFatPct,
      p.activityLevel,
    );
  },

  getGoal(userId) {
    return Goal.fromRow(q.get('SELECT * FROM goals WHERE user_id = ?', userId), userId);
  },

  saveGoal(g) {
    q.run(
      `INSERT INTO goals (user_id, goal_type, target_weight_kg, weekly_rate_kg, conditions, diet_type, eating_start, eating_end, excluded_keywords, daily_budget_vnd, vegetarian_days, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET goal_type = excluded.goal_type, target_weight_kg = excluded.target_weight_kg, weekly_rate_kg = excluded.weekly_rate_kg,
         conditions = excluded.conditions, diet_type = excluded.diet_type, eating_start = excluded.eating_start, eating_end = excluded.eating_end,
         excluded_keywords = excluded.excluded_keywords, daily_budget_vnd = excluded.daily_budget_vnd,
         vegetarian_days = excluded.vegetarian_days, updated_at = excluded.updated_at`,
      g.userId,
      g.goalType,
      g.targetWeightKg,
      g.weeklyRateKg,
      JSON.stringify(g.conditions),
      g.dietType,
      g.eatingStart,
      g.eatingEnd,
      JSON.stringify(g.excludedKeywords),
      g.dailyBudgetVnd,
      g.vegetarianDays ?? 'NONE',
    );
  },

  getTarget(userId) {
    return NutritionTarget.fromRow(q.get('SELECT * FROM nutrition_targets WHERE user_id = ?', userId));
  },

  saveTarget(t) {
    const r = t.toRow();
    q.run(
      `INSERT INTO nutrition_targets (user_id, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_max_g, sodium_max_mg, sat_fat_max_g, water_ml, is_custom, updated_at)
       VALUES (:user_id, :calories, :protein_g, :carbs_g, :fat_g, :fiber_g, :sugar_max_g, :sodium_max_mg, :sat_fat_max_g, :water_ml, :is_custom, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET calories = excluded.calories, protein_g = excluded.protein_g, carbs_g = excluded.carbs_g, fat_g = excluded.fat_g,
         fiber_g = excluded.fiber_g, sugar_max_g = excluded.sugar_max_g, sodium_max_mg = excluded.sodium_max_mg, sat_fat_max_g = excluded.sat_fat_max_g,
         water_ml = excluded.water_ml, is_custom = excluded.is_custom, updated_at = excluded.updated_at`,
      r,
    );
  },

  getSettings(userId) {
    let row = q.get('SELECT * FROM user_settings WHERE user_id = ?', userId);
    if (!row) {
      q.run('INSERT OR IGNORE INTO user_settings (user_id) VALUES (?)', userId);
      row = q.get('SELECT * FROM user_settings WHERE user_id = ?', userId);
    }
    return {
      waterReminderEnabled: !!row.water_reminder_enabled,
      waterIntervalMin: row.water_interval_min,
      reminderStart: row.reminder_start,
      reminderEnd: row.reminder_end,
      countExerciseKcal: !!row.count_exercise_kcal,
      aiAdviceEnabled: !!row.ai_advice_enabled,
    };
  },

  saveSettings(userId, s) {
    q.run(
      `UPDATE user_settings SET water_reminder_enabled = ?, water_interval_min = ?, reminder_start = ?, reminder_end = ?, count_exercise_kcal = ?, ai_advice_enabled = ? WHERE user_id = ?`,
      s.waterReminderEnabled ? 1 : 0,
      s.waterIntervalMin,
      s.reminderStart,
      s.reminderEnd,
      s.countExerciseKcal ? 1 : 0,
      s.aiAdviceEnabled ? 1 : 0,
      userId,
    );
  },
};
