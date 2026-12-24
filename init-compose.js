// 在项目根目录运行 node init-compose.js，无需安装依赖或启动 Docker。
const { initialize } = require('./koa-server/config/initEnv');

initialize({ compose: true });
console.info('Compose 配置已就绪。请从根目录 .env 或显式设置的环境变量读取凭据。');
