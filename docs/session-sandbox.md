# 会话执行与沙盒

在聊天页发送问题后，Koa 接受请求并取得会话写锁。SDK 的执行生命周期由服务端控制。浏览器连接只接收公开的回答片段和工具状态，断开或刷新不会取消执行。无需引入任务队列。

## 恢复和停止

- 接收问题时把 requestId、问题、模型和运行状态与锁一起写入会话。初次发送仍用现有流式接口。重开页面读取同一会话，运行期间约每秒更新一次快照，完成后读取正式回答。
- 提交回答、SDK checkpoint 和会话文件使用同一次带版本和锁条件的写入。相同 requestId 重发可取回已完成的结果。同一会话一次执行一轮；其他会话可以并行。
- 点击「停止生成」标记当前 requestId，取消 SDK 调用并阻止该轮提交。已发生的外部副作用（如保存知识）遵守各工具自己的幂等规则。取消运行不会回滚之前已保存的文件。
- API 进程若退出，已经完成的会话与文件保留。未完成的运行在租约到期后显示可重试。本版不承诺跨进程崩溃续跑。使用旧的内存会话 API 时数据只在当前 API 进程内有效。

## 会话附件和预览

聊天输入框支持点「添加附件」、拖入文件、粘贴剪贴板里的图片。发送前可逐个移除，也可只发送附件。每个会话合计最多保存 4 MiB、32 个文件，上传文件与 Agent 生成的文件共用该额度。附件进入当前用户的会话工作区；收到本轮附件后会保存输入文件，模型失败时也能在同一会话继续使用。同名且内容不同的上传会提示重命名。

图片文件默认展示缩略图，点击可查看大图、切换原始尺寸并下载。支持 PNG、JPEG、GIF、WebP、BMP、AVIF 和 SVG，以浏览器实际解码能力为准。TXT、Markdown、CSV 等常见文本可以查看前 64 KiB；其他文件可下载。沙盒中的 Pillow、pypdf、openpyxl、python-docx 和 python-pptx 可读取相应文件。当前模型通过 Python 工具处理附件，扫描版 PDF 的文字识别需要额外的 OCR 能力。

## 执行边界

为每个会话保存私有工作区快照。每次 run_python 调用由独立 broker 创建一次性 Linux 容器，把当前会话文件恢复到 /workspace，执行后验证普通文件再返回快照。同一轮多次工具调用顺序更新快照；最后以会话为单位提交。Python 变量和后台进程不跨调用保留。代码可以把脚本、文档等保存到工作区顶层供后续运行使用。

容器固定镜像和入口，以 UID 65534 运行，断网、只读根文件系统、取消 Linux capabilities、禁止获取新权限。每次限 1 CPU、256 MiB 内存、32 个进程，工作目录和临时目录分别限 16 MiB 和 8 MiB。单次 Python 超时 20 秒，外层另有执行时限；broker 单独运行默认最多并发 4 个，单机 Compose 默认最多并发 2 个。Python 容器没有宿主卷、Docker socket、数据库凭据或模型密钥。文档生成在容器内使用 ReportLab、python-pptx、Pillow 和文泉驿字体。

工作区最多保存 32 个顶层文件、合计 4 MiB。文件名限制为文字、数字、空格、点、短横线及下划线，首字符不能是点。下载通过用户和会话归属检查；图片可在网页预览。当前文件列表表示最新版本，需要保留多版时使用不同文件名。产品文档、演示稿等较大的产出可沿用这一接口，将文件正文迁移到私有对象存储。

## 单台云服务器用 Docker Compose 部署

AWS EC2、腾讯云 CVM、阿里云 ECS 可以使用同一份配置。以下步骤面向安装了 Docker Engine 和 Compose v2 的 Linux 服务器。

1. 在仓库根目录运行 `node init-compose.js`，向根 `.env` 补齐 `JWT_SECRET` 和 `ADMIN_PASSWORD`。环境变量优先，后者仅用于创建缺失的管理员。另行设置模型的 `AGENT_BASE_URL`、`AGENT_API_KEY`、`AGENT_MODEL`。
2. 在同一个 `.env` 中设置 `COMPOSE_PROFILES=sandbox`，给 `SANDBOX_TOKEN` 填入独立随机值。Linux 可用 `openssl rand -hex 32` 生成。保留 `SANDBOX_URL` 为空，Compose 会使用内网服务名连接 broker。
3. 在仓库根目录运行 `docker compose up -d --build`。用 `docker compose ps -a` 查看状态：app、mongo、embedding 和 sandbox-broker 应在运行，sandbox-image 应在验证依赖后以状态 0 退出。
4. 登录后台，在 Agent 对话中要求“用 Python 制作一页 PDF 并保存为 report.pdf”。打开会话文件下载 PDF，再发一条消息让 Agent 修改。启动后的沙盒执行不需要联网。

业务入口使用 `APP_PORT`。broker、数据库和向量服务均未发布宿主端口。broker 与 app 共用一个内部控制网络；只有 broker 挂载 Docker socket。每次执行临时创建一个单独容器，退出后自动清理。会话文件存入 MongoDB 的 mongodata 卷。发布更新可以重复运行同一条 Compose 命令；保存同一个 Compose 项目名和数据卷即可沿用会话。

单机默认同时运行两个 Python 容器，各限 1 CPU 和 256 MiB 内存；较小的机器可把 `SANDBOX_MAX_CONCURRENT` 设为 1。达到上限时新执行立即返回忙。使用 rootless Docker 时，将 `SANDBOX_DOCKER_SOCKET` 设为该实例的 Unix socket 路径，并验证沙盒能正常应用 CPU、内存和进程数限制。

## 本地单独运行 broker

1. 在可运行 Linux 容器的执行主机上运行 `docker build -t jb-session-python:local sandbox`。
2. 给 broker 和 Koa 配置同一个独立随机 `SANDBOX_TOKEN`（至少 32 字符）。broker 由可信宿主执行 `node sandbox/broker.cjs`，默认监听 `127.0.0.1:18087`。
3. 本机 Koa 使用 `SANDBOX_URL=http://127.0.0.1:18087`。Docker Desktop 内的应用可用 `http://host.docker.internal:18087`。标准 Compose 将这两个变量传给 app；配置生效后重启 app。未配置时 Agent 只注册已有项目工具。
4. 在聊天页要求 Agent 用 Python 生成一个 PDF，下载并在下一轮修改。如果需要运行仓库的完整验收，设置 `TEST_AGENT_SANDBOX=1` 并运行 jb-admin 的 `e2e:templates`。测试会启动独立 broker，另需测试 MongoDB、向量服务及上述执行镜像。

## 单机隔离边界

broker 有权创建容器，对宿主 Docker daemon 具有管理权限。其接口只接受固定镜像下的 Python 执行请求，token 保存在 app 和 broker 中。模型生成的代码在断网的临时容器运行，无法访问这个接口或 socket。单机 Docker 容器共享宿主内核，这套配置适合团队内部的可信使用场景。

若后续开放给外部租户，也可以在同一 Linux 主机安装并验证 gVisor，再设置 `SANDBOX_RUNTIME=runsc`。运行时不可用会报错。要把执行权限从业务服务器移走时，可用 `SANDBOX_URL` 指向独立执行节点，通过私网和加密连接访问；会话与文件接口保持一致。

设计依据见 [Docker daemon 安全边界](https://docs.docker.com/engine/security/)、[Docker 资源限制](https://docs.docker.com/engine/containers/resource_constraints/) 和 [gVisor 安全模型](https://gvisor.dev/docs/architecture_guide/security/)。
