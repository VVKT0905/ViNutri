# ViNutri – Câu trả lời nháp cho Google Play Console

Danh sách để làm theo từng mục trong Play Console. Mọi câu trả lời dưới đây dựa trên mô tả hiện tại của ứng dụng; hãy đối chiếu lại với bản build thật trước khi gửi (các chỗ cần kiểm tra được đánh dấu "Kiểm tra").

## 1. Thông tin cửa hàng (Grow > Store presence > Main store listing)

- [ ] Tên ứng dụng: `ViNutri – Mâm cơm gia đình` (26/30). Mô tả ngắn và đầy đủ: lấy từ `listing-vi.md` (ngôn ngữ mặc định tiếng Việt), thêm bản dịch `listing-en.md` ở ngôn ngữ English.
- [ ] Biểu tượng ứng dụng: `icon-512.png` (512x512).
- [ ] Ảnh nổi bật: `feature-graphic.png` (1024x500).
- [ ] Ảnh chụp điện thoại: `phone-01` đến `phone-08` (1080x1920, đúng thứ tự tên tệp).
- [ ] Danh mục: Ứng dụng (App) > Sức khỏe và thể dục (Health & Fitness).
- [ ] Email liên hệ: support@wict.id.vn. Trang web: https://vinutri.wict.id.vn. Điện thoại: tùy chọn, bỏ trống được.
- [ ] Chính sách quyền riêng tư: https://vinutri.wict.id.vn/privacy

## 2. Quyền truy cập ứng dụng (Policy > App content > App access)

- [ ] Chọn "All or some functionality is restricted" (cần đăng nhập).
- [ ] Tên người dùng: `demo@vinutri.vn`. Mật khẩu: `Demo@1234`. Không có xác thực 2 bước.
- [ ] Hướng dẫn cho người duyệt: "Mở ứng dụng, nhập email và mật khẩu ở trên. Tài khoản demo là một người nấu cho gia đình 4 người. Tab Mâm cơm: xem mâm chung và phần từng người, nút Ghi cả mâm hôm nay. Chạm chữ cái ở góc trên để xem hồ sơ từng người nhà (không cần tài khoản riêng). Tab Chuyên gia: danh sách chuyên gia và tin nhắn. Tính năng nhận diện ảnh và quét mã vạch dùng camera."
- [ ] Kiểm tra: tài khoản demo phải tồn tại và còn dữ liệu trên máy chủ production (dữ liệu mẫu tự nạp ở môi trường dev; trên production cần tạo sẵn).

## 3. Quảng cáo (Policy > App content > Ads)

- [ ] "Does your app contain ads?" > No.
- [ ] Mã quảng cáo (Advertising ID) > ứng dụng không dùng. Kiểm tra: nếu bản build có thư viện kéo theo quyền AD_ID, chọn "No" và gỡ quyền trong manifest.

## 4. Xếp hạng nội dung (Policy > App content > Content rating, bảng câu hỏi IARC)

- [ ] Email: support@wict.id.vn. Danh mục bảng câu hỏi: "Utility, Productivity, Communication or Other".
- [ ] Bạo lực: No. Máu hoặc gore: No. Nội dung tình dục hoặc khỏa thân: No. Ngôn ngữ thô tục: No. Chất cấm, rượu, thuốc lá: No (ứng dụng có thể liệt kê đồ uống như bia trong cơ sở dữ liệu thực phẩm để tính năng lượng; không quảng bá). Cờ bạc: No. Nội dung gây sợ hãi: No.
- [ ] Người dùng tương tác với nhau: Yes (nhắn tin và gọi video giữa người dùng và chuyên gia đã kết nối; chỉ riêng tư 1-1, không có nội dung công khai).
- [ ] Chia sẻ vị trí: No. Mua hàng kỹ thuật số: No. Kiểm tra: đổi thành Yes nếu sau này có thanh toán trong ứng dụng.
- [ ] Kết quả dự kiến: mức thấp (khoảng 3+ hoặc Everyone), kèm ghi chú "Users Interact". Xem xếp hạng thật mà Play trả về, không cần chỉnh tay.

## 5. Đối tượng mục tiêu và nội dung (Policy > App content > Target audience and content)

- [ ] Nhóm tuổi mục tiêu: chỉ chọn 18 tuổi trở lên (18 and over).
- [ ] "Does your app appeal to children?" > No. Ứng dụng không thiết kế cho trẻ em và không ở chương trình Designed for Families.
- [ ] Ghi chú nội bộ nếu được hỏi: người lớn có thể thêm hồ sơ trẻ em (2 đến 17 tuổi) của người thân trong gia đình để tính khẩu phần; trẻ không tự dùng ứng dụng và không có tài khoản riêng.

## 6. An toàn dữ liệu (Policy > App content > Data safety)

Phần chung:
- [ ] Ứng dụng có thu thập hoặc chia sẻ dữ liệu người dùng bắt buộc? Yes.
- [ ] Dữ liệu được mã hóa khi truyền? Yes (HTTPS).
- [ ] Cho phép người dùng yêu cầu xóa dữ liệu? Yes. URL: https://vinutri.wict.id.vn/account-deletion
- [ ] Tuân thủ chính sách Families? Không áp dụng (ứng dụng không dành cho trẻ em).
- [ ] Đã qua đánh giá bảo mật độc lập? No.
- [ ] Dữ liệu có bị bán? No. Dữ liệu dùng cho quảng cáo hoặc marketing? No.

Các loại dữ liệu thu thập (Collected = Yes cho tất cả; Shared = No cho tất cả; mục đích: App functionality, và Account management cho tên, email):

| Nhóm Play | Loại dữ liệu | Bắt buộc? | Ghi chú khai báo |
|---|---|---|---|
| Personal info | Name | Bắt buộc | Tên hiển thị của chủ tài khoản và hồ sơ người nhà. Account management, App functionality. |
| Personal info | Email address | Bắt buộc | Đăng nhập, liên hệ tài khoản. Account management. |
| Health and fitness | Health info | Bắt buộc cho tính năng chính | Ngày sinh, giới tính, chiều cao, cân nặng, mục tiêu, tình trạng như tiểu đường, gút, mỡ máu cao, nhật ký ăn uống do người dùng nhập. App functionality. |
| Health and fitness | Fitness info | Tùy chọn | Nhật ký vận động. App functionality. |
| Photos and videos | Photos | Tùy chọn | Ảnh bữa ăn chụp để nhận diện. Chọn "Data is processed ephemerally": ảnh chỉ được gửi tới Google Gemini để nhận diện và không được lưu. App functionality. |
| Messages | Other in-app messages | Tùy chọn | Tin nhắn chat với chuyên gia đã kết nối. App functionality. |

- [ ] Không khai báo: vị trí, danh bạ, thông tin tài chính, tệp, lịch, nhật ký cuộc gọi, hoạt động ứng dụng cho quảng cáo, mã định danh thiết bị cho quảng cáo.
- [ ] Mã vạch gửi tới Open Food Facts chỉ là dãy số của sản phẩm, không kèm thông tin định danh người dùng, nên không cần khai báo là dữ liệu người dùng.
- [ ] Google Gemini xử lý ảnh theo yêu cầu của bạn (nhà cung cấp dịch vụ), nên không tính là "chia sẻ". Chuyên gia chỉ thấy dữ liệu sau khi người dùng chủ động kết nối (hành động do người dùng thực hiện), nên không khai báo là chia sẻ; nếu muốn thận trọng hơn, có thể khai báo Health info là "Shared with: health professionals" tại mục chia sẻ.
- [ ] Kiểm tra: (a) nếu máy chủ lưu nhật ký lỗi hoặc ghi IP lâu dài, thêm "App info and performance > Crash logs/Diagnostics" và "Device or other IDs" tương ứng; (b) nếu cuộc gọi video chạy qua dịch vụ bên thứ ba trong ứng dụng, khai báo Audio và Video là xử lý tạm thời; (c) đối chiếu bảng này với trang chính sách quyền riêng tư để hai bên khớp nhau.

## 7. Ứng dụng sức khỏe (Policy > App content > Health apps)

- [ ] Ứng dụng có tính năng sức khỏe? Yes.
- [ ] Loại tính năng: Dinh dưỡng và quản lý cân nặng (Nutrition and weight management). Có thể thêm theo dõi hoạt động và thể dục (Activity and fitness) vì có nhật ký vận động.
- [ ] Không phải thiết bị y tế: ứng dụng không chẩn đoán, điều trị, chữa hay phòng bệnh; chỉ cung cấp thông tin dinh dưỡng tham khảo, kèm lời nhắc hỏi bác sĩ hoặc chuyên gia.
- [ ] Không dùng Health Connect, không đo chỉ số sinh học bằng cảm biến. Kiểm tra: nếu build Android có dùng Health Connect hoặc cảm biến, cập nhật lại.
- [ ] Không có nghiên cứu trên người (human subjects research): No.
- [ ] Kiểm tra: lời miễn trừ "thông tin tham khảo, không phải lời khuyên y tế" phải hiện trong ứng dụng, và mô tả cửa hàng đã có sẵn câu này.

## 8. Khai báo khác trong App content

- [ ] Ứng dụng chính phủ: No. Tính năng tài chính: No. Ứng dụng tin tức: No. Ứng dụng theo dõi COVID-19: No.
- [ ] Nội dung do người dùng tạo (UGC): tin nhắn chỉ giữa người dùng và chuyên gia đã kết nối, không công khai. Kiểm tra: nếu Console hỏi, nêu cách báo cáo hoặc hủy kết nối chuyên gia (nút "Hủy kết nối" có trong ứng dụng).
- [ ] Quyền Android cần giải thích nếu có khai báo trong bản build: Camera (quét mã vạch, chụp ảnh bữa ăn, gọi video), Micro (gọi video), Thông báo (nhắc uống nước).

## 9. Trước khi gửi

- [ ] Kiểm tra mọi ảnh trong cửa hàng khớp giao diện bản build hiện tại.
- [ ] Nếu tài khoản nhà phát triển là cá nhân tạo sau tháng 11/2023, Play có thể yêu cầu kiểm thử đóng với tối thiểu 12 người trong 14 ngày liên tục trước khi xin phát hành production. Tài khoản tổ chức không bị yêu cầu này.
