import { NutrientProfile } from './NutrientProfile.js';
import { badRequest, normalizeText, parseJSON, round } from '../utils/common.js';

/** Thực phẩm: nguyên liệu, món ăn hoặc sản phẩm đóng gói. Giá trị dinh dưỡng tính trên 100 g/ml. */
export class Food {
  constructor({
    id = null,
    code = null,
    name,
    brand = null,
    category,
    kind = 'INGREDIENT',
    unit = 'g',
    servingG = 100,
    servingLabel = '100 g',
    nutrients = new NutrientProfile(),
    purine = 'LOW',
    vegan = false,
    vegetarian = false,
    priceVnd = 0,
    barcode = null,
    imageUrl = null,
    aliases = '',
    source = 'SYSTEM',
    ownerId = null,
    isPublic = true,
  }) {
    Object.assign(this, { id, code, name, brand, category, kind, unit, servingG, servingLabel, nutrients, purine, vegan, vegetarian, priceVnd, barcode, imageUrl, aliases, source, ownerId, isPublic });
  }

  /** Quy đổi số lượng người dùng nhập ra gram/ml. */
  toGrams(quantity, unit) {
    const qty = Number(quantity);
    if (!(qty > 0)) throw badRequest('Số lượng phải lớn hơn 0');
    if (unit === 'SERVING') return qty * this.servingG;
    if (unit === 'G' || unit === 'ML') return qty;
    throw badRequest('Đơn vị không hợp lệ');
  }

  nutrientsFor(grams) {
    return this.nutrients.scale(grams / 100);
  }

  priceFor(grams) {
    return Math.round((this.priceVnd * grams) / 100);
  }

  isVisibleTo(user) {
    if (this.isPublic || this.ownerId === user?.id || user?.role === 'ADMIN') return true;
    // thành viên phụ thuộc thấy món riêng của người quản lý gia đình
    return !!user?.managedBy && this.ownerId === user.managedBy;
  }

  canBeEditedBy(user) {
    if (!user) return false;
    if (this.source === 'SYSTEM' || this.source === 'OPEN_FOOD_FACTS') return user.role === 'ADMIN';
    return this.ownerId === user.id || user.role === 'ADMIN';
  }

  /** Tỷ lệ năng lượng từ tinh bột (0..1). */
  carbEnergyRatio() {
    return this.nutrients.energyRatio().carbs;
  }

  /** Có phù hợp chế độ ăn hay không. */
  fitsDiet(dietType) {
    switch (dietType) {
      case 'VEGAN':
        return this.vegan;
      case 'KETO':
        return this.carbEnergyRatio() <= 0.15 || this.nutrients.carbs <= 5;
      case 'LOW_CARB':
        return this.carbEnergyRatio() <= 0.35 || this.nutrients.carbs <= 10;
      default:
        return true;
    }
  }

  /**
   * Ăn chay theo kiểu Phật giáo Việt Nam (ngày rằm, mùng 1): không thịt cá và không trứng; sữa được chấp nhận.
   * Cờ `vegetarian` trong CSDL là "chay có trứng sữa" nên cần loại thêm trứng.
   */
  isChay() {
    if (this.vegan) return true;
    if (!this.vegetarian) return false;
    return !/\btrung\b/.test(normalizeText(`${this.name} ${this.aliases || ''}`));
  }

  /** Các lý do thực phẩm không phù hợp với bệnh lý (rỗng = phù hợp). */
  conflictsWith(conditions = []) {
    const n = this.nutrients;
    const reasons = [];
    if (conditions.includes('DIABETES') && n.sugar > 12) reasons.push('Nhiều đường – hạn chế với người tiểu đường');
    if (conditions.includes('GOUT') && this.purine === 'HIGH') reasons.push('Giàu purin – hạn chế với người bị gút');
    if (conditions.includes('DYSLIPIDEMIA') && (n.cholesterol > 150 || (n.kcal > 0 && (n.satFat * 9) / n.kcal > 0.15))) reasons.push('Nhiều chất béo bão hòa/cholesterol – hạn chế với người mỡ máu cao');
    return reasons;
  }

  toJSON() {
    return {
      id: this.id,
      code: this.code,
      name: this.name,
      brand: this.brand,
      category: this.category,
      kind: this.kind,
      unit: this.unit,
      servingG: round(this.servingG, 1),
      servingLabel: this.servingLabel,
      nutrients: this.nutrients,
      purine: this.purine,
      vegan: this.vegan,
      vegetarian: this.vegetarian,
      isChay: this.isChay(),
      priceVnd: Math.round(this.priceVnd),
      barcode: this.barcode,
      imageUrl: this.imageUrl,
      source: this.source,
      ownerId: this.ownerId,
      isPublic: this.isPublic,
    };
  }

  static fromRow(row) {
    return new Food({
      id: row.id,
      code: row.code,
      name: row.name,
      brand: row.brand,
      category: row.category,
      kind: row.kind,
      unit: row.unit,
      servingG: row.serving_g,
      servingLabel: row.serving_label,
      nutrients: NutrientProfile.fromRow(row),
      purine: row.purine,
      vegan: !!row.vegan,
      vegetarian: !!row.vegetarian,
      priceVnd: row.price_vnd,
      barcode: row.barcode,
      imageUrl: row.image_url,
      aliases: row.aliases,
      source: row.source,
      ownerId: row.owner_id,
      isPublic: !!row.is_public,
    });
  }
}

/** Một dòng nguyên liệu trong công thức. */
export class RecipeIngredient {
  constructor(food, grams) {
    if (!(grams > 0)) throw badRequest('Khối lượng nguyên liệu phải > 0');
    this.food = food;
    this.grams = grams;
  }

  nutrients() {
    return this.food.nutrientsFor(this.grams);
  }

  price() {
    return this.food.priceFor(this.grams);
  }

  toJSON() {
    return { foodId: this.food.id, name: this.food.name, grams: round(this.grams, 1), nutrients: this.nutrients() };
  }
}

/** Công thức món ăn: là một Food (kind = DISH) có danh sách nguyên liệu; dinh dưỡng được tính tự động. */
export class Recipe extends Food {
  constructor(data, { servings = 1, role = 'ONE_DISH', mealTypes = ['BREAKFAST', 'LUNCH', 'DINNER'], instructions = '', ingredients = [] } = {}) {
    super({ ...data, kind: 'DISH' });
    this.servings = servings;
    this.role = role;
    this.mealTypes = mealTypes;
    this.instructions = instructions;
    this.ingredients = ingredients;
  }

  addIngredient(food, grams) {
    this.ingredients.push(new RecipeIngredient(food, grams));
  }

  totalWeight() {
    return this.ingredients.reduce((s, i) => s + i.grams, 0);
  }

  /** Tổng dinh dưỡng cả công thức. */
  totalNutrients() {
    return NutrientProfile.sum(this.ingredients.map((i) => i.nutrients()));
  }

  /** Tính lại dinh dưỡng /100 g, khối lượng 1 khẩu phần, giá và cờ chay từ nguyên liệu. */
  recompute() {
    if (!this.ingredients.length) throw badRequest('Công thức phải có ít nhất 1 nguyên liệu');
    const weight = this.totalWeight();
    this.nutrients = this.totalNutrients().scale(100 / weight);
    this.servingG = weight / this.servings;
    this.priceVnd = (this.ingredients.reduce((s, i) => s + i.price(), 0) * 100) / weight;
    this.vegan = this.ingredients.every((i) => i.food.vegan);
    this.vegetarian = this.ingredients.every((i) => i.food.vegetarian);
    const order = { LOW: 0, MEDIUM: 1, HIGH: 2 };
    this.purine = this.ingredients
      .filter((i) => i.grams >= 20)
      .reduce((max, i) => (order[i.food.purine] > order[max] ? i.food.purine : max), 'LOW');
    return this;
  }

  isChay() {
    return this.ingredients.length ? this.ingredients.every((i) => i.food.isChay()) : super.isChay();
  }

  perServingNutrients() {
    return this.nutrientsFor(this.servingG);
  }

  toJSON() {
    return {
      ...super.toJSON(),
      recipe: {
        servings: this.servings,
        role: this.role,
        mealTypes: this.mealTypes,
        instructions: this.instructions,
        totalWeight: round(this.totalWeight(), 0),
        perServing: this.ingredients.length ? this.perServingNutrients() : null,
        ingredients: this.ingredients,
      },
    };
  }

  static fromRows(foodRow, recipeRow, ingredients = []) {
    const base = Food.fromRow(foodRow);
    return new Recipe(base, {
      servings: recipeRow.servings,
      role: recipeRow.role,
      mealTypes: parseJSON(recipeRow.meal_types, []),
      instructions: recipeRow.instructions,
      ingredients,
    });
  }
}
