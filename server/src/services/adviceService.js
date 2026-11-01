import { GeminiClient } from '../integrations/geminiClient.js';
import { Condition, DietType, GoalType } from '../domain/enums.js';
import { round } from '../utils/common.js';

const gemini = new GeminiClient();

/** Lời khuyên dinh dưỡng bằng ngôn ngữ tự nhiên cho thực đơn: Gemini (nếu có) hoặc luật dự phòng. */
export const AdviceService = {
  isAiAvailable() {
    return gemini.isConfigured();
  },

  async adviseOnPlan(plan, { body, goal, target }, { preferAi = true } = {}) {
    const daily = plan.dailyTotals();
    const avg = (k) => daily.reduce((s, d) => s + d.nutrients[k], 0) / Math.max(daily.length, 1);
    const avgPrice = daily.reduce((s, d) => s + d.priceVnd, 0) / Math.max(daily.length, 1);
    const facts = {
      kcal: Math.round(avg('kcal')),
      protein: round(avg('protein'), 0),
      carbs: round(avg('carbs'), 0),
      fat: round(avg('fat'), 0),
      fiber: round(avg('fiber'), 0),
      sodium: Math.round(avg('sodium')),
      sugar: round(avg('sugar'), 0),
      price: Math.round(avgPrice / 1000) * 1000,
    };
    const dishes = [...new Set(plan.items.filter((i) => i.food.kind === 'DISH').map((i) => i.food.name))].slice(0, 15);

    if (preferAi && gemini.isConfigured()) {
      const prompt = `Bạn là chuyên gia dinh dưỡng. Viết nhận xét NGẮN (tối đa 120 từ, tiếng Việt, 3-5 gạch đầu dòng, giọng thân thiện) cho thực đơn ${daily.length} ngày.
Người dùng: ${body.gender === 'MALE' ? 'nam' : 'nữ'}, ${body.getAge()} tuổi, ${body.weightKg} kg, BMI ${round(body.calcBMI(), 1)}.
Mục tiêu: ${GoalType[goal.goalType]}; chế độ ăn: ${DietType[goal.dietType]}; bệnh lý: ${goal.conditions.map((c) => Condition[c]).join(', ') || 'không'}.
Hạn mức/ngày: ${target.calories} kcal, đạm ${target.proteinG} g, tinh bột ${target.carbsG} g, béo ${target.fatG} g, xơ ${target.fiberG} g, natri ≤ ${target.sodiumMaxMg} mg.
Trung bình thực đơn/ngày: ${facts.kcal} kcal, đạm ${facts.protein} g, tinh bột ${facts.carbs} g, béo ${facts.fat} g, xơ ${facts.fiber} g, đường ${facts.sugar} g, natri ${facts.sodium} mg, chi phí ~${facts.price} đ.
Các món: ${dishes.join(', ')}.
Nêu điểm tốt, điểm cần chú ý (so với hạn mức), 1-2 mẹo chế biến/thay thế cụ thể. Không chẩn đoán bệnh, không dùng markdown đậm.`;
      try {
        return { source: 'gemini', text: await gemini.generate([{ text: prompt }], { temperature: 0.6 }) };
      } catch (err) {
        return { source: 'rules', text: this.ruleBasedAdvice(facts, target, goal), warning: `Gemini lỗi: ${err.message.slice(0, 100)}` };
      }
    }
    return { source: 'rules', text: this.ruleBasedAdvice(facts, target, goal) };
  },

  /** Luật dự phòng khi không có AI: so sánh trung bình thực đơn với hạn mức. */
  ruleBasedAdvice(f, target, goal) {
    const tips = [];
    const pct = (v, t) => Math.round((v / t) * 100);
    tips.push(`- Năng lượng trung bình ${f.kcal} kcal/ngày (${pct(f.kcal, target.calories)}% hạn mức ${target.calories} kcal).`);
    if (f.protein < target.proteinG * 0.9) tips.push('- Đạm hơi thấp: thêm trứng, đậu hũ, ức gà hoặc cá vào bữa chính.');
    else tips.push('- Lượng đạm đạt yêu cầu, giúp no lâu và giữ khối cơ.');
    if (f.fiber < target.fiberG * 0.8) tips.push('- Chất xơ chưa đủ: tăng rau xanh, dùng gạo lứt và trái cây nguyên quả.');
    if (f.sodium > target.sodiumMaxMg) tips.push('- Natri cao: giảm nước mắm/nước dùng, không chan nước lèo hết.');
    if (goal.hasCondition('DIABETES')) tips.push('- Tiểu đường: ăn rau trước, tinh bột sau; ưu tiên gạo lứt, tránh nước ngọt.');
    if (goal.hasCondition('GOUT')) tips.push('- Gút: thực đơn đã loại nội tạng, hải sản giàu purin; uống đủ 2 lít nước/ngày.');
    if (goal.hasCondition('DYSLIPIDEMIA')) tips.push('- Mỡ máu: ưu tiên hấp/luộc, dùng dầu thực vật thay mỡ động vật.');
    tips.push(`- Chi phí ước tính khoảng ${f.price.toLocaleString('vi-VN')} đ/ngày.`);
    return tips.join('\n');
  },
};
