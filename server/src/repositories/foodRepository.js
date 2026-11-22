import { q, transaction } from '../db/database.js';
import { Food, Recipe, RecipeIngredient } from '../domain/Food.js';
import { normalizeText } from '../utils/common.js';

function searchTextOf(food) {
  return normalizeText(`${food.name} ${food.brand || ''} ${food.aliases || ''} ${food.category}`);
}

function foodParams(food) {
  return {
    code: food.code,
    name: food.name,
    brand: food.brand,
    category: food.category,
    kind: food.kind,
    unit: food.unit,
    serving_g: food.servingG,
    serving_label: food.servingLabel,
    ...food.nutrients.toRow(),
    purine: food.purine,
    vegan: food.vegan ? 1 : 0,
    vegetarian: food.vegetarian ? 1 : 0,
    price_vnd: food.priceVnd,
    barcode: food.barcode,
    image_url: food.imageUrl,
    aliases: food.aliases || '',
    search_text: searchTextOf(food),
    source: food.source,
    owner_id: food.ownerId,
    is_public: food.isPublic ? 1 : 0,
  };
}

const COLUMNS = 'code, name, brand, category, kind, unit, serving_g, serving_label, kcal, protein, carbs, fat, fiber, sugar, sodium, sat_fat, cholesterol, calcium, iron, vitamin_d, vitamin_c, purine, vegan, vegetarian, price_vnd, barcode, image_url, aliases, search_text, source, owner_id, is_public';
const PLACEHOLDERS = COLUMNS.split(', ').map((c) => ':' + c).join(', ');

function loadRecipe(foodRow) {
  const recipeRow = q.get('SELECT * FROM recipes WHERE food_id = ?', foodRow.id);
  if (!recipeRow) return Food.fromRow(foodRow);
  const ingRows = q.all(
    `SELECT f.*, ri.grams AS ri_grams FROM recipe_ingredients ri JOIN foods f ON f.id = ri.ingredient_id WHERE ri.recipe_id = ? ORDER BY ri.id`,
    foodRow.id,
  );
  const ingredients = ingRows.map((r) => new RecipeIngredient(Food.fromRow(r), r.ri_grams));
  return Recipe.fromRows(foodRow, recipeRow, ingredients);
}

export const FoodRepository = {
  /** Trả về Food, hoặc Recipe nếu là món có công thức. */
  findById(id) {
    const row = q.get('SELECT * FROM foods WHERE id = ?', id);
    if (!row) return null;
    return row.kind === 'DISH' ? loadRecipe(row) : Food.fromRow(row);
  },

  findByBarcode(barcode) {
    const row = q.get('SELECT * FROM foods WHERE barcode = ?', barcode);
    return row ? Food.fromRow(row) : null;
  },

  findByCode(code) {
    const row = q.get('SELECT * FROM foods WHERE code = ?', code);
    return row ? Food.fromRow(row) : null;
  },

  /**
   * Tìm kiếm theo tên/thương hiệu/bí danh (không dấu), danh mục, loại, chế độ ăn.
   * Chỉ trả về thực phẩm công khai hoặc của chính người dùng.
   */
  search({ keyword = '', category = null, kind = null, diet = null, userId = null, mineOnly = false, limit = 30, offset = 0 } = {}) {
    const tokens = normalizeText(keyword).split(' ').filter(Boolean).slice(0, 6);
    const where = ['(is_public = 1 OR owner_id = :userId)'];
    const params = { userId, limit, offset };
    tokens.forEach((t, i) => {
      where.push(`search_text LIKE :t${i}`);
      params[`t${i}`] = `%${t}%`;
    });
    if (category) {
      where.push('category = :category');
      params.category = category;
    }
    if (kind) {
      where.push('kind = :kind');
      params.kind = kind;
    }
    if (mineOnly) where.push('owner_id = :userId');
    if (diet === 'VEGAN') where.push('vegan = 1');
    if (diet === 'KETO') where.push('(carbs <= 5 OR (kcal > 0 AND carbs * 4.0 / kcal <= 0.15))');
    if (diet === 'LOW_CARB') where.push('(carbs <= 10 OR (kcal > 0 AND carbs * 4.0 / kcal <= 0.35))');
    params.prefix = tokens.length ? `${tokens.join(' ')}%` : '%';
    const whereSql = where.join(' AND ');
    const total = q.get(`SELECT COUNT(*) AS n FROM foods WHERE ${whereSql}`, Object.fromEntries(Object.entries(params).filter(([k]) => !['limit', 'offset', 'prefix'].includes(k)))).n;
    const rows = q.all(
      `SELECT * FROM foods WHERE ${whereSql}
       ORDER BY (search_text LIKE :prefix) DESC, (source = 'SYSTEM') DESC, length(name) ASC, name ASC
       LIMIT :limit OFFSET :offset`,
      params,
    );
    return { total, items: rows.map(Food.fromRow) };
  },

  categories() {
    return q.all('SELECT category, COUNT(*) AS count FROM foods WHERE is_public = 1 GROUP BY category ORDER BY category').map((r) => ({ name: r.category, count: r.count }));
  },

  insert(food) {
    const { lastInsertRowid } = q.run(`INSERT INTO foods (${COLUMNS}) VALUES (${PLACEHOLDERS})`, foodParams(food));
    food.id = Number(lastInsertRowid);
    return food;
  },

  update(food) {
    const sets = COLUMNS.split(', ').map((c) => `${c} = :${c}`).join(', ');
    q.run(`UPDATE foods SET ${sets} WHERE id = :id`, { ...foodParams(food), id: food.id });
    return food;
  },

  delete(id) {
    q.run('DELETE FROM foods WHERE id = ?', id);
  },

  isReferenced(id) {
    return !!q.get(
      `SELECT 1 FROM diary_entries WHERE food_id = ?1 UNION ALL SELECT 1 FROM meal_plan_items WHERE food_id = ?1 UNION ALL SELECT 1 FROM recipe_ingredients WHERE ingredient_id = ?1 LIMIT 1`,
      id,
    );
  },

  /** Lưu công thức (thêm mới hoặc cập nhật) trong một giao dịch. */
  saveRecipe(recipe) {
    return transaction(() => {
      if (recipe.id) this.update(recipe);
      else this.insert(recipe);
      q.run(
        `INSERT INTO recipes (food_id, servings, role, meal_types, instructions) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(food_id) DO UPDATE SET servings = excluded.servings, role = excluded.role, meal_types = excluded.meal_types, instructions = excluded.instructions`,
        recipe.id,
        recipe.servings,
        recipe.role,
        JSON.stringify(recipe.mealTypes),
        recipe.instructions || '',
      );
      q.run('DELETE FROM recipe_ingredients WHERE recipe_id = ?', recipe.id);
      for (const ing of recipe.ingredients) q.run('INSERT INTO recipe_ingredients (recipe_id, ingredient_id, grams) VALUES (?, ?, ?)', recipe.id, ing.food.id, ing.grams);
      return recipe;
    });
  },

  /** Tất cả công thức (kèm nguyên liệu) mà người dùng được dùng – nguồn cho thuật toán thực đơn. */
  /** Vai trò món trong bữa (PROTEIN/VEG/SOUP/ONE_DISH/SNACK) của các công thức: Map foodId -> role. */
  recipeRoles(foodIds) {
    if (!foodIds.length) return new Map();
    const rows = q.all(`SELECT food_id, role FROM recipes WHERE food_id IN (${foodIds.map(() => '?').join(',')})`, ...foodIds);
    return new Map(rows.map((r) => [r.food_id, r.role]));
  },

  plannableRecipes(userId) {
    // món công khai + món riêng của người dùng + (nếu là thành viên phụ thuộc) món riêng của người quản lý
    const rows = q.all(
      `SELECT f.* FROM foods f JOIN recipes r ON r.food_id = f.id
       WHERE f.is_public = 1 OR f.owner_id = ? OR f.owner_id = (SELECT managed_by FROM users WHERE id = ?)`,
      userId,
      userId,
    );
    return rows.map(loadRecipe);
  },

  /** Thực phẩm đơn lẻ dùng làm cơm/tinh bột, trái cây, sữa trong thực đơn. */
  plannableBasics(codes) {
    if (!codes.length) return [];
    const rows = q.all(`SELECT * FROM foods WHERE code IN (${codes.map(() => '?').join(',')})`, ...codes);
    return rows.map(Food.fromRow);
  },

  listByCategory(categories) {
    const rows = q.all(`SELECT * FROM foods WHERE is_public = 1 AND kind = 'INGREDIENT' AND category IN (${categories.map(() => '?').join(',')})`, ...categories);
    return rows.map(Food.fromRow);
  },

  /** Ứng viên khớp tên cho nhận diện ảnh (lọc sơ bộ bằng từ khóa). */
  candidatesFor(name, userId, limit = 40) {
    const tokens = normalizeText(name).split(' ').filter((t) => t.length >= 2).slice(0, 5);
    if (!tokens.length) return [];
    const ors = tokens.map((_, i) => `search_text LIKE :t${i}`).join(' OR ');
    const params = { userId, limit };
    tokens.forEach((t, i) => (params[`t${i}`] = `%${t}%`));
    return q.all(`SELECT * FROM foods WHERE (is_public = 1 OR owner_id = :userId) AND (${ors}) LIMIT :limit`, params).map(Food.fromRow);
  },
};
