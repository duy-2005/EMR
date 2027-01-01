import React from 'react';

export const HelpPage: React.FC = () => (
  <>
    <h1>Hướng dẫn sử dụng EMR-HUP</h1>

    <section className="card pad stack">
      <h2>1. Quy trình giải bài tập cho Sinh viên</h2>
      <p>
        Đăng nhập bằng tài khoản sinh viên của bạn để vào không gian thực hành riêng (dữ liệu
        lưu độc lập theo từng tài khoản trên Supabase / Backend).
      </p>
      <p>
        Mở mục <b>Tiến độ bài tập</b> để xem danh sách 25 ca lâm sàng, trạng thái (Chưa làm /
        Đang nháp / Đã nộp / Đã chấm) và điểm số. Bấm <b>Làm bài</b> để chuyển sang ca tương ứng.
      </p>
      <p>
        Đọc hồ sơ bệnh án, diễn biến 4 mốc, kết quả LIS (CKD-EPI 2021, Schwartz 2009,
        Cockcroft–Gault) và sơ đồ PACS nếu có. Với ca đã ra viện, bấm{' '}
        <b>Thực hành theo mốc</b> để mở bản sao thực hành và thử kê đơn.
      </p>
      <p>
        Trong mục <b>Bài tập thực hành</b>, điền <b>Nhận xét của sinh viên</b> và{' '}
        <b>Nguồn đã tra cứu</b>, có thể <b>Lưu nháp</b> hoặc bấm <b>Nộp bài làm</b>. Sau khi
        nộp, <b>Gợi ý tự đánh giá</b> sẽ tự động mở khóa và bạn có thể bấm{' '}
        <b>In / Lưu PDF</b>.
      </p>
    </section>

    <section className="card pad stack">
      <h2>2. Ba mức xử lý cảnh báo CDSS</h2>
      <div className="row wrap">
        <span className="pill s0">Thông tin · nhắc nhở</span>
        <span className="pill s1">Cảnh báo · bắt buộc nhập lý do nếu vẫn kê</span>
        <span className="pill s2">Chặn · không cho lưu y lệnh</span>
      </div>
      <p>
        Mọi lượt đánh giá, chấp nhận hoặc vượt cảnh báo đều được Backend ghi lại vào bảng{' '}
        <code>cdss_logs</code> để giảng viên / dược sĩ theo dõi và xuất báo cáo CSV.
      </p>
    </section>

    <section className="card pad stack">
      <h2>3. Dành cho Dược sĩ &amp; Giảng viên</h2>
      <p>
        Tài khoản <b>Dược sĩ</b> quản lý quy tắc CDSS (tạo, sửa, sao chép, bật/tắt, xóa) và
        xem toàn bộ lịch sử cảnh báo.
      </p>
      <p>
        Tài khoản <b>Giảng viên</b> có thêm màn hình <b>Chấm bài &amp; Thống kê</b> để lọc bài
        nộp theo lớp/ca, xem chi tiết câu trả lời &amp; nguồn tra cứu, chấm điểm và phản hồi
        trực tiếp cho sinh viên.
      </p>
      <div className="note">
        Hệ thống đào tạo sử dụng dữ liệu giả lập, không kết nối bệnh viện thật và không thay thế
        quyết định chuyên môn lâm sàng.
      </div>
    </section>
  </>
);
