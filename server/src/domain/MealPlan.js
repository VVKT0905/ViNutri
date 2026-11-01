import { NutrientProfile } from './NutrientProfile.js';
import { dateRange, round } from '../utils/common.js';

/** Một món trong thực đơn. */
export class MealPlanItem {
  constructor({ id = null, planId = null, planDate, mealType, food, grams }) {
    Object.assign(this, { id, planId, planDate, mealType, food, grams });
  }

  nutrients() {
    return this.food.nutrientsFor(this.grams);
  }

  price() {
    return this.food.priceFor(this.grams);
  }

  /** Mô tả khẩu phần thân thiện: "1.5 tô (540 g)". */
  portionText() {
    const servings = round(this.grams / this.food.servingG, 2);
    const unit = this.food.unit === 'ml' ? 'ml' : 'g';
    const label = this.food.servingLabel;
    // "1 tô" -> "1.5 tô"; nhãn khác (vd "1/2 quả", "100 g") -> "1.5 × 1/2 quả"
    const text = /^1\s+\D/.test(label) ? `${servings} ${label.replace(/^1\s+/, '')}` : `${servings} × ${label}`;
    return `${text} (${Math.round(this.grams)} ${unit})`;
  }

  toJSON() {
    return {
      id: this.id,
      planDate: this.planDate,
      mealType: this.mealType,
      grams: round(this.grams, 0),
      portion: this.portionText(),
      priceVnd: this.price(),
      food: { id: this.food.id, name: this.food.name, kind: this.food.kind, category: this.food.category, servingG: this.food.servingG, servingLabel: this.food.servingLabel },
      nutrients: this.nutrients(),
    };
  }
}

/** Thực đơn nhiều ngày (tự động sinh hoặc do chuyên gia kê). */
export class MealPlan {
  constructor({ id = null, userId, createdBy, source = 'AUTO', title, startDate, endDate, targetKcal = null, note = null, aiAdvice = null, status = 'ACTIVE', createdAt = null, items = [] }) {
    Object.assign(this, { id, userId, createdBy, source, title, startDate, endDate, targetKcal, note, aiAdvice, status, createdAt, items });
  }

  isPrescribed() {
    return this.source === 'EXPERT';
  }

  dates() {
    return dateRange(this.startDate, this.endDate);
  }

  itemsOn(date) {
    return this.items.filter((i) => i.planDate === date);
  }

  /** Tổng dinh dưỡng và chi phí từng ngày. */
  dailyTotals() {
    return this.dates().map((date) => {
      const items = this.itemsOn(date);
      return { date, nutrients: NutrientProfile.sum(items.map((i) => i.nutrients())), priceVnd: items.reduce((s, i) => s + i.price(), 0) };
    });
  }

  /**
   * Danh sách đi chợ: món có công thức được tách thành nguyên liệu, các món khác giữ nguyên.
   * @param {(foodId:number)=>import('./Food.js').Recipe|null} recipeLookup
   */
  groceryList(recipeLookup) {
    const acc = new Map();
    const addFood = (food, grams) => {
      const cur = acc.get(food.id) || { food, grams: 0 };
      cur.grams += grams;
      acc.set(food.id, cur);
    };
    for (const item of this.items) {
      const recipe = item.food.kind === 'DISH' ? recipeLookup(item.food.id) : null;
      if (recipe && recipe.ingredients.length) {
        const factor = item.grams / recipe.totalWeight();
        for (const ing of recipe.ingredients) addFood(ing.food, ing.grams * factor);
      } else {
        addFood(item.food, item.grams);
      }
    }
    return [...acc.values()]
      .map(({ food, grams }) => ({ foodId: food.id, name: food.name, category: food.category, unit: food.unit, grams: Math.ceil(grams / 5) * 5, priceVnd: food.priceFor(grams) }))
      .sort((a, b) => a.category.localeCompare(b.category, 'vi') || a.name.localeCompare(b.name, 'vi'));
  }

  toJSON() {
    const { items, ...rest } = this;
    const daily = this.dailyTotals();
    const avgKcal = daily.length ? daily.reduce((s, d) => s + d.nutrients.kcal, 0) / daily.length : 0;
    return { ...rest, avgKcal: Math.round(avgKcal), days: daily.map((d) => ({ ...d, items: this.itemsOn(d.date) })) };
  }

  static fromRow(r, items = []) {
    return new MealPlan({
      id: r.id,
      userId: r.user_id,
      createdBy: r.created_by,
      source: r.source,
      title: r.title,
      startDate: r.start_date,
      endDate: r.end_date,
      targetKcal: r.target_kcal,
      note: r.note,
      aiAdvice: r.ai_advice,
      status: r.status,
      createdAt: r.created_at,
      items,
    });
  }
}
