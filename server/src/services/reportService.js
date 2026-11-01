import path from 'node:path';
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { config } from '../config.js';
import { NutrientProfile, NUTRIENT_META } from '../domain/NutrientProfile.js';
import { NutritionStandards } from '../domain/NutritionStandards.js';
import { MealType, GoalType, DietType, Condition } from '../domain/enums.js';
import { DiaryRepository, WaterRepository } from '../repositories/trackingRepository.js';
import { ExerciseRepository, MeasurementRepository } from '../repositories/activityRepository.js';
import { UserRepository } from '../repositories/userRepository.js';
import { ProfileService } from './profileService.js';
import { addDays, badRequest, check, dateRange, daysBetween, round, todayISO } from '../utils/common.js';

const MICROS = ['calcium', 'iron', 'vitaminD', 'vitaminC', 'fiber'];
const fmtDate = (iso) => iso.split('-').reverse().join('/');

export const ReportService = {
  /** Tổng hợp báo cáo dinh dưỡng trong khoảng ngày. */
  build(userId, { from, to } = {}) {
    const end = check.date(to || todayISO());
    const start = check.date(from || addDays(end, -6));
    if (start > end) throw badRequest('Khoảng ngày không hợp lệ');
    if (daysBetween(start, end) > 366) throw badRequest('Tối đa 1 năm mỗi báo cáo');

    const user = UserRepository.findById(userId);
    const { body, goal, target } = ProfileService.getContext(userId);
    const entries = DiaryRepository.listRange(userId, start, end);
    const water = new Map(WaterRepository.dailyTotals(userId, start, end).map((r) => [r.log_date, r.ml]));
    const workouts = ExerciseRepository.listWorkouts(userId, start, end);
    const measurements = MeasurementRepository.list(userId, start, end);

    const byDate = new Map();
    for (const e of entries) {
      if (!byDate.has(e.logDate)) byDate.set(e.logDate, []);
      byDate.get(e.logDate).push(e);
    }
    const daily = dateRange(start, end).map((date) => {
      const list = byDate.get(date) || [];
      const n = NutrientProfile.sum(list.map((e) => e.nutrients()));
      return {
        date,
        logged: list.length > 0,
        ...n.rounded(),
        waterMl: Math.round(water.get(date) || 0),
        burnedKcal: Math.round(workouts.filter((w) => w.logDate === date).reduce((s, w) => s + w.caloriesBurned, 0)),
      };
    });
    const loggedDays = daily.filter((d) => d.logged);
    const avg = (k) => (loggedDays.length ? loggedDays.reduce((s, d) => s + d[k], 0) / loggedDays.length : 0);
    const averages = {};
    for (const k of Object.keys(NUTRIENT_META)) averages[k] = round(avg(k), 1);
    averages.waterMl = Math.round(avg('waterMl'));
    averages.burnedKcal = Math.round(daily.reduce((s, d) => s + d.burnedKcal, 0) / daily.length);

    const rda = body.isComplete() ? { ...NutritionStandards.microRDA(body.gender, body.getAge(end)), fiber: target?.fiberG ?? 25 } : null;
    const microBalance = rda
      ? MICROS.map((k) => ({ key: k, label: NUTRIENT_META[k].label, unit: NUTRIENT_META[k].unit, avg: averages[k], rda: rda[k], pct: Math.round((averages[k] / rda[k]) * 100) }))
      : [];
    const enoughData = loggedDays.length >= Math.min(NutritionStandards.MIN_LOGGED_DAYS, daily.length);
    const deficiencies = enoughData ? microBalance.filter((m) => m.pct < NutritionStandards.DEFICIENCY_RATIO * 100) : [];

    const macroAvg = new NutrientProfile(averages).energyRatio();
    const excessDays = target
      ? {
          kcal: loggedDays.filter((d) => d.kcal > target.calories * 1.1).length,
          sugar: loggedDays.filter((d) => d.sugar > target.sugarMaxG).length,
          sodium: loggedDays.filter((d) => d.sodium > target.sodiumMaxMg).length,
          satFat: loggedDays.filter((d) => d.satFat > target.satFatMaxG).length,
        }
      : null;

    const foodAgg = new Map();
    for (const e of entries) {
      const cur = foodAgg.get(e.food.id) || { name: e.food.name, times: 0, grams: 0, kcal: 0 };
      cur.times++;
      cur.grams += e.grams;
      cur.kcal += e.nutrients().kcal;
      foodAgg.set(e.food.id, cur);
    }
    const topFoods = [...foodAgg.values()].sort((a, b) => b.kcal - a.kcal).slice(0, 10).map((f) => ({ ...f, grams: Math.round(f.grams), kcal: Math.round(f.kcal) }));

    const mealKcal = {};
    for (const m of Object.keys(MealType)) mealKcal[m] = entries.filter((e) => e.mealType === m).reduce((s, e) => s + e.nutrients().kcal, 0);
    const mealTotal = Object.values(mealKcal).reduce((s, v) => s + v, 0) || 1;
    const mealDistribution = Object.fromEntries(Object.entries(mealKcal).map(([k, v]) => [k, Math.round((v / mealTotal) * 100)]));

    const withWeight = measurements.filter((m) => m.weightKg != null);
    const weight = withWeight.length ? { first: withWeight[0].weightKg, last: withWeight.at(-1).weightKg, change: round(withWeight.at(-1).weightKg - withWeight[0].weightKg, 1), points: withWeight.map((m) => ({ date: m.measuredOn, weightKg: m.weightKg })) } : null;

    return {
      user: { id: user.id, fullName: user.fullName, email: user.email },
      profile: body.isComplete() ? { gender: body.gender, age: body.getAge(end), heightCm: body.heightCm, weightKg: body.weightKg, ...body.summary() } : null,
      goal: { goalType: goal.goalType, dietType: goal.dietType, conditions: goal.conditions },
      period: { from: start, to: end, days: daily.length, loggedDays: loggedDays.length },
      target,
      averages,
      macroBalance: { actual: { protein: Math.round(macroAvg.protein * 100), carbs: Math.round(macroAvg.carbs * 100), fat: Math.round(macroAvg.fat * 100) }, target: target?.macroPercents() ?? null },
      adherence: target ? { withinKcal: loggedDays.filter((d) => Math.abs(d.kcal - target.calories) <= target.calories * 0.1).length } : null,
      excessDays,
      microBalance,
      deficiencies,
      enoughData,
      topFoods,
      mealDistribution,
      weight,
      workouts: { count: workouts.length, totalMin: Math.round(workouts.reduce((s, w) => s + w.durationMin, 0)), totalKcal: Math.round(workouts.reduce((s, w) => s + w.caloriesBurned, 0)) },
      daily,
      _entries: entries,
      _workouts: workouts,
    };
  },

  publicView(report) {
    const { _entries, _workouts, ...rest } = report;
    return rest;
  },

  // =================== Xuất PDF ===================
  exportPdf(report) {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 44, info: { Title: `Bao cao dinh duong ${report.user.fullName}`, Author: 'ViNutri' } });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.registerFont('regular', path.join(config.fontsDir, 'BeVietnamPro-Regular.ttf'));
      doc.registerFont('bold', path.join(config.fontsDir, 'BeVietnamPro-Bold.ttf'));
      const green = '#1f7a4d';
      const gray = '#5b6470';
      const W = doc.page.width - 88;

      // Tiêu đề
      doc.rect(0, 0, doc.page.width, 86).fill(green);
      doc.fill('#ffffff').font('bold').fontSize(20).text('ViNutri – Báo cáo dinh dưỡng', 44, 24);
      doc.font('regular').fontSize(10).text(`${report.user.fullName}  •  ${fmtDate(report.period.from)} – ${fmtDate(report.period.to)}  •  ${report.period.loggedDays}/${report.period.days} ngày có nhật ký`, 44, 54);
      doc.fill('#000000').moveDown(2);
      let y = 104;

      const section = (title) => {
        if (y > doc.page.height - 140) {
          doc.addPage();
          y = 50;
        }
        doc.font('bold').fontSize(12.5).fill(green).text(title, 44, y);
        y += 20;
        doc.fill('#000000');
      };
      const row = (cells, widths, { bold = false, shade = false } = {}) => {
        if (y > doc.page.height - 60) {
          doc.addPage();
          y = 50;
        }
        if (shade) doc.rect(44, y - 3, W, 17).fill('#eef6f1').fill('#000000');
        let x = 44;
        doc.font(bold ? 'bold' : 'regular').fontSize(9.5);
        cells.forEach((c, i) => {
          doc.text(String(c), x + 3, y, { width: widths[i] - 6, align: i === 0 ? 'left' : 'right', lineBreak: false });
          x += widths[i];
        });
        y += 17;
      };

      // Hồ sơ
      section('1. Thông tin người dùng');
      const p = report.profile;
      const info = [
        ['Mục tiêu', GoalType[report.goal.goalType]],
        ['Chế độ ăn', DietType[report.goal.dietType]],
        ['Bệnh lý', report.goal.conditions.map((c) => Condition[c]).join(', ') || 'Không'],
      ];
      if (p) info.unshift(['Chỉ số', `${p.gender === 'MALE' ? 'Nam' : 'Nữ'}, ${p.age} tuổi, ${p.heightCm} cm, ${p.weightKg} kg – BMI ${p.bmi} (${p.bmiCategory?.label}), BMR ${p.bmr}, TDEE ${p.tdee} kcal`]);
      for (const [k, v] of info) {
        doc.font('bold').fontSize(9.5).text(`${k}: `, 44, y, { continued: true }).font('regular').text(v, { width: W });
        y = doc.y + 3;
      }
      y += 8;

      // Bảng trung bình vs hạn mức
      section('2. Trung bình mỗi ngày so với hạn mức');
      const t = report.target;
      const widths = [200, 105, 105, W - 410];
      row(['Chỉ số', 'Trung bình', 'Hạn mức', 'Đạt'], widths, { bold: true, shade: true });
      const lines = t
        ? [
            ['Năng lượng (kcal)', report.averages.kcal, t.calories],
            ['Chất đạm (g)', report.averages.protein, t.proteinG],
            ['Tinh bột (g)', report.averages.carbs, t.carbsG],
            ['Chất béo (g)', report.averages.fat, t.fatG],
            ['Chất xơ (g)', report.averages.fiber, t.fiberG],
            ['Đường (g, tối đa)', report.averages.sugar, t.sugarMaxG],
            ['Natri (mg, tối đa)', report.averages.sodium, t.sodiumMaxMg],
            ['Béo bão hòa (g, tối đa)', report.averages.satFat, t.satFatMaxG],
            ['Nước (ml)', report.averages.waterMl, t.waterMl],
          ]
        : [];
      for (const [label, a, lim] of lines) row([label, round(a, 0), round(lim, 0), `${Math.round((a / lim) * 100)}%`], widths);
      y += 6;

      // Biểu đồ năng lượng theo ngày
      section('3. Năng lượng nạp vào theo ngày');
      const chartH = 120;
      const days = report.daily.slice(-31);
      const maxK = Math.max(t?.calories || 0, ...days.map((d) => d.kcal), 500) * 1.1;
      const barW = W / days.length;
      doc.lineWidth(0.5).strokeColor('#cccccc').moveTo(44, y + chartH).lineTo(44 + W, y + chartH).stroke();
      days.forEach((d, i) => {
        const h = (d.kcal / maxK) * chartH;
        const over = t && d.kcal > t.calories * 1.1;
        doc.rect(44 + i * barW + barW * 0.15, y + chartH - h, barW * 0.7, h).fill(over ? '#d9822b' : green);
        if (days.length <= 14 || i % Math.ceil(days.length / 10) === 0) doc.fill(gray).font('regular').fontSize(7).text(d.date.slice(8, 10) + '/' + d.date.slice(5, 7), 44 + i * barW, y + chartH + 3, { width: barW, align: 'center', lineBreak: false });
      });
      if (t) {
        const ty = y + chartH - (t.calories / maxK) * chartH;
        doc.strokeColor('#c0392b').dash(3, { space: 2 }).moveTo(44, ty).lineTo(44 + W, ty).stroke().undash();
        doc.fill('#c0392b').fontSize(7.5).text(`Hạn mức ${t.calories} kcal`, 44 + W - 110, ty - 11, { width: 110, align: 'right' });
      }
      doc.fill('#000000');
      y += chartH + 24;

      // Vi chất
      section('4. Cân bằng vi chất (trung bình/ngày so với nhu cầu khuyến nghị)');
      for (const m of report.microBalance) {
        if (y > doc.page.height - 60) {
          doc.addPage();
          y = 50;
        }
        doc.font('regular').fontSize(9.5).fill('#000000').text(`${m.label}`, 44, y, { width: 120 });
        const bw = W - 240;
        doc.rect(170, y + 2, bw, 9).fill('#e5e7eb');
        doc.rect(170, y + 2, Math.min(bw, (bw * m.pct) / 100), 9).fill(m.pct < 70 ? '#d64545' : m.pct < 100 ? '#d9a02b' : green);
        doc.fill('#000000').text(`${m.avg} / ${m.rda} ${m.unit} (${m.pct}%)`, 170 + bw + 6, y, { width: 120 });
        y += 17;
      }
      y += 4;
      if (report.deficiencies.length) {
        doc.font('bold').fontSize(9.5).fill('#d64545').text(`Cảnh báo thiếu hụt: ${report.deficiencies.map((d) => d.label).join(', ')} – trung bình dưới 70% nhu cầu.`, 44, y, { width: W });
        y = doc.y + 6;
      } else if (!report.enoughData) {
        doc.font('regular').fontSize(9).fill(gray).text('Chưa đủ số ngày ghi nhật ký để đánh giá thiếu hụt kéo dài.', 44, y, { width: W });
        y = doc.y + 6;
      }
      doc.fill('#000000');

      // Món ăn nhiều năng lượng nhất
      section('5. Thực phẩm đóng góp nhiều năng lượng nhất');
      const w2 = [W - 240, 70, 80, 90];
      row(['Thực phẩm', 'Số lần', 'Tổng (g)', 'Tổng kcal'], w2, { bold: true, shade: true });
      for (const f of report.topFoods) row([f.name, f.times, f.grams, f.kcal], w2);
      y += 6;

      section('6. Vận động & cân nặng');
      doc.font('regular').fontSize(9.5).text(`Số buổi tập: ${report.workouts.count} – tổng ${report.workouts.totalMin} phút, đốt ${report.workouts.totalKcal} kcal.`, 44, y);
      y = doc.y + 3;
      if (report.weight) doc.text(`Cân nặng: ${report.weight.first} kg → ${report.weight.last} kg (${report.weight.change > 0 ? '+' : ''}${report.weight.change} kg).`, 44, y);
      y = doc.y + 14;
      doc.font('regular').fontSize(8).fill(gray).text(`Tạo bởi ViNutri ngày ${fmtDate(todayISO())}. Số liệu dinh dưỡng là giá trị tham khảo, không thay thế tư vấn y khoa.`, 44, y, { width: W });
      doc.end();
    });
  },

  // =================== Xuất Excel ===================
  async exportExcel(report) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'ViNutri';
    wb.created = new Date();
    const header = (ws) => {
      ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F7A4D' } };
      ws.views = [{ state: 'frozen', ySplit: 1 }];
    };

    const s1 = wb.addWorksheet('Tổng quan');
    s1.columns = [
      { header: 'Mục', key: 'k', width: 34 },
      { header: 'Giá trị', key: 'v', width: 22 },
      { header: 'Hạn mức / Nhu cầu', key: 't', width: 22 },
      { header: '% đạt', key: 'p', width: 10 },
    ];
    header(s1);
    const t = report.target;
    s1.addRow({ k: 'Người dùng', v: report.user.fullName });
    s1.addRow({ k: 'Khoảng thời gian', v: `${fmtDate(report.period.from)} – ${fmtDate(report.period.to)}` });
    s1.addRow({ k: 'Số ngày có nhật ký', v: `${report.period.loggedDays}/${report.period.days}` });
    if (t) {
      for (const [k, v, lim] of [
        ['Năng lượng TB (kcal)', report.averages.kcal, t.calories],
        ['Đạm TB (g)', report.averages.protein, t.proteinG],
        ['Tinh bột TB (g)', report.averages.carbs, t.carbsG],
        ['Béo TB (g)', report.averages.fat, t.fatG],
        ['Chất xơ TB (g)', report.averages.fiber, t.fiberG],
        ['Đường TB (g)', report.averages.sugar, t.sugarMaxG],
        ['Natri TB (mg)', report.averages.sodium, t.sodiumMaxMg],
        ['Béo bão hòa TB (g)', report.averages.satFat, t.satFatMaxG],
        ['Nước TB (ml)', report.averages.waterMl, t.waterMl],
      ])
        s1.addRow({ k, v, t: lim, p: lim ? Math.round((v / lim) * 100) / 100 : null });
    }
    for (const m of report.microBalance) s1.addRow({ k: `${m.label} TB (${m.unit})`, v: m.avg, t: m.rda, p: m.pct / 100 });
    s1.getColumn('p').numFmt = '0%';
    if (report.deficiencies.length) s1.addRow({ k: 'Cảnh báo thiếu hụt', v: report.deficiencies.map((d) => d.label).join(', ') });

    const s2 = wb.addWorksheet('Theo ngày');
    s2.columns = [
      { header: 'Ngày', key: 'date', width: 12 },
      ...['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium', 'satFat', 'calcium', 'iron', 'vitaminD', 'vitaminC'].map((k) => ({ header: `${NUTRIENT_META[k].label} (${NUTRIENT_META[k].unit})`, key: k, width: 14 })),
      { header: 'Nước (ml)', key: 'waterMl', width: 11 },
      { header: 'Calo đốt (kcal)', key: 'burnedKcal', width: 13 },
    ];
    header(s2);
    for (const d of report.daily) s2.addRow({ ...d, date: fmtDate(d.date) });

    const s3 = wb.addWorksheet('Nhật ký chi tiết');
    s3.columns = [
      { header: 'Ngày', key: 'date', width: 12 },
      { header: 'Bữa', key: 'meal', width: 11 },
      { header: 'Thực phẩm', key: 'food', width: 34 },
      { header: 'Khối lượng (g/ml)', key: 'grams', width: 16 },
      { header: 'kcal', key: 'kcal', width: 9 },
      { header: 'Đạm (g)', key: 'protein', width: 9 },
      { header: 'Tinh bột (g)', key: 'carbs', width: 11 },
      { header: 'Béo (g)', key: 'fat', width: 9 },
      { header: 'Natri (mg)', key: 'sodium', width: 11 },
      { header: 'Nguồn', key: 'source', width: 12 },
    ];
    header(s3);
    for (const e of report._entries) {
      const n = e.nutrients().rounded();
      s3.addRow({ date: fmtDate(e.logDate), meal: MealType[e.mealType].label, food: e.food.name, grams: Math.round(e.grams), kcal: n.kcal, protein: n.protein, carbs: n.carbs, fat: n.fat, sodium: n.sodium, source: e.source });
    }

    const s4 = wb.addWorksheet('Vận động');
    s4.columns = [
      { header: 'Ngày', key: 'date', width: 12 },
      { header: 'Hoạt động', key: 'name', width: 26 },
      { header: 'Thời gian (phút)', key: 'min', width: 15 },
      { header: 'Calo đốt', key: 'kcal', width: 11 },
      { header: 'Nguồn', key: 'src', width: 22 },
    ];
    header(s4);
    for (const w of report._workouts) s4.addRow({ date: fmtDate(w.logDate), name: w.exerciseType.name, min: w.durationMin, kcal: w.caloriesBurned, src: w.provider || 'Nhập tay' });

    return Buffer.from(await wb.xlsx.writeBuffer());
  },
};
