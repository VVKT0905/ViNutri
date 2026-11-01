import { config } from '../config.js';
import { Food } from '../domain/Food.js';
import { NutrientProfile } from '../domain/NutrientProfile.js';
import { AppError } from '../utils/common.js';

/** Client tra cứu sản phẩm đóng gói theo mã vạch trên Open Food Facts (CSDL mở, miễn phí). */
export class OpenFoodFactsClient {
  constructor({ baseUrl = config.openFoodFacts.baseUrl, timeoutMs = config.openFoodFacts.timeoutMs } = {}) {
    this.baseUrl = baseUrl;
    this.timeoutMs = timeoutMs;
  }

  /** @returns {Promise<Food|null>} Food chưa lưu (source = OPEN_FOOD_FACTS) hoặc null nếu không có. */
  async lookup(barcode) {
    const fields = 'code,product_name,product_name_vi,product_name_en,brands,categories,nutriments,serving_quantity,serving_size,image_front_small_url,labels_tags,ingredients_analysis_tags';
    let res;
    try {
      res = await fetch(`${this.baseUrl}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${fields}`, {
        headers: { 'User-Agent': 'ViNutri/1.0 (student project)' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new AppError(503, 'Không kết nối được Open Food Facts. Kiểm tra kết nối mạng.', 'OFF_UNAVAILABLE');
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new AppError(502, `Open Food Facts trả về lỗi ${res.status}`, 'OFF_ERROR');
    const data = await res.json();
    if (data.status !== 1 || !data.product) return null;
    return OpenFoodFactsClient.toFood(barcode, data.product);
  }

  static toFood(barcode, p) {
    const n = p.nutriments || {};
    const g = (key) => Number(n[`${key}_100g`]) || 0;
    let kcal = Number(n['energy-kcal_100g']);
    if (!Number.isFinite(kcal)) kcal = (Number(n['energy_100g']) || 0) / 4.184; // kJ -> kcal
    const sodiumG = n.sodium_100g != null ? Number(n.sodium_100g) : g('salt') / 2.5;
    const nutrients = new NutrientProfile({
      kcal,
      protein: g('proteins'),
      carbs: g('carbohydrates'),
      fat: g('fat'),
      fiber: g('fiber'),
      sugar: g('sugars'),
      sodium: sodiumG * 1000,
      satFat: g('saturated-fat'),
      cholesterol: g('cholesterol') * 1000,
      calcium: g('calcium') * 1000,
      iron: g('iron') * 1000,
      vitaminD: g('vitamin-d') * 1e6,
      vitaminC: g('vitamin-c') * 1000,
    });
    const tags = [...(p.labels_tags || []), ...(p.ingredients_analysis_tags || [])].join(' ');
    const vegan = /en:vegan(?!-status-unknown)/.test(tags) && !/non-vegan/.test(tags);
    const servingG = Number(p.serving_quantity) > 0 ? Number(p.serving_quantity) : 100;
    const isLiquid = /\bml\b|\bl\b/i.test(p.serving_size || '') || /beverages|drinks|boissons/i.test(p.categories || '');
    return new Food({
      name: p.product_name_vi || p.product_name || p.product_name_en || `Sản phẩm ${barcode}`,
      brand: (p.brands || '').split(',')[0]?.trim() || null,
      category: 'Đồ đóng gói',
      kind: 'PACKAGED',
      unit: isLiquid ? 'ml' : 'g',
      servingG,
      servingLabel: p.serving_size || `${servingG} ${isLiquid ? 'ml' : 'g'}`,
      nutrients,
      vegan,
      vegetarian: vegan || /vegetarian(?!-status-unknown)/.test(tags),
      barcode,
      imageUrl: p.image_front_small_url || null,
      source: 'OPEN_FOOD_FACTS',
      isPublic: true,
    });
  }
}
