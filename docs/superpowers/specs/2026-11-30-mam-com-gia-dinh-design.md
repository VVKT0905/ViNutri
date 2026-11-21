# Thiết kế: Mâm cơm gia đình + sửa lỗi + dữ liệu demo tự trôi

Ngày: 2026-11-30 · Trạng thái: người dùng giao toàn quyền quyết định kỹ thuật ("tự quyết, dùng industry standard").

## 1. Ý định

ViNutri hiện là "MyFitnessPal bản Việt": đủ tính năng nhưng app nào cũng có. Người dùng cần một tính năng
chủ lực có giá trị thật để tự tin thuyết trình trước lớp. Hướng đã chọn: **Mâm cơm gia đình**.

Vấn đề thật: app đếm calo (kể cả app Việt) giả định mỗi người ăn một đĩa riêng. Gia đình Việt nhiều thế hệ
ăn chung một mâm, nhưng mỗi người có nhu cầu và bệnh khác nhau (ông gút + tiểu đường, mẹ giảm cân, con đang
lớn). ViNutri lập **một mâm chung** không phạm bệnh của ai, rồi **chia khẩu phần riêng** cho từng người; ghi
nhật ký cả mâm một lần, app tự chia vào nhật ký từng người.

Tra cứu (30/11/2026): app nước ngoài có ghi món ăn chung (Before I Bite, YuHeng) và lập thực đơn cả nhà
(Forks in Common, Snack'd, FamilyPlate); Kalos (VN) có "thực đơn cho gia đình". Chưa thấy app nào chia một
mâm chung thành khẩu phần theo bệnh từng người, và chưa thấy app nào tự xếp ngày chay mùng 1/rằm theo âm lịch.
=> Khi thuyết trình chỉ nói "chưa thấy app nào làm X" với X hẹp và đúng.

## 2. Mục tiêu / Không làm / Phản mục tiêu

Mục tiêu
- Hồ sơ gia đình: 1 người quản lý (có tài khoản) + các thành viên là hồ sơ không đăng nhập (người dùng chọn).
- Chuyển người: xem/ghi Tổng quan, Nhật ký, Cảnh báo, Báo cáo, PDF… của từng thành viên.
- Thực đơn gia đình: bữa chung = mâm chung + khẩu phần riêng + "phần riêng" khi một người không ăn được món chính.
- Ghi mâm: nhập món + tổng lượng, app chia theo nhu cầu, người dùng chỉnh, ghi vào nhật ký từng người.
- Đi chợ chung cho cả nhà; ngân sách theo nhà/ngày.
- Ngày chay theo âm lịch (mùng 1 & rằm, hoặc 4 ngày/tháng) cho từng người.
- Trẻ em từ 2 tuổi với công thức chuẩn cho trẻ.
- Sửa lỗi nhập số lượng; dữ liệu demo luôn "tươi" theo ngày hiện tại.

Không làm (đợt này): tài khoản riêng cho thành viên/lời mời; trẻ dưới 2 tuổi; biểu đồ tăng trưởng WHO theo
percentile; ghi món bằng giọng nói; làm lại giao diện (đợt sau, kế hoạch riêng).

Phản mục tiêu (dù chạy được vẫn coi là hỏng)
- Người quản lý A xem/sửa được dữ liệu thành viên của nhà B.
- Thành viên phụ thuộc đăng nhập được.
- Thực đơn gia đình cho người bị gút món giàu purin, hoặc cho người đang ngày chay món mặn.
- Trẻ em bị áp thâm hụt calo giảm cân hay sàn 1200/1500 kcal của người lớn.
- Dữ liệu của người dùng thật bị dịch ngày bởi cơ chế demo.

## 3. Cách tiếp cận (đã cân nhắc)

1. **Ủy quyền giám hộ (delegated/proxy access) — CHỌN.** Thành viên là dòng trong `users` với `managed_by`,
   không có mật khẩu. Header `X-Acting-As` + 1 middleware kiểm tra quyền rồi cho API sẵn có chạy như thành viên.
   Mô hình của Google Family Link (tài khoản được giám sát) và MyChart (proxy access). Tái dùng gần như toàn bộ
   tính năng; kiểm tra quyền ở một chỗ.
2. Bảng `family_members` riêng + thêm `member_id` mọi bảng: mô hình "sạch" nhưng sửa mọi repository/service,
   rủi ro hồi quy cao, người xem không thấy khác.
3. Module gia đình đứng riêng, không chuyển người: ít đụng code nhưng viết lại hạn mức/cảnh báo và mất
   "xuất PDF của ông".

## 4. Thiết kế

### 4.1 CSDL — migration có đánh số
- `PRAGMA user_version` + danh sách migration JS (`server/src/db/migrations.js`), mỗi migration chạy trong
  transaction. `schema.sql` giữ nguyên làm nền (v0).
- M1 `app_meta(key PK, value)`.
- M2 gia đình:
  - `users.managed_by` (FK users, ON DELETE CASCADE).
  - `goals.vegetarian_days` ∈ NONE | TWO (mùng 1, 15) | FOUR (1, 14, 15, ngày cuối tháng âm).
  - `households(id, owner_id UNIQUE, name, shared_meals JSON='["DINNER"]', daily_budget_vnd=300000, created_at)`.
  - `household_members(household_id, user_id UNIQUE, relation, sort_order)`; chủ nhà là thành viên "Tôi".
  - `family_plans(id, household_id, title, start_date, end_date, budget_vnd, created_at)`.
  - `family_plan_items(id, family_plan_id, plan_date, meal_type, member_id, food_id, grams, shared 0/1)`.
  - `family_meals(id, household_id, meal_date, meal_type, family_plan_id NULL, created_by, created_at)`.
  - Dựng lại `diary_entries` (chuẩn SQLite: tạo bảng mới, chép, đổi tên) để thêm nguồn `FAMILY_MEAL` và
    cột `family_meal_id` (FK family_meals ON DELETE CASCADE).
- Thành viên phụ thuộc: email giả trong miền dành riêng `.invalid` (RFC 2606), `password_hash = ''`.

### 4.2 Quyền
- Lớp domain `Dependent extends Member` (`managedBy`, không đăng nhập được, `toJSON` không lộ email).
- `actAs` middleware: nếu có `X-Acting-As` và khác id hiện tại → thành viên phải có `managed_by = req.user.id`,
  ngược lại 403. Chỉ áp cho tiền tố: /profile /diary /water /alerts /workouts /measurements /progress
  /meal-plans /suggestions /reports /health. /foods, /auth, /household, tư vấn chuyên gia: luôn là tài khoản thật.
- Đăng nhập của Dependent → 401 như sai mật khẩu. Trang quản trị ẩn Dependent khỏi danh sách và thống kê.
- Thực phẩm riêng của người quản lý nhìn thấy được khi đang là thành viên (`isVisibleTo`, `plannableRecipes`).

### 4.3 Trẻ em (2–17 tuổi)
- BMR: Schofield 1985 theo cân nặng (FAO/WHO/UNU, Bảng 5.2):
  nam <3: 59.512W − 30.4; 3–10: 22.706W + 504.3; 10–18: 17.686W + 658.2;
  nữ <3: 58.317W − 31.1; 3–10: 20.315W + 485.9; 10–18: 13.384W + 692.6.
- TDEE = BMR × hệ số vận động × 1.01 (phụ cấp tăng trưởng, FAO/WHO/UNU 2004).
- Hạn mức trẻ: không điều chỉnh theo mục tiêu (không thâm hụt), không sàn người lớn; xơ = 14 g/1000 kcal;
  natri tối đa = 2000 × min(1, kcal/2000) với 2–15 tuổi (WHO 2012); đường tối đa = 10% năng lượng;
  nước = 900 ml (≤3t), 1200 (4–8t), 1800 nam / 1600 nữ (9–13t) theo IOM; vi chất theo IOM DRI trẻ em.
- BMI trẻ em: không phân loại theo ngưỡng người lớn; nhãn "Trẻ em – đối chiếu biểu đồ tăng trưởng WHO".
- Tuổi hợp lệ: thành viên phụ thuộc 2–100, tài khoản chính 10–100 (như cũ).

### 4.4 Âm lịch & ngày chay
- `LunarCalendar.solarToLunar(iso)` theo thuật toán Hồ Ngọc Đức, múi giờ +7.
- `Goal.isVegetarianDay(iso)`. MealPlanner/FamilyPlanner/gợi ý bữa chỉ chọn món `vegetarian` vào ngày đó;
  cảnh báo INFO nếu thành viên ghi món mặn vào ngày chay đã đăng ký.

### 4.5 Thuật toán mâm (FamilyPlanner) — mở rộng MealPlanner
Với mỗi ngày, các bữa theo thứ tự; mỗi người giữ phần năng lượng/macro còn lại của ngày (như B6 hiện có).
- Bữa không chung: mỗi người dùng MealPlanner riêng.
- Bữa chung:
  1. Mục tiêu bữa của từng người `T_i` (theo tỷ lệ bữa của họ và phần còn lại).
  2. Chọn mâm theo khuôn [cơm, món mặn, rau, canh], tham lam từng ô. Ứng viên = món được phép với ít nhất
     một người. Chi phí ứng viên = Σ_i điểm phạt của người i (khẩu phần đã co giãn theo `T_i`, chỉ tính món
     người i ăn được) + 0.6 × số người không ăn được + phạt vượt ngân sách bữa của cả nhà.
     Cơm/rau/canh ưu tiên món ai cũng ăn được.
  3. Người không ăn được món mặn của mâm → "phần riêng": món mặn tốt nhất trong nhóm món của riêng người đó.
  4. Khẩu phần từng người: co giãn trong khoảng [min, max] × khẩu phần chuẩn (cơm 0.3–2.5, món mặn 0.4–1.8,
     rau/canh 0.5–1.5) để sát `T_i`. Cơm làm tròn theo 1/4 chén.
- Kết quả: dòng `family_plan_items` theo từng người; `shared=1` cho món của mâm.

### 4.6 Chia mâm khi ghi thực tế
Đầu vào: các món + tổng gram, người có mặt, khẩu vị (ăn ít 0.75 / vừa 1 / nhiều 1.25), phần chỉnh tay (gram).
- Trọng số người i = hạn mức kcal × tỷ lệ bữa × khẩu vị.
- Với từng món: người "được ăn" = không phạm bệnh/chế độ/kiêng/ngày chay (không ai được ăn → tất cả).
  Phần chỉnh tay giữ nguyên; phần còn lại chia theo trọng số; làm tròn 5 g, dồn phần dư vào người nhiều nhất.
- Trả về phần từng người, kcal so với mục tiêu bữa, và lý do khi ai đó bị loại khỏi một món.
- Xem trước (không ghi) rồi xác nhận → tạo `family_meals` + mục nhật ký `FAMILY_MEAL` cho từng người.

### 4.7 API mới (chỉ tài khoản USER thật, không qua actAs)
GET/PUT `/household`; POST/PUT/DELETE `/household/members[/:id]`;
POST `/household/plans/generate`; GET `/household/plans`, `/household/plans/:id`, `/household/plans/:id/grocery`;
DELETE `/household/plans/:id`; POST `/household/plans/:id/log` {date, mealType};
POST `/household/meals/preview`; POST `/household/meals`; GET `/household/meals?date=`; DELETE `/household/meals/:id`.
GET `/diary/frequent?mealType=` (qua actAs). `/meta` thêm `today.lunar`.

### 4.8 Giao diện
- Thanh chuyển người trên topbar (avatar chữ cái từng thành viên) + băng "Đang xem hồ sơ của …".
  Khi đang là thành viên: ẩn Chuyên gia/Tư vấn.
- Trang "Gia đình": thành viên (thêm/sửa/xóa), cài đặt bữa chung & ngân sách, thực đơn mâm theo ngày
  (ngày âm lịch, nhãn ngày chay, món mâm + bảng chia từng người, phần riêng), tab đi chợ chung,
  nút "Ghi mâm này".
- Hộp "Ghi cả mâm": chọn món + tổng gram, chọn người, khẩu vị, xem bảng chia, chỉnh, xác nhận.

### 4.9 Dữ liệu demo
- Nhà chị Minh Anh: chồng Lê Quốc Bảo (1995), bố chồng Lê Văn Phúc (1958, gút + tiểu đường, chay 2 ngày),
  con Lê Minh Khôi (6 tuổi). Bữa chung: tối. 14 ngày mâm cơm đã ghi + thực đơn tuần hiện tại.
- Dữ liệu demo tự trôi: lưu `demo_anchor_date`; khi khởi động (và mỗi giờ) nếu hôm nay > mốc thì dịch mọi
  cột ngày của dữ liệu thuộc tài khoản demo (+ thành viên phụ thuộc) thêm Δ ngày. Không chạm người dùng khác.
  Tắt bằng `SEED_DEMO=false`.

### 4.10 Sửa lỗi
- Ô số lượng: `step="any"`. Hộp chọn món không nhảy kích thước. Danh sách mặc định = món hay ăn ở bữa đó.
- Biểu đồ rỗng → thông báo "chưa có dữ liệu". Nhận xét AI có thông báo chờ ~10–15 giây.

## 5. Để người xây dựng tự quyết
Tên biến, bố cục chi tiết trang, câu chữ thông báo, số món chay bổ sung cho đa dạng.
