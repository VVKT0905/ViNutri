# Mâm cơm gia đình — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sửa lỗi demo, dữ liệu demo tự trôi theo ngày, và tính năng Mâm cơm gia đình (thành viên phụ thuộc, chuyển người, thực đơn mâm, chia mâm, ngày chay âm lịch, trẻ em).

**Architecture:** Express 5 + `node:sqlite`, tầng routes → services → domain → repositories. Thành viên = `users` có `managed_by`; middleware `actAs` đổi `req.user`. `FamilyPlanner` điều phối nhiều `MealPlanner`. React 18 + Vite phía client; header `X-Acting-As` gắn trong `api.js`.

**Tech Stack:** Node ≥ 22.13 (`node:test`), Express 5, SQLite `node:sqlite`, React 18, react-router 6, recharts.

**Spec:** `docs/superpowers/specs/2026-11-30-mam-com-gia-dinh-design.md`

## Global Constraints
- Không thêm dependency mới phía server. Mọi câu chữ giao diện tiếng Việt có dấu.
- Mọi thay đổi CSDL qua migration đánh số (`PRAGMA user_version`); `schema.sql` không sửa.
- Test: `npm test` trong `server/` (mỗi file test có CSDL `:memory:` riêng). 16 test cũ phải vẫn pass.
- Header ủy quyền: `X-Acting-As`. Tiền tố được ủy quyền: `/profile /diary /water /alerts /workouts /measurements /progress /meal-plans /suggestions /reports /health`.
- Dependent: email `dependent-<ownerId>-<uuid8>@vinutri.invalid`, `password_hash = ''`.

## Review Focus
1. Người quản lý gửi `X-Acting-As` = id thành viên nhà khác hoặc id tài khoản thường → 403, không lộ dữ liệu.
2. Ngày chay rơi vào ngày cuối tháng âm 29 vs 30 (FOUR) → đúng ngày cuối thực của tháng.
3. Chia mâm khi không ai "được ăn" một món (vd cả nhà đều kiêng) → vẫn chia đều theo trọng số, kèm cảnh báo, không chia cho 0.
4. Dịch ngày demo khi có ràng buộc UNIQUE (nutrition_alerts, health_metrics) → không lỗi UNIQUE.
5. Xóa thành viên → xóa cascade nhật ký/hồ sơ của họ, không đụng người khác.

---

## Phần 1 — Sửa lỗi & dữ liệu demo tự trôi

### Task 1.1: Migration runner + app_meta
**Files:** Create `server/src/db/migrations.js`; Modify `server/src/db/database.js`; Test `server/test/migrations.test.js`
**Interfaces:** Produces `MIGRATIONS: Array<{version:number, name:string, up(db):void}>`, `runMigrations(db): number` (trả về user_version sau khi chạy); `getDb()` gọi `runMigrations` sau `schema.sql`. M1 tạo `app_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)`.
- [ ] Test `migrations: CSDL mới có user_version = MIGRATIONS.length và bảng app_meta` (PRAGMA user_version; SELECT từ sqlite_master).
- [ ] Test `migrations: chạy lại không làm gì` (gọi runMigrations lần 2 → cùng version, không lỗi).
- [ ] Implement; mỗi migration chạy trong BEGIN/COMMIT, set `PRAGMA user_version = v` sau mỗi bước.
- [ ] `npm test` pass; commit.

### Task 1.2: DemoClock — dữ liệu demo tự trôi
**Files:** Create `server/src/db/demoClock.js`; Modify `server/src/db/seed.js` (gọi `DemoClock.markAnchor(today)` cuối `seedDemoData`), `server/src/index.js` (gọi `rollForward()` sau seed và `setInterval` mỗi giờ); Test `server/test/demoClock.test.js`
**Interfaces:** `DemoClock.markAnchor(iso)`, `DemoClock.anchor(): string|null`, `DemoClock.demoUserIds(): number[]` (email trong `DEMO_ACCOUNTS` + users có `managed_by` thuộc nhóm đó — cột có từ Phần 2; dùng truy vấn kiểm tra cột tồn tại), `DemoClock.rollForward(today = todayISO()): number` (số ngày đã dịch, 0 nếu không cần).
Cột dịch (chỉ dòng thuộc demoUserIds): diary_entries.log_date+logged_at; water_logs.log_date+logged_at; nutrition_alerts.alert_date+created_at; workout_logs.log_date; health_metrics.metric_date; health_connections.connected_at+last_sync_at; body_measurements.measured_on; meal_plans.start_date+end_date (+ meal_plan_items.plan_date); expert_connections.requested_at+responded_at; chat_messages.sent_at; appointments.scheduled_at (theo connection); và (Phần 2) family_plans, family_plan_items, family_meals của household có owner trong nhóm demo. Bảng có UNIQUE theo ngày: cập nhật từng dòng theo thứ tự ngày giảm dần.
- [ ] Test `demoClock: rollForward(today+3) dời nhật ký "hôm nay" của demo sang today+3` — đếm entries của demo@ ngày today trước, sau đó ngày today+3 bằng số đó; `anchor()` = today+3.
- [ ] Test `demoClock: gọi lại cùng ngày trả về 0`.
- [ ] Test `demoClock: không chạm người dùng không phải demo` (đăng ký user mới, ghi 1 món ngày today, roll → món vẫn ở today).
- [ ] Implement bằng `date(col, '+N days')`, `datetime(col, '+N days')`, `strftime('%Y-%m-%dT%H:%M', col, '+N days')` cho scheduled_at; trong 1 transaction.
- [ ] `npm test` pass; commit.

### Task 1.3: Món hay ăn + sửa ô số lượng + hộp chọn món ổn định
**Files:** Modify `server/src/repositories/trackingRepository.js` (+`DiaryRepository.frequentFoods(userId, mealType, limit)`), `server/src/routes/userRoutes.js` (GET `/diary/frequent`), `client/src/components/FoodPicker.jsx`; Test thêm vào `server/test/api.test.js`
**Interfaces:** GET `/diary/frequent?mealType=BREAKFAST` → `{ items: Food[] }` (≤12, 30 ngày gần nhất, sắp theo số lần ghi giảm dần, chỉ món người đó thấy được).
- [ ] Test `Nhật ký: món hay ăn theo bữa` — demo user, mealType=BREAKFAST → 200, items.length > 0, mọi item có `id`, `name`.
- [ ] Implement; client: khi ô tìm trống hiển thị "Hay ăn ở bữa này" (từ /diary/frequent) rồi tới kết quả chung; vùng kết quả `min-height: 340px`; `QuantityForm` input `step="any"`; ngân sách `step="1000"` (Profile, MealPlans).
- [ ] Kiểm tra tay trên trình duyệt: thêm "Phở bò 1 tô" thành công; nhập 150 g thành công.
- [ ] Commit.

### Task 1.4: Trạng thái rỗng cho biểu đồ + chờ AI
**Files:** Modify `client/src/pages/user/Dashboard.jsx`, `client/src/pages/user/Reports.jsx`, `client/src/pages/user/MealPlans.jsx`
- [ ] Khi mọi giá trị kcal = 0: thay biểu đồ bằng `<Empty>` "Chưa có dữ liệu trong khoảng này — hãy ghi bữa ăn để xem xu hướng."
- [ ] Nút "Viết lại bằng AI": trạng thái chờ "AI đang viết nhận xét (khoảng 10–15 giây)…".
- [ ] Kiểm tra tay; `npm run build` thành công; commit.

---

## Phần 2 — Mâm cơm gia đình

### Task 2.1: Migration M2 (gia đình)
**Files:** Modify `server/src/db/migrations.js`; Test `server/test/migrations.test.js`
**Interfaces:** bảng/cột đúng như spec §4.1. `diary_entries` dựng lại: giữ nguyên cột cũ + `family_meal_id INTEGER REFERENCES family_meals(id) ON DELETE CASCADE`, CHECK source thêm `'FAMILY_MEAL'`, tạo lại index `idx_diary_user_date`, thêm `idx_diary_family_meal`.
- [ ] Test `migrations: M2 có households, family_plan_items, users.managed_by, goals.vegetarian_days, diary_entries.family_meal_id` (PRAGMA table_info).
- [ ] Test `migrations: dữ liệu nhật ký cũ còn nguyên sau khi dựng lại bảng` (đếm trước/sau trên CSDL đã seed: dùng runMigrations trên DB tạo ở version 1 rồi nâng lên).
- [ ] Implement; `npm test`; commit.

### Task 2.2: Âm lịch
**Files:** Create `server/src/domain/LunarCalendar.js`; Test `server/test/lunar.test.js`
**Interfaces:** `solarToLunar(iso: string) → { day, month, year, leap: boolean }`; `isLastLunarDay(iso) → boolean`; `formatLunar(l) → "15/10" | "1/6 nhuận"`. Thuật toán Hồ Ngọc Đức (jdFromDate, NewMoon, SunLongitude, getLunarMonth11, getLeapMonthOffset), timeZone = 7.
- [ ] Test Tết: 2023-01-22, 2024-02-10, 2025-01-29, 2026-02-17 → {day:1, month:1}; năm âm tương ứng 2023…2026.
- [ ] Test nhuận: 2025-07-25 → {day:1, month:6, leap:true}; 2025-06-25 → {day:1, month:6, leap:false}.
- [ ] Test rằm: 2026-03-03 → {day:15, month:1}; `isLastLunarDay('2026-02-16')` = true (ngày trước Tết).
- [ ] Implement; test pass; commit.

### Task 2.3: Trẻ em (Schofield) + ngày chay trong Goal
**Files:** Modify `server/src/domain/BodyProfile.js`, `NutritionTarget.js`, `NutritionStandards.js`, `Goal.js`, `server/src/repositories/profileRepository.js` (đọc/ghi `vegetarian_days`), `server/src/services/profileService.js` (`updateBody(userId, data, { minAge = 10 })`, `updateGoal` nhận `vegetarianDays`); Test `server/test/family.domain.test.js`
**Interfaces:** `BodyProfile.isChild(onDate?)` (<18); `bmrFormula()` trả `'Schofield (FAO/WHO/UNU)'` cho trẻ; `classifyBMI()` trẻ → `{code:'CHILD', label:'Trẻ em – đối chiếu biểu đồ tăng trưởng WHO'}`; `NutritionStandards.microRDA(gender, age)` có nhánh IOM trẻ em (1–3: Ca700 Fe7 D15 C15; 4–8: Ca1000 Fe10 D15 C25; 9–13: Ca1300 Fe8 D15 C45; 14–17: Ca1300 Fe nam11/nữ15 D15 C nam75/nữ65); `Goal.vegetarianDays ∈ 'NONE'|'TWO'|'FOUR'`, `Goal.isVegetarianDay(iso)`.
- [ ] Test `Trẻ 6 tuổi nam 21 kg: BMR Schofield = 22.706×21+504.3` (làm tròn), TDEE = BMR × hệ số × 1.01.
- [ ] Test `Hạn mức trẻ: không thâm hụt dù goal LOSE_WEIGHT, natri = round(2000×kcal/2000) ≤ 2000, xơ = round(14×kcal/1000), nước 1200 ml (6 tuổi)`.
- [ ] Test `Goal.isVegetarianDay: TWO → 2026-03-03 (rằm) true, 2026-03-04 false; FOUR → 2026-02-16 (cuối tháng) true`.
- [ ] Implement; tất cả test pass; commit.

### Task 2.4: MealPlanner biết ngày chay + API công khai cho FamilyPlanner
**Files:** Modify `server/src/services/mealPlanner.js`, `server/src/services/suggestionService.js`, `server/src/services/alertService.js`; Test `server/test/family.domain.test.js`
**Interfaces (public trên MealPlanner):** `isAllowed(food, date?)`; `poolsFor(date)`; `templatesFor(meal, date)`; `planMeal(meal, target, usage, date)`; `fitPortions(combo, target)` (đổi từ `#fitPortions`, combo phần tử `{food, minF, maxF}` → `{food, grams, minF, maxF}`); `mealTargets(remaining, shareLeft, meal)` → `{kcal, protein, carbs, fat, price}`; `score(combo, target, usage)` (giữ). Alert mới: type `CONDITION`, nutrient `vegetarian_day`, severity `INFO` khi ghi món không chay vào ngày chay đã đăng ký.
- [ ] Test `MealPlanner: ngày rằm với goal TWO chỉ chọn món vegetarian` (generate 1 ngày 2026-03-03 cho goal vegetarianDays TWO → mọi item.food.vegetarian).
- [ ] Implement; 16 test cũ + mới pass; commit.

### Task 2.5: Dependent + HouseholdService + đăng nhập/quản trị
**Files:** Modify `server/src/domain/User.js` (`Dependent extends Member`), `server/src/repositories/userRepository.js` (`createDependent`, `listDependents(ownerId)`), `server/src/services/authService.js` (login chặn Dependent), `server/src/services/adminService.js` (lọc `managed_by IS NULL`); Create `server/src/repositories/householdRepository.js`, `server/src/services/householdService.js`, `server/src/routes/householdRoutes.js` (mount `/api/household`); Test `server/test/household.test.js`
**Interfaces:** `HouseholdService.get(owner) → { household|null, members: MemberView[] }` với `MemberView = { id, fullName, relation, isSelf, gender, birthDate, age, isChild, heightCm, weightKg, activityLevel, goalType, conditions, dietType, vegetarianDays, excludedKeywords, targetKcal }`; `ensure(owner)`; `update(owner, {name, sharedMeals, dailyBudgetVnd})`; `addMember(owner, data) → MemberView`; `updateMember(owner, id, data)`; `removeMember(owner, id)`; `members(owner) → Array<{user, ctx}>` (ctx = ProfileService.getContext). Chỉ role USER và không phải Dependent.
- [ ] Test `Gia đình: thêm con 6 tuổi → có targetKcal, isChild=true` (POST /household/members).
- [ ] Test `Gia đình: thành viên phụ thuộc không đăng nhập được` (thử login email giả → 401).
- [ ] Test `Gia đình: chuyên gia gọi /household → 403`.
- [ ] Test `Gia đình: admin /admin/users không chứa dependent`.
- [ ] Test `Gia đình: xóa thành viên xóa nhật ký của họ` (ghi 1 món qua actAs ở Task 2.6 — đặt test này trong 2.6).
- [ ] Implement; test pass; commit.

### Task 2.6: actAs middleware + hiển thị thực phẩm
**Files:** Create `server/src/middleware/actAs.js`; Modify `server/src/app.js` (áp trước userRoutes), `server/src/domain/Food.js` (`isVisibleTo` cho dependent thấy món của managedBy), `server/src/repositories/foodRepository.js` (`plannableRecipes` gồm món của managed_by), `server/src/routes/userRoutes.js` (`/profile/body` truyền `minAge`), `/meta` thêm `today: { iso, lunar }`
**Interfaces:** `actAs(req, res, next)`: đọc `x-acting-as`; nếu tiền tố hợp lệ và id ≠ req.user.id → nạp user; không phải Dependent hoặc `managedBy !== req.user.id` → 403 `'Bạn không có quyền xem hồ sơ này'`; ngược lại `req.actor = req.user; req.user = dependent`.
- [ ] Test `actAs: chủ nhà xem /diary của con` → 200, ghi món cho con thành công, nhật ký chủ nhà không đổi.
- [ ] Test `actAs: người khác (hung) dùng id con của demo → 403`.
- [ ] Test `actAs: header trên /foods bị bỏ qua` (vẫn 200, là tài khoản thật).
- [ ] Test `Gia đình: xóa thành viên xóa nhật ký của họ`.
- [ ] Implement; test pass; commit.

### Task 2.7: FamilyPlanner (thuật toán mâm)
**Files:** Create `server/src/services/familyPlanner.js`; Test `server/test/family.domain.test.js`
**Interfaces:** `new FamilyPlanner({ members: Array<{ id, planner: MealPlanner }>, sharedMeals: string[], random })`; `generate({ startDate, days, budgetVnd }) → Array<{ planDate, mealType, memberId, food, grams, shared }>`. Thuật toán: spec §4.5; hệ số 0.6 cho mỗi người không ăn được; khoảng co giãn cơm [0.3, 2.5], món mặn [0.4, 1.8], rau/canh [0.5, 1.5]; cơm làm tròn 1/4 chén.
- [ ] Test `FamilyPlanner: người gút không có món purin HIGH; ngày rằm người chay TWO chỉ có món vegetarian` (gia đình 3 người dựng bằng domain + FoodRepository trên CSDL seed, 2026-03-01..03).
- [ ] Test `FamilyPlanner: bữa tối mọi người cùng ăn ít nhất 1 món shared chung; năng lượng TB/ngày của từng người trong ±15% hạn mức`.
- [ ] Test `FamilyPlanner: phần cơm của trẻ 6 tuổi < phần cơm của bố`.
- [ ] Implement; test pass; commit.

### Task 2.8: FamilyPlanService + FamilyMealService + routes
**Files:** Create `server/src/services/familyPlanService.js`, `server/src/services/familyMealService.js`, `server/src/repositories/familyRepository.js`; Modify `householdRoutes.js`, `server/src/repositories/trackingRepository.js` (insert có `familyMealId`), `server/src/domain/Tracking.js` (DiaryEntry.familyMealId); Test `server/test/household.test.js`
**Interfaces:**
- `FamilyPlanService.generate(owner, {startDate, days}) → FamilyPlanView`; `list(owner)`; `get(owner, id) → FamilyPlanView`; `remove`; `grocery(owner, id) → {items, totalPriceVnd}` (tái dùng `MealPlan.groceryList`); `logMeal(owner, id, {date, mealType}) → FamilyMealView`.
- `FamilyPlanView = { id, title, startDate, endDate, members:[{id, fullName, relation, targetKcal}], days:[{ date, lunar:{day,month,leap,label}, vegetarianMemberIds:number[], meals:[{ mealType, shared:boolean, dishes:[{food, totalGrams, shares:[{memberId, grams, kcal}]}], extras:[{memberId, food, grams, kcal}] }], totals:[{memberId, kcal, pct}] }] }`.
- `FamilyMealService.preview(owner, {date, mealType, dishes:[{foodId,totalGrams}], memberIds, appetite?:{[id]:0.75|1|1.25}, pins?:[{memberId, foodId, grams}]}) → { shares:[{memberId, foodId, grams, kcal}], perMember:[{memberId, kcal, mealTargetKcal, pct}], notes:string[] }`; `create(owner, same) → FamilyMealView` (ghi `family_meals` + diary `FAMILY_MEAL`); `list(owner, date)`; `remove(owner, id)` (cascade nhật ký).
- [ ] Test `Mâm: preview chia theo trọng số; người gút bị loại khỏi món purin HIGH kèm ghi chú`.
- [ ] Test `Mâm: pins giữ nguyên, phần còn lại chia cho người khác; tổng = totalGrams`.
- [ ] Test `Mâm: create ghi vào nhật ký từng người (source FAMILY_MEAL), delete xóa hết`.
- [ ] Test `Thực đơn gia đình: generate 3 ngày → days.length 3, có dishes shared ở bữa tối, grocery có items; log bữa tối ghi nhật ký cho mọi thành viên`.
- [ ] Implement; test pass; commit.

### Task 2.9: Client — chuyển người
**Files:** Modify `client/src/api.js` (`actingStore`, header), `client/src/auth.jsx` (`acting`, `setActing`, `household` trong context), `client/src/components/Layout.jsx` (thanh avatar thành viên, băng đang xem, ẩn Chuyên gia/Tư vấn khi acting, `<Outlet key={acting}>`), `client/src/App.jsx` (route `/family`)
- [ ] Kiểm tra tay: chuyển sang "Khôi" → Tổng quan hiện hạn mức của Khôi; quay lại "Tôi".
- [ ] Commit.

### Task 2.10: Client — trang Gia đình (thành viên, cài đặt, thực đơn mâm, đi chợ)
**Files:** Create `client/src/pages/user/Family.jsx`, `client/src/components/MamPlanView.jsx`, `client/src/components/MemberForm.jsx`
- [ ] Hiển thị như spec §4.8; nút "Ghi mâm này" gọi `/household/plans/:id/log`.
- [ ] Kiểm tra tay với dữ liệu demo; commit.

### Task 2.11: Client — hộp "Ghi cả mâm"
**Files:** Create `client/src/components/MamLogDialog.jsx`; Modify `client/src/pages/user/Diary.jsx` (nút ở bữa chung), `Family.jsx`
- [ ] Chọn món (FoodSearch) + tổng gram, chọn người, khẩu vị, xem bảng chia (preview), chỉnh gram từng người (pins), xác nhận.
- [ ] Kiểm tra tay; commit.

### Task 2.12: Seed gia đình demo + README
**Files:** Modify `server/src/db/seed.js`, `README.md`
- [ ] Hộ gia đình như spec §4.9; 14 ngày: kế hoạch gia đình cho [today−14, today], ghi nhật ký có nhiễu ±15% (bữa tối qua FamilyMealService, bữa khác qua DiaryService.addMany; hôm nay chỉ sáng + trưa); thực đơn gia đình 7 ngày từ hôm nay. Thay `seedDiaryFromPlanner(anh…)`.
- [ ] `npm run seed` rồi `npm test` pass; kiểm tra tay toàn bộ luồng; commit.
