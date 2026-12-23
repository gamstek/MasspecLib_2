# 浏览器管理端

## 本地运行

Node.js 24，使用仓库根目录依赖。先在 PowerShell 执行 `npm run admin:build`。管理端只支持企业 SSO，在有可信网关的开发环境中配置以下变量：

```powershell
$env:MSL_SSO_GROUP = 'dt-dept-1057337582'
npm run admin:start
```

示例为集群内配置。必须从对应站点登录，直接打开本机端口不会取得会话。开发机无网关时可运行 `npm run admin:browser` 使用隔离的模拟认证服务和临时数据库。用 `PORT` 更改端口。

- `MSL_STATE` 默认 `.runtime/web-admin`，保存授权、签名密钥、交付快照和管理库。只允许单进程写入。勿将其提交或与另一个运行实例共用。
- `MSL_SOURCE` 默认 `.runtime/web-libraries`。启动时登记目录内的 `.sqlite` 为只读库；首次登记大型 LDS 时会建立索引。空目录可直接从工作台下载 Excel 模板并导入新库。
- Excel 要求工作表「谱图信息」「峰列表」，按谱图编号关联。每行谱图须提供化合物名称；本批次名称和 CAS 相同的谱图合入同一记录。向已有管理库批量导入时以批次摘要去重，不做跨批次化合物合并。
- 变更核对页只在当前标签页内保留。确认后服务器记录发布编号和结果。重复提交同一编号不会再次执行。冲突时刷新后重新编辑。备份恢复会覆盖管理工作区。

## SQLite 数据访问

浏览器通过 Web API 访问服务器登记的 SQLite 谱库。服务端使用 Node.js 24 内置的 `node:sqlite` 和原有文件库适配器。会话、授权及操作记录由服务器状态目录保存。

`apps/admin-web/src/main.ts` 负责装配，`router.ts` 按需加载页面，`layouts/` 管理导航，`features/` 按业务组织，`api/` 处理鉴权和请求。`apps/server` 提供 API 和构建后的 `apps/admin-web/dist`。开发时先运行服务，再在另一个终端执行 `npm run dev`。

## 客户安装包

在 Windows 上运行 `npm run client:package`，生成 `apps/client-desktop/dist/win-unpacked`。把该目录作为可信模板，在服务端用 `MSL_CLIENT_DIR` 指定绝对路径（包含 `MasspecLib2.exe`、`resources`）。发布离线交付后，在「任务与审计」生成并下载 MSI。运行时使用该服务的签名密钥和客户授权数据。

- Windows：`MSL_WIX_DIR` 指向含 `candle.exe` 和 `light.exe` 的 WiX 3 工具目录，默认 `.runtime/wix-3.14.1/tools`，可用 `apps/server/install-wix.ps1` 准备。
- Linux：使用 `wixl`，可执行文件位于 PATH 或 `MSL_WIX_DIR` 中。容器需只读挂载客户模板。Linux 编译器使用 ASCII 产品名和客户编号前缀，中文客户名称保留在交付配置里。Linux 与 Windows 编译器的同版本升级和快捷方式清理行为可能不同。
- Linux 集成验收：安装 `wixl` 和 `msitools`，在仓库根目录执行 `MSL_TEST_MSI=1 MSL_TEST_CLIENT_DIR=/absolute/path/to/win-unpacked node --test apps/server/server.test.cjs`。测试用临时账号发布单条测试数据，解包后验证客户身份与离线数据。

## 集群环境 gamstek-prod

应用清单位于 `clusters/gamstek-prod/masspec.yaml`，使用 `deploy/Dockerfile` 构建 `docker.io/library/masspec:<版本>`，初始化容器与业务容器使用同一镜像。目标上下文 `gamstek-prod`，命名空间 `dufs`，Service `masspec`，Deployment `masspec-admin`。内网入口 https://masspec.gamstek.info/ 。

### 发布与清理

两个容器均设置 `imagePullPolicy: Never`。在 A100 上使用新版本标签构建镜像，将清单中的两处 `image` 一起更新。发布采用 `Recreate`，切换时会短暂中断服务并清空本站内存会话。发布前确认没有正在执行的交付任务。

1. 在仓库根目录运行 `kubectl --context gamstek-prod diff -k clusters/gamstek-prod` 和 `kubectl --context gamstek-prod apply --dry-run=server -k clusters/gamstek-prod`。仅升级镜像时，确认差异只涉及 Deployment 的镜像和版本元数据。
2. 将 `IMAGE` 设为清单中的完整镜像名，在 A100 执行 `docker save "$IMAGE" | ctr -n k8s.io images import -`，再用 `ctr -n k8s.io images ls -q` 核对完整名称和标签。
3. 执行 `kubectl --context gamstek-prod apply -k clusters/gamstek-prod`，再用 `kubectl --context gamstek-prod -n dufs rollout status deployment/masspec-admin` 确认更新。
4. 从允许的内网访问 `/health` 应返回 `200`，无会话访问 `/` 应返回 `303`。这两项只验证服务和登录跳转，登录后的权限需另行验收。

清理时保留运行中及回滚所需的镜像，尤其是旧 ReplicaSet 引用的 `masspec-admin` 标签。删除临时构建目录和重复标签前，先核对 Docker 与 containerd 中的镜像。不要清理业务 PVC。

### 企业登录与授权

- `masspec` 使用独立的 Casdoor Application，回调为 `https://masspec.gamstek.info/oauth2/callback`。先检查 `dufs-lan`，再验证钉钉身份。仅允许科学智能BU（`dt-dept-1057337582`）使用管理工作台。授权部门由后端 `MSL_SSO_GROUP` 校验。旧同域名 Service 不能并存。
- Service 使用 `auth: oidc`，NetworkPolicy 仅放行 Traefik。后端用 `openid-client` 完成授权码 + PKCE S256，校验 ID Token，按 Casdoor UserInfo 当前群组和账号状态复核权限，交付落库前再次复核。令牌仅在服务端，按需轮换 1 小时的访问令牌，本站 Cookie `__Host-masspec-session` 固定最长 8 小时，以 `sub` 区分操作人。前端不轮询会话，业务请求发现认证失效后返回登录页。
- 管理端无本地登录、改密、客户密码明文查看入口。客户账号创建、密码重置及离线包认证仍由交付系统管理。

## 验收

- `npm run admin:test`：临时数据库，验证登录注销、只读限制、模板、重启、幂等、修订冲突和交付快照发布。
- `npm run admin:build` 后执行 `npx playwright install chromium`、`npm run admin:browser`。浏览器只连接随机回环端口和临时数据库。
- `npm run typecheck` 校验 Web 和客户应用；`npm run legacy:typecheck` 单独检查兼容工程。
- `npm test` 运行根目录及工作区回归测试。设置 `MSL_TEST_ENVELOPE` 指向真实交付 JSON 时，额外核对两套完整数据集的显示列。未提供时使用跨分页样本测试列选择规则。

## 当前迁移边界

共享源按只读访问，编辑、分类、备份和恢复面向 LDS 管理库。跨库检索按库显示命中数。自建分组按管理员账号保存，可跨库添加并整组交付，不自动迁移桌面端的本机分组。独立模式不包含客户在线查询端点或分析引擎。上游来源自动下载依赖原服务的 Python 环境和网络配置。
