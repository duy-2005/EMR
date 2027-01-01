import React from 'react';
import { ExerciseSnapshot } from '../../types';

export const PrintableWorkPaper: React.FC<{ snapshot: ExerciseSnapshot | null }> = ({
  snapshot,
}) => {
  if (!snapshot) return <section id="workPaper" />;

  return (
    <section id="workPaper" aria-hidden="true">
      <div className="paperHead">
        <img alt="" src="/logo-hup.webp" />
        <div>
          <b>TRƯỜNG ĐẠI HỌC DƯỢC HÀ NỘI</b>
          <br />
          EMR-HUP &nbsp; / &nbsp; Bệnh án điện tử mô phỏng
        </div>
      </div>

      <h1>
        Bài tập {String(snapshot.no).padStart(2, '0')} · {snapshot.title}
      </h1>
      <div className="paperMeta">
        {[
          snapshot.student,
          snapshot.code ? `Mã SV ${snapshot.code}` : '',
          `Lưu lúc ${snapshot.saved}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </div>

      <h2>Ca lâm sàng · Bệnh nhân {snapshot.patient}</h2>
      <p>
        {[
          snapshot.pid,
          snapshot.sex,
          `${snapshot.age} tuổi`,
          snapshot.week ? `Thai ${snapshot.week} tuần` : '',
          snapshot.ward,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p>{snapshot.when}</p>

      <h2>Tóm tắt ca</h2>
      <p>
        <b>Chẩn đoán</b> {snapshot.dx}
      </p>
      <p>
        <b>Vào viện</b> {snapshot.story}
      </p>
      <p>
        <b>Tiền sử</b> {snapshot.history}
      </p>
      <p>
        <b>Thuốc trước nhập viện</b> {snapshot.prior}
      </p>
      <p>
        <b>Dị ứng</b> {snapshot.allergy}
      </p>
      {snapshot.status !== snapshot.story && (
        <p>
          <b>Diễn biến tại mốc đã chọn</b> {snapshot.status}
        </p>
      )}
      <p>
        <b>Sinh hiệu</b> {snapshot.vital}
      </p>
      <p>
        <b>Xét nghiệm và chỉ số theo dõi</b> {snapshot.labs}
      </p>
      <p>
        <b>Thuốc tại mốc đã chọn</b> {snapshot.meds}
      </p>

      <h2>Câu hỏi cần thực hành</h2>
      <p>{snapshot.question}</p>

      <h2>Câu trả lời của sinh viên</h2>
      <p className="paperText">{snapshot.answer}</p>

      <h2>Nguồn đã tra cứu</h2>
      <p className="paperText">{snapshot.refs}</p>

      <div className="paperEnd">
        EMR-HUP · Dữ liệu giả định phục vụ đào tạo dược lâm sàng
      </div>
    </section>
  );
};
