# Gọn giao diện người dùng (2026-12-01)

## Vì sao

Người dùng nhận xét app "nhiều chữ và nhiều mục quá". Nguyên nhân: menu đi theo 7 nhóm yêu cầu của đề bài (11 mục, 3 nhóm), không theo việc người dùng làm mỗi ngày. Mục tiêu: việc hằng ngày (xem hôm nay, ghi bữa, ghi cả mâm) ở trong tầm một chạm; phần còn lại vẫn đủ chức năng nhưng nằm sau một bước.

Không thêm tính năng mới. Không trò chơi hóa (người dùng đã từ chối). Không đổi API.

## Quyết định

**Điều hướng (vai trò Người dùng)**

| Vị trí | Mục |
|---|---|
| Chính | Hôm nay `/` · Nhật ký `/diary` · Mâm cơm `/family` (khi đã có gia đình và không đang xem thay) hoặc Thực đơn `/meal-plans` · Tiến trình `/progress` |
| Phụ (dưới vạch ngăn) | Thực phẩm `/foods` · Chuyên gia `/experts` (ẩn khi đang xem thay) |
| Avatar góc phải | Hồ sơ `/profile` |
| Điện thoại | Thanh tab đáy: 4 mục chính + "Thêm" `/more` (mục phụ, hồ sơ, đăng xuất) |

Bỏ tiêu đề nhóm trong menu ở mọi vai trò.

**Gộp trang**
- Tiến trình: tab Cân nặng & số đo · Vận động · Báo cáo (`?tab=`); `/activity`, `/reports` chuyển hướng về đây.
- Chuyên gia: tab Chuyên gia · Tin nhắn & lịch hẹn; `/consult` của Người dùng chuyển hướng về đây (Chuyên gia vẫn dùng `/consult`).
- Hồ sơ: tab Cơ thể & mục tiêu · Hạn mức · Nhắc nhở.

**Trang Hôm nay**
- Vòng năng lượng + đạm/tinh bột/béo; giới hạn (đường, natri, béo bão hòa) chỉ hiện khi ≥ 80%.
- Nước: các ly + một nút "+1 ly".
- Có gia đình: thẻ "Mâm … hôm nay" lấy từ thực đơn mâm đang có, ghi một chạm, hoàn tác được; không có thực đơn thì nút "Ghi cả mâm".
- Không có gia đình: 3 gợi ý cho bữa tiếp theo, mỗi gợi ý một dòng.
- Cảnh báo: 2 cái quan trọng nhất, phần còn lại gom "Xem thêm N".
- Biểu đồ 7 ngày chuyển hẳn sang Tiến trình › Báo cáo.

**Bớt số và chữ**
- Bỏ dòng phụ đề dưới tiêu đề trang (trừ khi mang thông tin riêng, ví dụ tên gia đình).
- Nhật ký: mỗi món chỉ còn tên, lượng, kcal; nhãn nguồn chỉ hiện khi không phải nhập tay. Tổng ngày: năng lượng + 3 macro; giới hạn, nước, vi chất nằm trong "Chi tiết".
- Thực đơn mâm: "Bữa riêng" và "Cả ngày so với hạn mức" gập lại.
- Giải thích thuật toán ở trang Thực đơn gập vào "Thuật toán chọn món thế nào?".

## Kiểm tra

Client không có test tự động: kiểm bằng `npm run build`, 68 test server (không được đổi), và chụp màn hình từng trang ở 1440×900 và 390×844.

## Ảnh hưởng tới báo cáo

Chụp lại ảnh giao diện, sửa mô tả phía client (3.2.2) và các luồng use case có nhắc tên mục menu.
