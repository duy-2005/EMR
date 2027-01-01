# EMR-HUP Full-Stack (Backend + Frontend + Supabase + Render)

Hệ thống mô phỏng bệnh án điện tử (**EMR-HUP**) tích hợp bộ máy cảnh báo lâm sàng (**CDSS**), mở thẳng cho **Sinh viên / Dược sĩ** và bảo vệ khu vực **Giảng viên** bằng mật khẩu riêng.

Tệp gốc [EMR-HUP.html](EMR-HUP.html) được giữ nguyên; toàn bộ dữ liệu gốc được trích xuất tự động sang `supabase/seed/seed-data.json` và `frontend/public/logo-hup.webp`.

---

## Cấu trúc thư mục

```text
EMR/
├── EMR-HUP.html                      # Tệp gốc (giữ nguyên)
├── render.yaml                       # Render Blueprint (Backend Web Service + Frontend Static Site)
├── start-local.command               # Chạy nhanh Backend + Frontend local (Mac)
├── test-local.sh                     # Chạy tự động extract + unit/integration test + build + smoke test
├── scripts/
│   └── extract-emr-data.mjs          # Trích xuất dữ liệu & logo từ EMR-HUP.html
├── supabase/
│   ├── migrations/                   # SQL schema, RLS policies, grants & pacs_image_url
│   └── seed/                         # seed-data.json & seed.mjs (upsert idempotent)
├── backend/                          # Express 4 + TypeScript (CommonJS)
│   └── src/
│       ├── config/                   # env.ts (bắt buộc secrets mạnh ở prod) & supabase.ts
│       ├── middleware/               # auth, rbac, rate-limit, error-handler
│       ├── shared/                   # types, clinical-math, cdss-engine, repositories
│       └── modules/                  # auth, patients, practice, pharmacy, cdss, exercises, instructor
└── frontend/                         # React + Vite + TypeScript
    └── src/
        ├── components/               # ModalDialog, DataTable, SvgChart, AppShell, Icons
        ├── context/                  # AuthContext (auto guest + lecturer modal), AppContext
        ├── lib/                      # api client, constants
        └── features/                 # emr, prescribing, pharmacy, exercises, cdss-admin, instructor, help
```

---

## Phân quyền & Bảo mật

- **Sinh viên (vào thẳng):** Mỗi trình duyệt có phiên `guest` riêng (`deviceId`). Thực hành kê đơn/chỉnh sửa trên bản sao tách biệt, lưu nháp, nộp bài (kèm nhật ký thao tác & thời gian). **Không bao giờ** xem được đáp án gợi ý (`selfAssessmentHint`) qua UI hay API.
- **Dược sĩ (chuyển 1 chạm):** Sao chép và tạo quy tắc CDSS thử nghiệm của riêng mình; **không sửa/tắt/xóa** được 28 quy tắc chuẩn của hệ thống và chỉ xem được log cảnh báo của chính mình.
- **Giảng viên (`Giảng viên 🔒` — 1 ô mật khẩu):** Giới hạn thử tối đa **5 lần / 15 phút / IP**. Có toàn quyền:
  - Xem **Ngân hàng đề & Đáp án**.
  - **Quản lý bệnh án** (thêm/sửa/xóa ca bệnh đa mốc theo ngày, chỉ số theo dõi chính `INR/CRP...`, tải ảnh PACS thật lên Supabase Storage `pacs-images`).
  - **Chấm bài & Thống kê** (xem bài nộp, thời gian nộp/sửa, nhật ký thao tác & cảnh báo CDSS, **Xuất CSV bảng điểm**, **Dọn bài đã chấm** / **Xóa toàn bộ bài nộp**).
  - Quản lý toàn bộ quy tắc & **Lịch sử cảnh báo CDSS** (kèm xuất CSV & dọn log).

---

## 1. Chạy tại máy cục bộ

```bash
./start-local.command
```
Hoặc chạy kiểm thử tự động toàn bộ:
```bash
./test-local.sh
```

Mật khẩu Giảng viên khi chạy local: xem biến `LECTURER_PASSWORD` trong `backend/.env` (mặc định `HUP@2026`).

---

## 2. Kết nối Supabase

1. Vào **Supabase SQL Editor**, chạy lần lượt [001_initial_schema.sql](supabase/migrations/001_initial_schema.sql) (nếu đã chạy bản cũ thì chạy bổ sung `002`, `003`, `004`).
2. Điền `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` vào `backend/.env` (`DATA_MODE=supabase`).
3. Nạp dữ liệu gốc:
   ```bash
   cd backend && npm run seed
   ```

---

## 3. Deploy lên Render

1. Đổi repository GitHub sang **Private** để bảo mật `EMR-HUP.html` và `seed-data.json`.
2. Trên [Render](https://render.com/) chọn **New → Blueprint** → chọn repo này (tự đọc [`render.yaml`](render.yaml)).
3. Điền các biến môi trường:
   - **`emr-hup-backend`**: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LECTURER_PASSWORD` *(tối thiểu 8 ký tự, khác `HUP@2026`)*, `CORS_ORIGIN` *(URL frontend, không có dấu `/` cuối)*. `JWT_SECRET` được Render tự sinh.
   - **`emr-hup-frontend`**: `VITE_API_BASE_URL` *(URL backend, không có dấu `/` cuối)*.
4. Redeploy cả 2 dịch vụ sau khi cập nhật `CORS_ORIGIN` và `VITE_API_BASE_URL`.

---

## 4. Giữ Render không ngủ (Keep-Alive Cron Job)

Render gói miễn phí sẽ tự ngủ sau 15 phút không có truy cập. Có 2 cách miễn phí để ping `GET /api/health` mỗi 10 phút:

- **Cách 1 (khuyên dùng, chuẩn giờ tuyệt đối): [cron-job.org](https://cron-job.org/)**
  - Tạo tài khoản miễn phí → **Create Cronjob**.
  - URL: `https://<ten-backend-cua-ban>.onrender.com/api/health`
  - Schedule: **Every 10 minutes** → Save.
- **Cách 2 (tích hợp sẵn trong repo): GitHub Actions** ([`.github/workflows/keep-alive.yml`](.github/workflows/keep-alive.yml))
  - Vào GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**.
  - Name: `RENDER_BACKEND_URL`, Value: `https://<ten-backend-cua-ban>.onrender.com`.
  - *(Lưu ý: cron của GitHub Actions gói miễn phí đôi khi lệch 2–5 phút; nên dùng Cách 1 nếu muốn gần như 100% không bao giờ bị ngủ).*
