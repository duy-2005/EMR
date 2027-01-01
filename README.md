# EMR-HUP Full-Stack (Backend + Frontend + Supabase + Render)

Hệ thống mô phỏng bệnh án điện tử (**EMR-HUP**) tích hợp bộ máy cảnh báo lâm sàng (**CDSS**), đăng nhập phân quyền người dùng và quản lý/chấm **25 ca bài tập dược lâm sàng**.

Tệp gốc [EMR-HUP.html](EMR-HUP.html) được giữ nguyên; toàn bộ dữ liệu bệnh án, 4 mốc thời gian lâm sàng, danh mục 2.662 dòng thuốc, 25 bài tập, 28 quy tắc CDSS và logo HUP được trích xuất tự động sang `supabase/seed/seed-data.json` và `frontend/public/logo-hup.webp`.

---

## Cấu trúc thư mục

```text
EMR/
├── EMR-HUP.html                      # Tệp gốc (giữ nguyên)
├── render.yaml                       # Render Blueprint (Backend Web Service + Frontend Static Site)
├── scripts/
│   └── extract-emr-data.mjs          # Script trích xuất dữ liệu & logo từ EMR-HUP.html
├── supabase/
│   ├── migrations/
│   │   └── 001_initial_schema.sql    # Schema PostgreSQL + Trigger Auth + RLS Policies
│   └── seed/
│       ├── seed-data.json            # Dữ liệu seed đã trích xuất
│       └── seed.mjs                  # Script upsert idempotent lên Supabase
├── backend/                          # Express 4 + TypeScript (CommonJS)
│   └── src/
│       ├── config/                   # Đọc env & khởi tạo Supabase client
│       ├── middleware/               # Auth JWT, RBAC, Error handler
│       ├── shared/                   # Types, clinical-math, cdss-engine, repositories
│       └── modules/                  # 7 module độc lập (routes / controller / service)
│           ├── auth/                 # Đăng ký, đăng nhập, hồ sơ
│           ├── patients/             # 25 bệnh án, bộ lọc nâng cao, xuất CSV
│           ├── practice/             # Bản thực hành theo mốc tách biệt theo từng user
│           ├── pharmacy/             # Kho thuốc & Tra cứu nhóm dược lý / nhãn thuốc
│           ├── cdss/                 # Quy tắc CDSS, đánh giá, commit & lịch sử cảnh báo
│           ├── exercises/            # 25 bài tập, lưu nháp, nộp bài, mở khóa gợi ý
│           └── instructor/           # Chấm bài, nhận xét & thống kê cho giảng viên
└── frontend/                         # React + Vite + TypeScript
    └── src/
        ├── components/               # ModalDialog, DataTable, SvgChart, AppShell, Icons
        ├── context/                  # AuthContext, AppContext
        ├── lib/                      # API client, constants, công thức hiển thị
        └── features/                 # Các màn hình chia theo tính năng
```

---

## 1. Chạy thử ngay ở máy cục bộ (Local Demo — chưa cần Supabase)

Mặc định khi chưa cấu hình `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`, backend chạy ở chế độ `DATA_MODE=local` với dữ liệu seed sẵn trong bộ nhớ.

**Terminal 1 — Backend (`http://localhost:4000`):**
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

**Terminal 2 — Frontend (`http://localhost:5173`):**
```bash
cd frontend
npm install
npm run dev
```

### Truy cập nhanh không cần màn hình đăng nhập
- Mở web là **vào thẳng** hệ thống ở chế độ **Sinh viên**, có nút chuyển nhanh **Sinh viên ↔ Dược sĩ** ở góc trên bên phải.
- Bấm **Giảng viên 🔒** ở góc trên bên phải để mở hộp thoại nhập **một ô mật khẩu duy nhất** (mặc định `HUP@2026`, đổi qua biến môi trường `LECTURER_PASSWORD` ở `backend/.env` hoặc Render).
- *(Khi deploy lên Render, nhớ đặt thêm `LECTURER_PASSWORD` và `JWT_SECRET` trong tab Environment của dịch vụ Backend).*

---

## 2. Kết nối dữ liệu với Supabase

1. Tạo một project mới trên [Supabase](https://supabase.com/).
2. Vào **SQL Editor** và chạy toàn bộ nội dung tệp `supabase/migrations/001_initial_schema.sql`.
3. Vào **Project Settings → API**, lấy:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
4. Điền vào `backend/.env` và đổi `DATA_MODE=supabase`.
5. Chạy seed toàn bộ dữ liệu (25 bệnh án, 100 mốc lâm sàng, 2.662 dòng thuốc, 25 bài tập, 28 quy tắc CDSS):
   ```bash
   cd backend
   npm run seed
   ```
6. **Lưu ý về phân quyền tài khoản:** Khi `NODE_ENV=production`, người đăng ký mới mặc định có vai trò `student`. Để nâng một tài khoản lên `pharmacist`, `lecturer` hoặc `admin`, cập nhật cột `role` trong bảng `public.profiles` trên Supabase Table Editor.

---

## 3. Deploy lên Render (Tách đôi Backend & Frontend)

Repo đã có sẵn tệp [`render.yaml`](render.yaml):

1. Đẩy mã nguồn lên GitHub / GitLab.
2. Trên [Render](https://render.com/), chọn **New → Blueprint** và chọn repository này.
3. Render sẽ tự tạo 2 dịch vụ:
   - `emr-hup-backend` (Web Service Node.js, `rootDir: backend`, health check `/api/health`).
   - `emr-hup-frontend` (Static Site React/Vite, `rootDir: frontend`, rewrite SPA `/* → /index.html`).
4. Điền các biến môi trường:
   - Trên **`emr-hup-backend`**: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, và `CORS_ORIGIN` (URL của `emr-hup-frontend`, ví dụ `https://emr-hup-frontend.onrender.com`).
   - Trên **`emr-hup-frontend`**: `VITE_API_BASE_URL` (URL của `emr-hup-backend`, ví dụ `https://emr-hup-backend.onrender.com`).

---

## 4. Kiểm thử & Build

```bash
# 1. Trích xuất lại dữ liệu từ EMR-HUP.html (nếu tệp gốc thay đổi)
node scripts/extract-emr-data.mjs

# 2. Chạy unit test & integration test cho Backend
cd backend && npm test && npm run build

# 3. Build Frontend
cd ../frontend && npm run build
```

---

## 5. Cách thêm chức năng mới sau này

- **Thêm module Backend mới:** tạo thư mục `backend/src/modules/<ten-module>/` gồm `routes.ts`, `controller.ts`, `service.ts`, sau đó gắn vào `backend/src/app.ts` bằng `app.use('/api/<ten-module>', create<Ten>Router(repo, requireAuth))`.
- **Thêm màn hình Frontend mới:** tạo thư mục `frontend/src/features/<ten-feature>/`, thêm `<Route>` trong `frontend/src/App.tsx` và mục menu trong `frontend/src/components/AppShell.tsx`.
- **Thay đổi dữ liệu DB:** thêm file migration mới (`supabase/migrations/002_...sql`) và mở rộng interface `EmrRepository` trong `backend/src/shared/repository.ts`.
