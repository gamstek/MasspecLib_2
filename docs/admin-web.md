# 浏览器管理端

## 本地运行

Node.js 24，使用仓库根目录依赖。先在 PowerShell 执行 `npm run admin:build`，然后启动：

```powershell
$env:INITIAL_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host '设置首次管理员密码（10–128 位）' -AsSecureString)).Password
try { npm run admin:start } finally { Remove-Item Env:INITIAL_PASSWORD }
```

访问 http://127.0.0.1:8080 ，账号 `admin`。首次初始化后直接 `npm run admin:start`。`INITIAL_PASSWORD` 不会重置已有账号。用 `PORT` 更改端口。使用浏览器安全上下文（localhost 或 HTTPS）以支持摘要、随机编号和剪贴板。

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

应用清单位于 `clusters/gamstek-prod/`，镜像构建使用 `deploy/Dockerfile`。目标上下文 `gamstek-prod`，命名空间 `dufs`，服务 `masspec-admin`。内网入口 https://masspec.gamstek.info/ 。

在已配置目标上下文的管理机上执行 `kubectl --context gamstek-prod diff -k clusters/gamstek-prod`。核对差异、确认目标节点已导入清单中的镜像后执行 `kubectl --context gamstek-prod apply -k clusters/gamstek-prod`。用 `kubectl --context gamstek-prod -n dufs rollout status deployment/masspec-admin` 确认更新。

### 企业登录与授权

- 生产入口保留 `dufs-lan`，Service 只转发到 Pod 内 OAuth2 Proxy 的 4180 端口。后端启用 `MSL_SSO_GROUP` 时必须监听 `127.0.0.1:8080`，不得直接暴露该端口或信任外部请求头。
- Casdoor `gamstek` 组织的独立应用 `masspec-admin` 只绑定钉钉，关闭自主注册，允许企业登录建档。回调 `https://masspec.gamstek.info/oauth2/callback`，JWT 的群组格式为 `Name`。在 Casdoor 用户的群组中添加或移除 `masspec-admin` 控制管理端权限；首次建档不自动授权。先确认至少一名授权员工再切换入口。权限变更后重新登录，旧代理会话最长 30 分钟失效。
- `dufs/masspec-sso` Secret 含 `client-secret` 和独立的 `cookie-secret`。代理将 `sub` 作为用户标识传递，服务端按员工区分审计与分组。不签发本地登录令牌。注销清除本站代理 Cookie；删除数据等二次确认仍需要原管理密码。

## 验收

- `npm run admin:test`：临时数据库，验证登录注销、只读限制、模板、重启、幂等、修订冲突和交付快照发布。
- `npm run admin:build` 后执行 `npx playwright install chromium`、`npm run admin:browser`。浏览器只连接随机回环端口和临时数据库。
- `npm run typecheck` 校验 Web 和客户应用；`npm run legacy:typecheck` 单独检查兼容工程。
- `npm test` 运行根目录及工作区回归测试。设置 `MSL_TEST_ENVELOPE` 指向真实交付 JSON 时，额外核对两套完整数据集的显示列。未提供时使用跨分页样本测试列选择规则。

## 当前迁移边界

共享源按只读访问，编辑、分类、备份和恢复面向 LDS 管理库。跨库检索按库显示命中数。自建分组按管理员账号保存，可跨库添加并整组交付，不自动迁移桌面端的本机分组。独立模式不包含客户在线查询端点或分析引擎。上游来源自动下载依赖原服务的 Python 环境和网络配置。
