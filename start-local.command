#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

echo "=================================================="
echo "  EMR-HUP • Khởi chạy môi trường TEST LOCAL"
echo "=================================================="

if [ ! -f "$ROOT_DIR/backend/.env" ]; then
  cp "$ROOT_DIR/backend/.env.example" "$ROOT_DIR/backend/.env"
  echo "[+] Đã tạo backend/.env mặc định (DATA_MODE=local)"
fi

if [ ! -d "$ROOT_DIR/backend/node_modules" ]; then
  echo "[+] Đang cài dependencies cho backend..."
  (cd "$ROOT_DIR/backend" && npm install)
fi

if [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "[+] Đang cài dependencies cho frontend..."
  (cd "$ROOT_DIR/frontend" && npm install)
fi

cleanup() {
  echo ""
  echo "[!] Đang dừng Backend và Frontend..."
  kill "${BACK_PID:-}" "${FRONT_PID:-}" 2>/dev/null || true
  wait "${BACK_PID:-}" "${FRONT_PID:-}" 2>/dev/null || true
  echo "[✓] Đã dừng."
}
trap cleanup EXIT INT TERM

echo "[+] Khởi động Backend tại http://localhost:4000 ..."
(cd "$ROOT_DIR/backend" && DATA_MODE=local npm run dev) &
BACK_PID=$!

echo "[+] Khởi động Frontend tại http://localhost:5173 ..."
(cd "$ROOT_DIR/frontend" && npm run dev) &
FRONT_PID=$!

sleep 3

echo ""
echo "=================================================="
echo "  HỆ THỐNG ĐANG CHẠY LOCAL"
echo "  Frontend: http://localhost:5173"
echo "  Backend : http://localhost:4000/api/health"
echo ""
echo "  Tài khoản demo (Mật khẩu: Password123!):"
echo "  - Sinh viên  : student@hup.edu.vn"
echo "  - Dược sĩ    : pharmacist@hup.edu.vn"
echo "  - Giảng viên : lecturer@hup.edu.vn"
echo ""
echo "  Nhấn Ctrl + C để dừng cả 2 server."
echo "=================================================="

if command -v open >/dev/null 2>&1; then
  open "http://localhost:5173" || true
fi

wait
