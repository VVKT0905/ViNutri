# ViNutri – Ứng dụng web quản lý dinh dưỡng cá nhân

Đồ án thực tế Công nghệ phần mềm (122039) – ĐH Giao thông Vận tải TP.HCM.

- **Giao diện**: React 18 + Vite (`client/`)
- **Máy chủ**: Node.js ≥ 22.13 + Express 5 (`server/`) – kiến trúc routes → services → domain → repositories
- **CSDL**: SQLite (module có sẵn `node:sqlite`, không cần cài thêm), tự tạo bảng + dữ liệu mẫu
- **Tích hợp**: Google Gemini (ảnh món ăn, lời khuyên), Open Food Facts (mã vạch), Jitsi Meet (video call), nền tảng sức khỏe (giả lập qua Adapter)

## Điểm khác biệt: Mâm cơm gia đình

Ứng dụng đếm calo thường giả định mỗi người ăn một đĩa riêng. Gia đình Việt ăn **chung một mâm**, nhưng mỗi người có nhu cầu và bệnh khác nhau.

- **Thành viên gia đình không cần tài khoản** (ông bà, trẻ nhỏ): người quản lý xem và ghi thay qua cơ chế ủy quyền giám hộ (`X-Acting-As`), giống Google Family Link / MyChart proxy.
- **Thực đơn mâm** (`FamilyPlanner`): chọn một mâm [món mặn, cơm, rau, canh] mà cả nhà ăn được, rồi chia khẩu phần riêng (cơm là cần gạt chính: ông ¾ chén, bố 1¾ chén, con 1¼ chén…). Ai không ăn được món của mâm thì có "phần riêng".
- **Ghi cả mâm một lần**: nhập món + tổng lượng đã nấu, app chia phần theo nhu cầu năng lượng × khẩu vị, tự loại người không hợp món (gút, tiểu đường, ngày chay) kèm lý do, cho chỉnh tay từng ô rồi ghi vào nhật ký từng người.
- **Ngày chay theo âm lịch** (thuật toán Hồ Ngọc Đức, UTC+7): mùng 1 & rằm hoặc 4 ngày/tháng; thực đơn, gợi ý bữa và cảnh báo đều biết ngày chay.
- **Trẻ em từ 2 tuổi**: BMR Schofield (FAO/WHO/UNU), natri theo năng lượng (WHO), vi chất theo IOM, không áp thâm hụt calo.
- **Dữ liệu demo tự dời theo ngày hiện tại**: hôm nào mở app cũng có "hôm nay" và "7 ngày qua".

## Chạy trên máy

```bash
npm install          # cài cho cả server và client (npm workspaces)
npm run dev          # API http://localhost:3000, giao diện http://localhost:5173
npm test             # 64 ca kiểm thử (unit + tích hợp API)
npm run seed         # xóa và tạo lại CSDL + dữ liệu demo
```

## Triển khai lên máy chủ Node.js

```bash
npm install
npm run build                        # build giao diện vào client/dist
cp server/.env.example server/.env   # điền JWT_SECRET (chuỗi ngẫu nhiên dài) và GEMINI_API_KEY
NODE_ENV=production npm start        # 1 tiến trình phục vụ cả API lẫn giao diện, cổng PORT (mặc định 3000)
```

Khuyến nghị:

- Chạy bằng PM2: `pm2 start "npm start" --name vinutri`.
- Đặt Nginx/Caddy làm reverse proxy **HTTPS**. Trình duyệt điện thoại chỉ cho mở camera quét mã vạch trên HTTPS.
- Sao lưu CSDL bằng cách sao chép `server/data/vinutri.db` (đường dẫn đổi được bằng biến `DB_PATH`).
- Đặt `SEED_DEMO=false` nếu không muốn tạo tài khoản demo. Nếu có tạo, hãy đổi mật khẩu các tài khoản demo khi đưa lên mạng.
- Không commit `server/.env`, vì tệp này chứa API key.

## Tài khoản demo

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Người dùng (quản lý gia đình 4 người) | demo@vinutri.vn | Demo@1234 |
| Người dùng (tiểu đường + gút) | hung@vinutri.vn | Demo@1234 |
| Bác sĩ | bs.lan@vinutri.vn | Expert@123 |
| Huấn luyện viên | hlv.minh@vinutri.vn | Expert@123 |
| Chuyên gia chờ duyệt | cg.hoa@vinutri.vn | Expert@123 |
| Quản trị viên | admin@vinutri.vn | Admin@123 |

## Cấu trúc thư mục

```
server/src/
  domain/         lớp thực thể (User, BodyProfile, Goal, Food, Recipe, MealPlan, ...)
  services/       nghiệp vụ (MealPlanner, AlertService, ReportService, ...)
  repositories/   truy cập dữ liệu (SQL)
  integrations/   Gemini, Open Food Facts, health adapters
  routes/         REST API
  db/             schema.sql (nền) + migrations.js (đánh số phiên bản), seed.js, demoClock.js, data/
server/test/      kiểm thử
client/src/       pages/ (user, expert, admin, shared), components/
```

Số liệu dinh dưỡng là giá trị tham khảo, không thay thế tư vấn y khoa.
