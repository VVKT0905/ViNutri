/** Tài khoản demo (email + mật khẩu công khai trong README). */
export const DEMO_ACCOUNTS = [
  { email: 'admin@vinutri.vn', password: 'Admin@123', role: 'ADMIN', fullName: 'Quản trị ViNutri' },
  { email: 'demo@vinutri.vn', password: 'Demo@1234', role: 'USER', fullName: 'Nguyễn Minh Anh' },
  { email: 'hung@vinutri.vn', password: 'Demo@1234', role: 'USER', fullName: 'Trần Văn Hùng' },
  { email: 'bs.lan@vinutri.vn', password: 'Expert@123', role: 'EXPERT', fullName: 'BS. Lê Thị Lan', expert: { expertType: 'DOCTOR', specialty: 'Nội tiết – Đái tháo đường, rối loạn chuyển hóa', licenseNo: 'CCHN-079-00123', bio: 'Bác sĩ nội tiết 12 năm kinh nghiệm, tư vấn dinh dưỡng cho người tiểu đường, gút, mỡ máu.', yearsExperience: 12, verificationStatus: 'APPROVED' } },
  { email: 'hlv.minh@vinutri.vn', password: 'Expert@123', role: 'EXPERT', fullName: 'HLV. Phạm Quang Minh', expert: { expertType: 'COACH', specialty: 'Giảm mỡ – tăng cơ, chạy bộ', licenseNo: 'PT-ACE-55821', bio: 'Huấn luyện viên cá nhân chứng chỉ ACE, chuyên giảm mỡ cho dân văn phòng.', yearsExperience: 6, verificationStatus: 'APPROVED' } },
  { email: 'cg.hoa@vinutri.vn', password: 'Expert@123', role: 'EXPERT', fullName: 'ThS. Đỗ Thu Hoa', expert: { expertType: 'NUTRITIONIST', specialty: 'Dinh dưỡng lâm sàng, ăn chay', licenseNo: 'DD-2019-0457', bio: 'Thạc sĩ dinh dưỡng, chờ duyệt hồ sơ.', yearsExperience: 5, verificationStatus: 'PENDING' } },
];

export const DEMO_EMAILS = DEMO_ACCOUNTS.map((a) => a.email);
