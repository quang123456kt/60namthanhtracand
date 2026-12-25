#!/usr/bin/env bash
set -euo pipefail
umask 077
mkdir -p data

# The runtime password is not needed by npx, dependencies or the browser bundle.
(
  unset INITIAL_ADMIN_PASSWORD ADMIN_BOOTSTRAP_PASSCODE GITHUB_TOKEN GH_TOKEN
  export VITE_API_BASE_URL=''
  npx --yes bun@1.5.0 install --frozen-lockfile --ignore-scripts
  node_modules/.bin/vite build
)

# Keep this demo, including its keys, inside this codespace's ignored data directory.
unset ADMIN_BOOTSTRAP_PASSCODE GITHUB_TOKEN GH_TOKEN ALLOWED_ORIGINS
export APP_ENV=STAGING NODE_ENV=production PORT=3000 LISTEN_HOST=127.0.0.1
export SQLITE_DB_PATH="$PWD/data/preview.db" VAULT_DIR="$PWD/data/preview-vault" MEDIA_UPLOAD_DIR="$PWD/data/preview-media"
if [[ ! -s data/preview.key ]]; then
  node -p 'require("node:crypto").randomBytes(32).toString("hex")' >data/preview.key
fi
export SESSION_SECRET
SESSION_SECRET="$(<data/preview.key)"
unset VAULT_MASTER_KEY
nohup node server.ts </dev/null >data/preview.log 2>&1 &
pid=$!
for attempt in {1..60}; do
  if ! kill -0 "$pid" 2>/dev/null; then
    echo "Không khởi động được bản thử. Xem thông báo trong data/preview.log."
    exit 1
  fi
  if curl --silent --fail "http://127.0.0.1:3000/api/auth/bootstrap-status" >/dev/null; then
    echo "Mở Ports → Thanh tra số (3000) → Cán bộ. Chỉ dùng dữ liệu giả lập."
    exit 0
  fi
  sleep 1
done
echo "Chưa mở được cổng 3000. Kiểm tra data/preview.log."
exit 1
