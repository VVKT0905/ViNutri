import { GeminiClient } from './geminiClient.js';

/**
 * Chiến lược nhận diện món ăn từ ảnh (mẫu thiết kế Strategy).
 * Kết quả chuẩn: [{ name, nameEn, estimatedGrams, confidence, per100g: {kcal, protein, carbs, fat, fiber, sugar, sodium} }]
 */
export class FoodRecognizer {
  get mode() {
    return 'base';
  }

  // eslint-disable-next-line no-unused-vars
  async recognize(imageBuffer, mimeType) {
    throw new Error('Not implemented');
  }
}

const PROMPT = `Bạn là chuyên gia dinh dưỡng Việt Nam. Hãy nhận diện các món ăn/thực phẩm trong ảnh bữa ăn.
Trả về JSON đúng định dạng:
{"items":[{"name":"tên món tiếng Việt có dấu","nameEn":"english name","estimatedGrams":số gram ước tính của phần trong ảnh,
"confidence":0..1,"per100g":{"kcal":số,"protein":số,"carbs":số,"fat":số,"fiber":số,"sugar":số,"sodium":số mg}}],
"note":"nhận xét ngắn bằng tiếng Việt"}
Quy tắc: tách riêng từng món nhìn thấy (vd: cơm, sườn nướng, trứng ốp la, dưa leo). Ưu tiên tên món Việt phổ biến.
Nếu ảnh không phải đồ ăn, trả {"items":[],"note":"Không nhận diện được món ăn"}.`;

export class GeminiFoodRecognizer extends FoodRecognizer {
  constructor(client = new GeminiClient()) {
    super();
    this.client = client;
  }

  get mode() {
    return 'gemini';
  }

  isAvailable() {
    return this.client.isConfigured();
  }

  async recognize(imageBuffer, mimeType) {
    const out = await this.client.generate([{ text: PROMPT }, { inlineData: { mimeType, data: imageBuffer.toString('base64') } }], { json: true, temperature: 0.2 });
    const items = Array.isArray(out?.items) ? out.items : [];
    return {
      note: typeof out?.note === 'string' ? out.note : '',
      items: items
        .filter((i) => i && typeof i.name === 'string')
        .slice(0, 8)
        .map((i) => ({
          name: i.name.trim(),
          nameEn: String(i.nameEn || ''),
          estimatedGrams: Math.max(5, Math.min(1500, Number(i.estimatedGrams) || 100)),
          confidence: Math.max(0, Math.min(1, Number(i.confidence) || 0.5)),
          per100g: i.per100g || {},
        })),
    };
  }
}

/** Bộ nhận diện giả lập – dùng khi không có API key hoặc Gemini lỗi, để demo luôn chạy được. */
export class MockFoodRecognizer extends FoodRecognizer {
  get mode() {
    return 'mock';
  }

  async recognize(imageBuffer) {
    const samples = [
      [
        { name: 'Cơm tấm sườn', nameEn: 'broken rice with grilled pork chop', estimatedGrams: 450, confidence: 0.6 },
        { name: 'Dưa leo', nameEn: 'cucumber', estimatedGrams: 40, confidence: 0.5 },
      ],
      [{ name: 'Phở bò', nameEn: 'beef pho', estimatedGrams: 650, confidence: 0.6 }],
      [
        { name: 'Cơm trắng', nameEn: 'steamed rice', estimatedGrams: 200, confidence: 0.6 },
        { name: 'Thịt kho trứng', nameEn: 'braised pork with eggs', estimatedGrams: 180, confidence: 0.5 },
        { name: 'Rau muống xào tỏi', nameEn: 'stir-fried water spinach', estimatedGrams: 120, confidence: 0.5 },
      ],
      [{ name: 'Bánh mì thịt', nameEn: 'banh mi sandwich', estimatedGrams: 200, confidence: 0.6 }],
    ];
    const pick = samples[(imageBuffer?.length || 0) % samples.length];
    return { note: 'Chế độ giả lập: kết quả mẫu, không phân tích ảnh thật.', items: pick.map((i) => ({ ...i, per100g: {} })) };
  }
}
