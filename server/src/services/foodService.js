import { Food, Recipe, RecipeIngredient } from '../domain/Food.js';
import { NutrientProfile, NUTRIENT_KEYS } from '../domain/NutrientProfile.js';
import { FoodRepository } from '../repositories/foodRepository.js';
import { OpenFoodFactsClient } from '../integrations/openFoodFactsClient.js';
import { GeminiFoodRecognizer, MockFoodRecognizer } from '../integrations/foodRecognizers.js';
import { badRequest, check, forbidden, notFound, textSimilarity } from '../utils/common.js';

const offClient = new OpenFoodFactsClient();
const geminiRecognizer = new GeminiFoodRecognizer();
const mockRecognizer = new MockFoodRecognizer();

const CATEGORIES = ['Ngũ cốc & tinh bột', 'Thịt', 'Hải sản', 'Trứng & sữa', 'Đậu & hạt', 'Rau củ', 'Trái cây', 'Dầu mỡ & gia vị', 'Đồ uống', 'Bánh & đồ ngọt', 'Món ăn', 'Đồ đóng gói'];

function parseNutrients(data) {
  const out = {};
  for (const k of NUTRIENT_KEYS) out[k] = check.number(data?.[k] ?? 0, `Giá trị ${k}`, { min: 0, max: k === 'sodium' || k === 'cholesterol' || k === 'calcium' ? 50000 : 1000 });
  return new NutrientProfile(out);
}

export const FoodService = {
  CATEGORIES,

  search(user, { q = '', category, kind, diet, mine, page = 1, pageSize = 30 }) {
    const size = Math.min(100, Math.max(1, Number(pageSize) || 30));
    const pg = Math.max(1, Number(page) || 1);
    const { total, items } = FoodRepository.search({
      keyword: String(q).slice(0, 100),
      category: category || null,
      kind: kind || null,
      diet: diet || null,
      userId: user.id,
      mineOnly: mine === 'true' || mine === true,
      limit: size,
      offset: (pg - 1) * size,
    });
    return { total, page: pg, pageSize: size, items };
  },

  categories() {
    const counts = new Map(FoodRepository.categories().map((c) => [c.name, c.count]));
    return CATEGORIES.map((name) => ({ name, count: counts.get(name) || 0 }));
  },

  get(user, id) {
    const food = FoodRepository.findById(Number(id));
    if (!food || !food.isVisibleTo(user)) throw notFound('Không tìm thấy thực phẩm');
    return food;
  },

  /** Người dùng tự thêm thực phẩm (riêng tư) / Admin thêm thực phẩm hệ thống (công khai). */
  create(user, data) {
    const isAdmin = user.role === 'ADMIN';
    const food = this.buildFood(data, {
      source: isAdmin ? 'SYSTEM' : 'USER',
      ownerId: isAdmin ? null : user.id,
      isPublic: isAdmin,
    });
    if (food.barcode && FoodRepository.findByBarcode(food.barcode)) throw badRequest('Mã vạch đã tồn tại');
    return FoodRepository.insert(food);
  },

  update(user, id, data) {
    const food = this.get(user, id);
    if (!food.canBeEditedBy(user)) throw forbidden('Bạn không thể sửa thực phẩm này');
    if (food instanceof Recipe) return this.saveRecipe(user, data, food);
    const merged = { ...food.toJSON(), aliases: food.aliases, ...data, nutrients: { ...food.nutrients.rounded(3), ...(data.nutrients || {}) } };
    const updated = this.buildFood(merged, { id: food.id, code: food.code, source: food.source, ownerId: food.ownerId, isPublic: food.isPublic, imageUrl: food.imageUrl });
    if (updated.barcode) {
      const other = FoodRepository.findByBarcode(updated.barcode);
      if (other && other.id !== food.id) throw badRequest('Mã vạch đã tồn tại');
    }
    return FoodRepository.update(updated);
  },

  /** Kiểm tra dữ liệu nhập và tạo đối tượng Food (chưa lưu). */
  buildFood(data, fixed) {
    return new Food({
      ...fixed,
      name: check.string(data.name, 'Tên thực phẩm', { min: 2, max: 120 }),
      brand: check.string(data.brand, 'Thương hiệu', { min: 0, max: 80, optional: true }),
      category: check.oneOf(data.category, 'Danh mục', CATEGORIES),
      kind: check.oneOf(data.kind ?? 'INGREDIENT', 'Loại', ['INGREDIENT', 'PACKAGED']),
      unit: check.oneOf(data.unit ?? 'g', 'Đơn vị', ['g', 'ml']),
      servingG: check.number(data.servingG ?? 100, 'Khẩu phần', { min: 1, max: 3000 }),
      servingLabel: check.string(data.servingLabel ?? '100 g', 'Tên khẩu phần', { min: 1, max: 40 }),
      nutrients: parseNutrients(data.nutrients),
      purine: check.oneOf(data.purine ?? 'LOW', 'Purin', ['LOW', 'MEDIUM', 'HIGH']),
      vegan: !!data.vegan,
      vegetarian: !!data.vegetarian || !!data.vegan,
      priceVnd: check.number(data.priceVnd ?? 0, 'Giá', { min: 0, max: 10000000 }),
      barcode: check.string(data.barcode, 'Mã vạch', { min: 6, max: 20, optional: true }),
      aliases: String(data.aliases || '').slice(0, 300),
    });
  },

  remove(user, id) {
    const food = this.get(user, id);
    if (!food.canBeEditedBy(user)) throw forbidden('Bạn không thể xóa thực phẩm này');
    if (FoodRepository.isReferenced(food.id)) throw badRequest('Thực phẩm đang được dùng trong nhật ký/thực đơn/công thức, không thể xóa');
    FoodRepository.delete(food.id);
  },

  /** Tạo / cập nhật công thức: dinh dưỡng tự tính từ nguyên liệu. */
  saveRecipe(user, data, existing = null) {
    const ingredientsInput = Array.isArray(data.ingredients) ? data.ingredients : [];
    if (!ingredientsInput.length) throw badRequest('Công thức cần ít nhất 1 nguyên liệu');
    if (ingredientsInput.length > 40) throw badRequest('Tối đa 40 nguyên liệu');
    const isAdmin = user.role === 'ADMIN';
    const recipe = new Recipe(
      new Food({
        id: existing?.id ?? null,
        code: existing?.code ?? null,
        name: check.string(data.name, 'Tên món', { min: 2, max: 120 }),
        category: 'Món ăn',
        servingLabel: check.string(data.servingLabel ?? '1 phần', 'Tên khẩu phần', { min: 1, max: 40 }),
        aliases: String(data.aliases || existing?.aliases || '').slice(0, 300),
        source: existing?.source ?? (isAdmin ? 'SYSTEM' : 'USER'),
        ownerId: existing ? existing.ownerId : isAdmin ? null : user.id,
        isPublic: existing ? existing.isPublic : isAdmin,
      }),
      {
        servings: check.number(data.servings ?? 1, 'Số khẩu phần', { min: 1, max: 50 }),
        role: check.oneOf(data.role ?? 'ONE_DISH', 'Vai trò món', ['ONE_DISH', 'PROTEIN', 'VEG', 'SOUP', 'SNACK']),
        mealTypes: (Array.isArray(data.mealTypes) && data.mealTypes.length ? data.mealTypes : ['LUNCH', 'DINNER']).map((m) => check.oneOf(m, 'Bữa', ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'])),
        instructions: String(data.instructions || '').slice(0, 3000),
      },
    );
    for (const ing of ingredientsInput) {
      const food = FoodRepository.findById(Number(ing.foodId));
      if (!food || !food.isVisibleTo(user)) throw badRequest(`Nguyên liệu #${ing.foodId} không tồn tại`);
      if (food.id === recipe.id) throw badRequest('Công thức không thể chứa chính nó');
      recipe.ingredients.push(new RecipeIngredient(food, check.number(ing.grams, `Khối lượng ${food.name}`, { min: 1, max: 10000 })));
    }
    recipe.recompute();
    FoodRepository.saveRecipe(recipe);
    return FoodRepository.findById(recipe.id);
  },

  /** Quét mã vạch: tìm trong CSDL nội bộ -> Open Food Facts -> lưu lại để lần sau dùng ngay. */
  async lookupBarcode(user, barcode) {
    const code = String(barcode || '').replace(/\D/g, '');
    if (code.length < 6 || code.length > 14) throw badRequest('Mã vạch không hợp lệ (EAN-8/EAN-13/UPC)');
    const local = FoodRepository.findByBarcode(code);
    if (local) return { food: local, source: 'local' };
    const fromOff = await offClient.lookup(code);
    if (!fromOff) throw notFound('Không tìm thấy sản phẩm với mã vạch này. Bạn có thể tự thêm thực phẩm mới.');
    if (!fromOff.nutrients.kcal && !fromOff.nutrients.protein && !fromOff.nutrients.carbs) {
      throw notFound('Sản phẩm có trên Open Food Facts nhưng chưa có thông tin dinh dưỡng. Bạn có thể tự thêm.');
    }
    FoodRepository.insert(fromOff);
    return { food: fromOff, source: 'open_food_facts' };
  },

  /** Nhận diện món ăn qua ảnh: Gemini nếu có API key, lỗi/không có key => giả lập. */
  async recognizeImage(user, buffer, mimeType) {
    if (!buffer?.length) throw badRequest('Chưa có ảnh');
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(mimeType)) throw badRequest('Chỉ hỗ trợ ảnh JPG, PNG, WEBP, HEIC');
    let result;
    let mode = 'mock';
    let warning = null;
    if (geminiRecognizer.isAvailable()) {
      try {
        result = await geminiRecognizer.recognize(buffer, mimeType);
        mode = 'gemini';
      } catch (err) {
        warning = `Không gọi được Gemini (${err.message.slice(0, 120)}). Đang dùng kết quả giả lập.`;
      }
    } else {
      warning = 'Chưa cấu hình GEMINI_API_KEY – đang dùng kết quả giả lập.';
    }
    if (!result) result = await mockRecognizer.recognize(buffer, mimeType);

    const items = result.items.map((det) => this.matchDetection(user, det, mode));
    return { mode, warning, note: result.note, items };
  },

  /** Ghép kết quả AI với CSDL; không khớp thì tạo thực phẩm "AI ước tính" riêng cho người dùng. */
  matchDetection(user, det, mode) {
    const candidates = [...FoodRepository.candidatesFor(det.name, user.id), ...(det.nameEn ? FoodRepository.candidatesFor(det.nameEn, user.id) : [])];
    let best = null;
    for (const food of candidates) {
      const s = Math.max(textSimilarity(det.name, food.name), det.nameEn ? textSimilarity(det.nameEn, `${food.name} ${food.aliases}`) * 0.9 : 0, textSimilarity(det.name, `${food.name} ${food.aliases}`) * 0.95);
      const bonus = food.kind === 'DISH' ? 0.05 : 0;
      if (!best || s + bonus > best.score) best = { food, score: s + bonus };
    }
    if (best && best.score >= 0.55) {
      return { detected: det.name, confidence: det.confidence, grams: Math.round(det.estimatedGrams), food: best.food, matchScore: Math.round(best.score * 100) / 100, isNew: false };
    }
    const p = det.per100g || {};
    if (mode === 'gemini' && Number(p.kcal) > 0) {
      const food = FoodRepository.insert(
        new Food({
          name: det.name,
          category: 'Món ăn',
          kind: 'INGREDIENT',
          servingG: Math.round(det.estimatedGrams),
          servingLabel: '1 phần (ước tính)',
          nutrients: new NutrientProfile({ kcal: p.kcal, protein: p.protein, carbs: p.carbs, fat: p.fat, fiber: p.fiber, sugar: p.sugar, sodium: p.sodium }),
          aliases: det.nameEn,
          source: 'AI',
          ownerId: user.id,
          isPublic: false,
        }),
      );
      return { detected: det.name, confidence: det.confidence, grams: Math.round(det.estimatedGrams), food, matchScore: null, isNew: true };
    }
    return { detected: det.name, confidence: det.confidence, grams: Math.round(det.estimatedGrams), food: best?.food ?? null, matchScore: best ? Math.round(best.score * 100) / 100 : null, isNew: false };
  },
};
