# Thiết kế giao diện: "Men lam trên men ngọc"

Ngày: 2026-11-30 · Mục tiêu: bỏ cảm giác "giao diện do AI tạo" (emoji làm icon, sidebar xanh đậm + thẻ trắng
bo tròn giống template, nhãn IN HOA, mũi tên "→"), thay bằng một bản sắc gắn với chủ đề: **bữa cơm gia đình Việt**.

## Ý tưởng
Gốc hình ảnh lấy từ đồ dùng trên mâm cơm Việt: bát đĩa gốm **men lam Bát Tràng** (xanh coban trên nền men trắng),
nền **men ngọc** (celadon thời Lý), mâm nhôm/đồng. Một điểm nhấn duy nhất: **hình mâm cơm nhìn từ trên xuống**
(nồi cơm ở giữa, các đĩa quanh mâm, bát của từng người ở chỗ ngồi), vừa là logo, vừa là biểu đồ chia khẩu phần
ở trang Gia đình. Mọi thứ khác yên tĩnh, kỷ luật.

## Màu (token)
| Tên | Hex | Dùng cho |
|---|---|---|
| men ngọc (nền) | `#F1F4F0` | nền trang |
| sứ trắng | `#FFFFFF` | bề mặt nội dung |
| men lam | `#233F8C` | màu chính: nút, mục đang chọn, liên kết, đạm |
| mực | `#1C2330` | chữ |
| sơn son | `#A8322D` | vượt ngưỡng, nguy hiểm |
| lá chuối | `#3E7B3E` | đạt mục tiêu, chất xơ |
| nghệ | `#C98E16` | tinh bột, nhắc nhở |
| cánh gián | `#8C5A2E` | chất béo |
| viền mâm | `#C9CCC6` | đường viền mâm, đường kẻ |

## Chữ
Một họ chữ: **Be Vietnam Pro** (thiết kế cho tiếng Việt, dấu thanh chuẩn), tự host bản 400/700 để chạy offline.
Thang cỡ 13 / 15 / 17 / 21 / 28 / 40 px. Số liệu dùng chữ số đều cột (tabular). Không IN HOA nhãn; nhãn dùng chữ
thường, nhỏ, màu nhạt.

## Bố cục
```
┌────────────┬──────────────────────────────────────────────┐
│ (mâm) ViNutri│  Thứ Hai 30/11 · 22/10 âm      [Tôi][Chồng][Bố][Con] │
│            │──────────────────────────────────────────────│
│ ▌Tổng quan │  Tiêu đề trang (28px, không emoji)            │
│  Nhật ký   │  nội dung căn trái, khối trắng viền mảnh      │
│  ...       │                                               │
└────────────┴──────────────────────────────────────────────┘
```
Sidebar sáng (nền men ngọc, kẻ phải mảnh), mục đang chọn có vạch men lam bên trái + chữ đậm. Icon nét mảnh tự vẽ (SVG).
Khối nội dung: nền trắng, viền 1px `#DDE3DC`, bo 12px, **không đổ bóng**. Thứ bậc bằng cỡ chữ và khoảng trắng.

## Nguyên tắc
1. Không emoji trong giao diện; icon là SVG nét đều 1.75px, chỉ đặt ở nơi giúp nhận diện (menu, nút hành động).
2. Một điểm nhấn: hình mâm cơm. Không gradient trang trí, không bóng đổ.
3. Chữ viết từ góc nhìn người dùng, câu thường, không mũi tên "→", không "eyebrow" IN HOA.
4. Màu mang nghĩa cố định (đạm = men lam, tinh bột = nghệ, béo = cánh gián, xơ/đạt = lá chuối, vượt = sơn son).
5. Đủ chuẩn: tương phản AA, focus bàn phím thấy rõ, tôn trọng prefers-reduced-motion, dùng được trên điện thoại.

## Đã soát lại so với các mặc định hay gặp
- Bỏ phương án "nền kem + chữ serif + điểm nhấn đất nung" (mặc định phổ biến) → nền men ngọc lạnh + men lam.
- Bỏ "thẻ trắng bo tròn đổ bóng xám" → khối viền mảnh không bóng, thứ bậc bằng chữ.
- Bỏ sidebar tối → sidebar sáng, vạch chỉ báo.
