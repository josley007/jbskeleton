# jbskeleton 一体化镜像：前端构建产物打进后端的 public/admin，一个容器同时提供 API 和后台
#
#   docker compose build
#   docker compose up -d
#
# 构建上下文是仓库根目录（需要同时访问 jb-admin 和 koa-server）。
#
# 默认走国内 npm 源：官方源在国内网络下经常连不上，或者因为宿主机时钟导致
# 证书校验失败（报 certificate has expired）。要用官方源：
#   docker compose build --build-arg NPM_REGISTRY=https://registry.yarnpkg.com

# ---------- 1. 构建后台管理端 ----------
FROM node:22-alpine AS admin-builder
ARG NPM_REGISTRY=https://registry.npmmirror.com
WORKDIR /build

# 先只拷依赖清单，让 yarn install 这层能命中缓存
COPY jb-admin/package.json jb-admin/yarn.lock ./
RUN yarn config set registry "$NPM_REGISTRY" && yarn install --frozen-lockfile --network-timeout 600000

COPY jb-admin/ ./
# /build 下的 @contracts/* 指向 ../koa-server/src/contracts/*，只复制共享类型。
COPY koa-server/src/contracts/*.ts /koa-server/src/contracts/
# 走 .env（production）：VITE_APP_BASE_API 为空 => 同源相对路径
#                        VITE_APP_BASE_URL=/admin/ => 与下面的静态挂载对应
RUN yarn build

# ---------- 2. 构建后端 ----------
# 构建和运行阶段使用相同的 libc，保证 sharp 等原生依赖可用。
FROM node:22-slim AS server-builder
ARG NPM_REGISTRY=https://registry.npmmirror.com
WORKDIR /deps

COPY koa-server/package.json koa-server/package-lock.json ./
COPY koa-server/vendor/ ./vendor/
RUN npm ci --include=dev --registry="$NPM_REGISTRY" --no-audit --no-fund

COPY koa-server/tsconfig.json ./
COPY koa-server/scripts/build.cjs ./scripts/
COPY koa-server/src/ ./src/
RUN npm run build && npm prune --omit=dev --offline --no-audit --no-fund

# ---------- 3. 运行 ----------
FROM node:22-slim
WORKDIR /app

# app.js 据此读取 .env.compose；本镜像不带 env 文件，配置一律由容器环境变量注入
ENV NODE_ENV=compose

# 编译好的依赖直接搬过来，运行镜像里不留编译工具链
COPY --from=server-builder /deps/node_modules ./node_modules
COPY koa-server/ ./
COPY --from=server-builder /deps/dist ./dist
COPY --from=admin-builder /build/dist ./public/admin

# 上传目录挂数据卷。不能挂 /app/public —— 那会把上面的 public/admin 盖掉
ENV UPLOAD_DIR=/app/data/upload
RUN mkdir -p /app/data/upload /app/logs

EXPOSE 80

# 容器编排负责重启，不需要 pm2 再包一层
CMD ["node", "app.js"]
