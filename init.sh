#!/usr/bin/env bash
# jbskeleton 初始化脚本 (macOS / Linux / WSL)
# 用法: bash init.sh 或 bash init.sh --compose

set -e

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

CYAN='\033[36m'; GREEN='\033[32m'; YELLOW='\033[33m'; RED='\033[31m'; NC='\033[0m'
step() { echo -e "\n${CYAN}==> $1${NC}"; }
ok()   { echo -e "  ${GREEN}[OK]${NC} $1"; }
warn() { echo -e "  ${YELLOW}[!]${NC} $1"; }
err()  { echo -e "  ${RED}[X]${NC} $1"; }

echo -e "${CYAN}======================================${NC}"
echo -e "${CYAN}  jbskeleton 项目初始化${NC}"
echo -e "${CYAN}======================================${NC}"

# ---------- 1. 环境检查 ----------
step "检查运行环境"

if ! command -v node >/dev/null 2>&1; then
  err "未找到 Node.js，请先安装 22 以上版本: https://nodejs.org/"
  exit 1
fi
NODE_VERSION="$(node --version | sed 's/^v//')"
NODE_MAJOR="${NODE_VERSION%%.*}"
if [ "$NODE_MAJOR" -lt 22 ]; then
  err "Node.js 版本为 $NODE_VERSION，需要 22 或更高"
  exit 1
fi
ok "Node.js $NODE_VERSION"

if [ "${1:-}" = "--compose" ]; then
  exec node "$ROOT/init-compose.js"
fi

if ! command -v yarn >/dev/null 2>&1; then
  warn "未找到 yarn，正在安装..."
  npm install -g yarn || { err "yarn 安装失败，请手动执行 npm install -g yarn"; exit 1; }
fi
ok "yarn $(yarn --version)"

# ---------- 2. 交互配置 ----------
step "项目配置"

DEFAULT_NAME="$(basename "$ROOT")"
read -r -p "项目名称（用作数据库名，只用小写字母数字下划线）[$DEFAULT_NAME]: " PROJECT_NAME
PROJECT_NAME="${PROJECT_NAME:-$DEFAULT_NAME}"
PROJECT_NAME="$(echo "$PROJECT_NAME" | tr -c 'A-Za-z0-9_' '_' | sed 's/_*$//')"

read -r -p "后台标题 [$PROJECT_NAME Admin]: " APP_TITLE
APP_TITLE="${APP_TITLE:-$PROJECT_NAME Admin}"

read -r -p "后端 API 端口 [16000]: " API_PORT
API_PORT="${API_PORT:-16000}"

read -r -p "前端端口 [5173]: " WEB_PORT
WEB_PORT="${WEB_PORT:-5173}"

read -r -p "MongoDB 地址 [127.0.0.1:27017]: " MONGO_HOST
MONGO_HOST="${MONGO_HOST:-127.0.0.1:27017}"

MONGO_URL="mongodb://$MONGO_HOST/$PROJECT_NAME"

echo ""
echo "  项目名称  : $PROJECT_NAME"
echo "  后台标题  : $APP_TITLE"
echo "  API 端口  : $API_PORT"
echo "  前端端口  : $WEB_PORT"
echo ""
read -r -p "确认以上配置? (Y/n): " CONFIRM
if [ "$CONFIRM" = "n" ] || [ "$CONFIRM" = "N" ]; then
  warn "已取消，请重新运行脚本"
  exit 0
fi

# ---------- 3. 写配置文件 ----------
step "写入环境配置"

INIT_MONGO_URL="$MONGO_URL" INIT_PORT="$API_PORT" node "$ROOT/koa-server/config/initEnv.js"
ok "koa-server/.env.local"

ADMIN_ENV="$ROOT/jb-admin/.env.development"
sed -i.bak \
  -e "s|^VITE_APP_BASE_API .*$|VITE_APP_BASE_API = 'http://localhost:$API_PORT'|" \
  -e "s|^VITE_APP_TITLE .*$|VITE_APP_TITLE = '$APP_TITLE'|" \
  "$ADMIN_ENV"
rm -f "$ADMIN_ENV.bak"
ok "jb-admin/.env.development"

# ---------- 4. 安装依赖 ----------
step "安装后端依赖（可能需要几分钟）"
(cd "$ROOT/koa-server" && yarn install) || { err "后端依赖安装失败"; exit 1; }
ok "koa-server 依赖就绪"

step "安装前端依赖（可能需要几分钟）"
(cd "$ROOT/jb-admin" && yarn install) || { err "前端依赖安装失败"; exit 1; }
ok "jb-admin 依赖就绪"

# ---------- 5. 生成启动脚本 ----------
step "生成启动脚本"

cat > "$ROOT/start-backend.sh" <<EOF
#!/usr/bin/env bash
cd "\$(dirname "\${BASH_SOURCE[0]}")/koa-server" && yarn dev
EOF

cat > "$ROOT/start-frontend.sh" <<EOF
#!/usr/bin/env bash
cd "\$(dirname "\${BASH_SOURCE[0]}")/jb-admin" && yarn dev --port $WEB_PORT
EOF

chmod +x "$ROOT/start-backend.sh" "$ROOT/start-frontend.sh"
ok "start-backend.sh / start-frontend.sh"

# ---------- 完成 ----------
echo ""
echo -e "${GREEN}======================================${NC}"
echo -e "${GREEN}  初始化完成${NC}"
echo -e "${GREEN}======================================${NC}"
echo ""
echo "启动（建议开两个终端）:"
echo "  ./start-backend.sh    ->  http://localhost:$API_PORT"
echo "  ./start-frontend.sh   ->  http://localhost:$WEB_PORT/admin/"
echo ""
echo "首次创建 admin 的密码请从 koa-server/.env.local 的 ADMIN_PASSWORD 或显式环境变量读取。"
echo ""
echo "下一步:"
echo "  - 确认 MongoDB 已启动"
echo "  - 首次登录后请修改密码，生产环境请单独配置凭据"
echo "  - 参考 .claude/skills/jb-init-project 清理示例代码"
echo ""
