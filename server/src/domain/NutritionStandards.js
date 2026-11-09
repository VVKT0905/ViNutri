/**
 * Giá trị tham chiếu (tham khảo Nhu cầu dinh dưỡng khuyến nghị cho người Việt Nam – Bộ Y tế 2016,
 * khuyến nghị WHO về đường/natri và IOM cho vi chất). Chỉ dùng cho mục đích tham khảo.
 */
export const NutritionStandards = {
  /** Nhu cầu vi chất khuyến nghị (RDA) theo giới tính và tuổi. */
  microRDA(gender = 'FEMALE', age = 30) {
    const male = gender === 'MALE';
    // Trẻ em & vị thành niên: IOM Dietary Reference Intakes (RDA)
    if (age <= 3) return { calcium: 700, iron: 7, vitaminD: 15, vitaminC: 15 };
    if (age <= 8) return { calcium: 1000, iron: 10, vitaminD: 15, vitaminC: 25 };
    if (age <= 13) return { calcium: 1300, iron: 8, vitaminD: 15, vitaminC: 45 };
    if (age <= 17) return { calcium: 1300, iron: male ? 11 : 15, vitaminD: 15, vitaminC: male ? 75 : 65 };
    return {
      calcium: age >= 50 ? 1000 : 800, // mg
      iron: male ? 11 : age >= 50 ? 9 : 18, // mg
      vitaminD: age >= 70 ? 20 : 15, // µg
      vitaminC: male ? 90 : 75, // mg
    };
  },

  /** Ngưỡng giới hạn mỗi ngày dựa trên mục tiêu năng lượng và bệnh lý. */
  dailyLimits(target, goal) {
    const dyslip = goal?.hasCondition('DYSLIPIDEMIA');
    return {
      sugar: target.sugarMaxG,
      sodium: target.sodiumMaxMg,
      satFat: target.satFatMaxG,
      cholesterol: dyslip ? 200 : 300,
      highPurineGrams: 100, // gút: tối đa ~100 g thực phẩm giàu purin/ngày
    };
  },

  /** Ngưỡng coi là thiếu hụt kéo dài: trung bình < 70% RDA. */
  DEFICIENCY_RATIO: 0.7,
  /** Số ngày tối thiểu có ghi nhật ký để đánh giá thiếu hụt. */
  MIN_LOGGED_DAYS: 5,
  /** Cửa sổ đánh giá thiếu hụt (ngày). */
  DEFICIENCY_WINDOW_DAYS: 14,
};
