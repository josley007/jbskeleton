# 历史

## 2026-10-06 交出前整理

- 默认口令从旧项目密码换成 `JbAdmin@2026`，可用 `ADMIN_PASSWORD` 覆盖。
- 顶栏不再写死 `JBADMINV3`，改读 `VITE_APP_TITLE`。
- 开发用 JWT 只留占位。本机 compose 的 `.env`（含真实密钥）已从工作区删除，不进分发包。
- `POST /register`、`POST /file` 移出匿名白名单。
- OpenAI 客户端不再写死 `localhost:7890`，改为读 `HTTPS_PROXY` / `HTTP_PROXY`；不配置时不加载。
- skill 与文档里过时的角色白名单、Node 20、pdfmake 体积、已删除组件已对齐到当前代码。
- 封禁名单不再写死旧公网 IP，改读 `BAN_IPS`。小程序参考实现里的域名和 token 改读环境变量。部门树不再过滤旧项目部门名。
- 删掉未引用的 `alcha.png`。登录页预填开关与 `VITE_APP_MOCK` 对齐。
