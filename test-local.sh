#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
PORT_TEST="${PORT_TEST:-4099}"

echo "=== 1/4: Kiểm tra trích xuất dữ liệu từ EMR-HUP.html ==="
node "$ROOT_DIR/scripts/extract-emr-data.mjs" >/dev/null
echo "✓ Dữ liệu seed và logo hợp lệ."

echo "=== 2/4: Chạy Unit Test & API Integration Test (Backend) ==="
(cd "$ROOT_DIR/backend" && npm test)

echo "=== 3/4: Build Backend & Frontend ==="
(cd "$ROOT_DIR/backend" && npm run build)
(cd "$ROOT_DIR/frontend" && npm run build)

echo "=== 4/4: Smoke Test HTTP trực tiếp (DATA_MODE=local, port $PORT_TEST) ==="
(cd "$ROOT_DIR/backend" && DATA_MODE=local PORT="$PORT_TEST" node dist/server.js) &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT

sleep 2

node -e "
(async () => {
  const base = 'http://localhost:${PORT_TEST}';
  const health = await fetch(base + '/api/health').then(r => r.json());
  if (!health.ok) throw new Error('Health check failed');

  const login = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@hup.edu.vn', password: 'Password123!' })
  }).then(r => r.json());
  if (!login.token) throw new Error('Login failed');

  const headers = { Authorization: 'Bearer ' + login.token, 'Content-Type': 'application/json' };
  const patients = await fetch(base + '/api/patients', { headers }).then(r => r.json());
  const exercises = await fetch(base + '/api/exercises', { headers }).then(r => r.json());
  const cdss = await fetch(base + '/api/cdss/evaluate', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      patientCode: 'BA-26001',
      candidateMed: { drug: 'Clarithromycin', dose: '500 mg', route: 'Uống', freq: '2 lần/ngày' }
    })
  }).then(r => r.json());

  if (patients.total !== 25) throw new Error('Expected 25 patients');
  if (exercises.total !== 25) throw new Error('Expected 25 exercises');
  if (!cdss.blocked) throw new Error('Expected Clarithromycin+Simvastatin to be blocked');

  console.log('✓ Health:', health.mode);
  console.log('✓ Login:', login.user.email, '(' + login.user.role + ')');
  console.log('✓ Patients:', patients.total, '| Exercises:', exercises.total);
  console.log('✓ CDSS Block Test (BA-26001 + Clarithromycin): blocked =', cdss.blocked);
})().catch(err => {
  console.error('✗ Smoke test failed:', err);
  process.exit(1);
});
"

echo ""
echo "🎉 TẤT CẢ BÀI TEST LOCAL ĐỀU ĐẠT!"
