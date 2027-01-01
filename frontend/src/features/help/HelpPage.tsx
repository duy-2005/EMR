import React from 'react';

export const HelpPage: React.FC = () => (
  <>
    <h1>Hướng dẫn sử dụng EMR-HUP</h1>

    <section className="card pad stack">
      <h2>1. Quy trình giải bài tập cho Sinh viên</h2>
      <p>
        Mở web là vào thẳng chế độ <b>Bác sĩ</b> (sinh viên đóng vai trải nghiệm Bác sĩ và
        Dược sĩ) với không gian thực hành riêng theo từng trình duyệt (không cần đăng ký tài
        khoản). Mọi chỉnh sửa trên bản thực hành không làm thay đổi hồ sơ bệnh án gốc.
      </p>
      <p>
        Mở mục <b>Tiến độ bài tập</b> để xem danh sách ca lâm sàng, trạng thái (Chưa làm /
        Đang nháp / Đã nộp / Đã chấm) và điểm số. Bấm <b>Làm bài</b> để chuyển sang ca tương ứng.
      </p>
      <p>
        Đọc hồ sơ bệnh án, diễn biến theo từng mốc ngày, kết quả LIS (CKD-EPI 2021, Schwartz 2009,
        Cockcroft–Gault) và hình ảnh PACS nếu có. Với ca đã ra viện, bấm{' '}
        <b>Thực hành theo mốc</b> để mở bản sao thực hành và thử kê đơn.
      </p>
      <p>
        Trong mục <b>Bài tập thực hành</b>, điền <b>Họ tên</b>, <b>Mã SV</b>, <b>Lớp</b>,{' '}
        <b>Nhận xét của sinh viên</b> và <b>Nguồn đã tra cứu</b>, rồi bấm <b>Lưu nháp</b> hoặc{' '}
        <b>Nộp bài làm</b>. Toàn bộ thao tác chỉnh sửa và cảnh báo CDSS đã gặp sẽ được gửi kèm
        cho Giảng viên chấm bài. Bạn có thể bấm <b>In / Lưu PDF</b> để lưu bản cứng.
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
        Chế độ <b>Dược sĩ</b> cho phép sao chép và tự tạo quy tắc CDSS thử nghiệm, nhưng{' '}
        <b>không sửa/tắt/xóa được các quy tắc chuẩn</b> của hệ thống và chỉ xem lịch sử cảnh
        báo của chính mình.
      </p>
    </section>

    <section className="card pad stack">
      <h2>3. Dành cho Giảng viên</h2>
      <p>
        Bấm <b>Giảng viên 🔒</b> ở góc trên bên phải và nhập mật khẩu để mở đầy đủ quyền quản
        trị:
      </p>
      <p>
        • <b>Ngân hàng đề &amp; Đáp án:</b> xem đề bài và đáp án / gợi ý chấm điểm (ẩn hoàn toàn
        khỏi sinh viên).
      </p>
      <p>
        • <b>Quản lý bệnh án:</b> thêm/sửa/xóa ca bệnh đa mốc theo ngày, chỉnh chỉ số theo dõi
        chính (INR, CRP...), tải ảnh PACS thật lên Supabase Storage và cập nhật đề bài/đáp án.
      </p>
      <p>
        • <b>Chấm bài &amp; Thống kê:</b> xem bài nộp, thời gian nộp/sửa, nhật ký thao tác &amp;
        cảnh báo CDSS của sinh viên, chấm điểm, <b>Xuất CSV bảng điểm</b> và dọn bài đã chấm.
      </p>
      <div className="note">
        Hệ thống đào tạo sử dụng dữ liệu giả lập, không kết nối bệnh viện thật và không thay thế
        quyết định chuyên môn lâm sàng.
      </div>
    </section>
  </>
);
