import { HealthMetric } from '../domain/Activity.js';
import { addDays, hashString, seededRandom } from '../utils/common.js';

/**
 * Adapter (mẫu thiết kế Adapter) chuẩn hóa dữ liệu từ các nền tảng sức khỏe.
 * Bản hiện tại là GIẢ LẬP: sinh dữ liệu ổn định theo người dùng + ngày, vì API thật
 * (HealthKit, Health Connect, Fitbit Web API, Garmin Health API) yêu cầu ứng dụng di động
 * hoặc tài khoản đối tác. Khi tích hợp thật chỉ cần viết lớp con mới cùng giao diện.
 */
export class HealthProviderAdapter {
  constructor(code, displayName) {
    this.code = code;
    this.displayName = displayName;
    this.isSimulated = true;
  }

  /** @returns {Promise<{metrics: HealthMetric[], workouts: Array<{date:string, exerciseCode:string, durationMin:number}>}>} */
  async fetchRange(userId, from, to) {
    const metrics = [];
    const workouts = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const rand = seededRandom(hashString(`${this.code}:${userId}:${d}`));
      const steps = Math.round(this.baseSteps() + rand() * 6000);
      metrics.push(
        new HealthMetric({
          metricDate: d,
          provider: this.code,
          steps,
          avgHeartRate: Math.round(72 + rand() * 14),
          restingHeartRate: Math.round(58 + rand() * 10),
          activeKcal: Math.round(steps * 0.04),
        }),
      );
      if (rand() < 0.45) {
        const w = this.workoutPool()[Math.floor(rand() * this.workoutPool().length)];
        workouts.push({ date: d, exerciseCode: w, durationMin: 20 + Math.round(rand() * 4) * 10 });
      }
    }
    return { metrics, workouts };
  }

  baseSteps() {
    return 4000;
  }

  workoutPool() {
    return ['walking', 'running_8', 'cycling'];
  }
}

export class AppleHealthAdapter extends HealthProviderAdapter {
  constructor() {
    super('APPLE_HEALTH', 'Apple Health');
  }
}

export class GoogleHealthConnectAdapter extends HealthProviderAdapter {
  constructor() {
    super('GOOGLE_HEALTH_CONNECT', 'Google Health Connect');
  }
}

export class FitbitAdapter extends HealthProviderAdapter {
  constructor() {
    super('FITBIT', 'Fitbit');
  }

  baseSteps() {
    return 5500;
  }
}

export class GarminAdapter extends HealthProviderAdapter {
  constructor() {
    super('GARMIN', 'Garmin Connect');
  }

  workoutPool() {
    return ['running_8', 'running_10', 'cycling', 'swimming'];
  }
}

export const HEALTH_ADAPTERS = {
  APPLE_HEALTH: new AppleHealthAdapter(),
  GOOGLE_HEALTH_CONNECT: new GoogleHealthConnectAdapter(),
  FITBIT: new FitbitAdapter(),
  GARMIN: new GarminAdapter(),
};
