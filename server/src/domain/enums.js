// Các kiểu liệt kê dùng chung trong toàn hệ thống

export const Role = Object.freeze({ USER: 'USER', EXPERT: 'EXPERT', ADMIN: 'ADMIN' });

export const MealType = Object.freeze({
  BREAKFAST: { code: 'BREAKFAST', label: 'Bữa sáng', order: 1 },
  LUNCH: { code: 'LUNCH', label: 'Bữa trưa', order: 2 },
  DINNER: { code: 'DINNER', label: 'Bữa tối', order: 3 },
  SNACK: { code: 'SNACK', label: 'Bữa phụ', order: 4 },
});
export const MEAL_TYPES = Object.keys(MealType);

export const ActivityLevel = Object.freeze({
  SEDENTARY: { factor: 1.2, label: 'Ít vận động (văn phòng)' },
  LIGHT: { factor: 1.375, label: 'Vận động nhẹ (1–3 buổi/tuần)' },
  MODERATE: { factor: 1.55, label: 'Vận động vừa (3–5 buổi/tuần)' },
  ACTIVE: { factor: 1.725, label: 'Vận động nhiều (6–7 buổi/tuần)' },
  VERY_ACTIVE: { factor: 1.9, label: 'Rất nhiều (VĐV, lao động nặng)' },
});

export const GoalType = Object.freeze({
  LOSE_WEIGHT: 'Giảm cân',
  GAIN_MUSCLE: 'Tăng cơ',
  MAINTAIN: 'Duy trì cân nặng',
  MANAGE_CONDITION: 'Quản lý bệnh lý',
});

export const Condition = Object.freeze({
  DIABETES: 'Tiểu đường',
  GOUT: 'Gút (Gout)',
  DYSLIPIDEMIA: 'Mỡ máu cao',
});

export const DietType = Object.freeze({
  NORMAL: 'Thông thường',
  KETO: 'Keto',
  VEGAN: 'Thuần chay (Vegan)',
  LOW_CARB: 'Low-carb',
  INTERMITTENT_FASTING: 'Nhịn ăn gián đoạn (IF)',
});

export const FoodKind = Object.freeze({ INGREDIENT: 'Nguyên liệu', DISH: 'Món ăn', PACKAGED: 'Đóng gói' });
export const FoodSource = Object.freeze({ SYSTEM: 'Hệ thống', USER: 'Người dùng', OPEN_FOOD_FACTS: 'Open Food Facts', AI: 'AI ước tính' });
export const RecipeRole = Object.freeze({ ONE_DISH: 'Món một tô/đĩa', PROTEIN: 'Món mặn', VEG: 'Món rau', SOUP: 'Món canh', SNACK: 'Món phụ' });
export const Unit = Object.freeze({ G: 'gram', ML: 'ml', SERVING: 'khẩu phần' });

export const HealthProvider = Object.freeze({
  APPLE_HEALTH: 'Apple Health',
  GOOGLE_HEALTH_CONNECT: 'Google Health Connect',
  FITBIT: 'Fitbit',
  GARMIN: 'Garmin Connect',
});

export const ConnectionStatus = Object.freeze({ PENDING: 'PENDING', ACCEPTED: 'ACCEPTED', REJECTED: 'REJECTED', REVOKED: 'REVOKED' });
export const AppointmentStatus = Object.freeze({ REQUESTED: 'REQUESTED', CONFIRMED: 'CONFIRMED', CANCELLED: 'CANCELLED', COMPLETED: 'COMPLETED' });
export const ExpertType = Object.freeze({ NUTRITIONIST: 'Chuyên gia dinh dưỡng', DOCTOR: 'Bác sĩ', COACH: 'Huấn luyện viên' });
