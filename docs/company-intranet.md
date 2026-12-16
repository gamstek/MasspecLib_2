# 公司内网部署

公司版管理员 MSI 从部署生成的 `admin-profile.json` 取得查询入口 `https://files.gamstek.info/masspeclib2` 和网关证书指纹。数据库通过公司 SMB 共享读取。现有 Dufs 下载入口继续使用域名根路径。

## 存储和服务

1. 让公司内网查询服务账号读取 `//smb.gamstek.info/share`。在 Linux 部署机上将共享以只读方式挂载到 `/mnt/masspec-share`。待关联的目录是 `/mnt/masspec-share/本地谱图库/DATA`。服务状态目录使用本地可写磁盘，保存账户、数据库登记和查询索引。
2. 按 [服务器部署说明](server-deployment.md) 准备 Node、MySQL、OpenSSL、依赖和维护凭据。设置 `MSL_PROJECT`、`MSL_DELIVERY_DIR`、`MSL_MYSQL_SOCKET`、`MSL_MYSQL_ROOT_CREDENTIALS`。将 `MSL_DELIVERY_PUBLIC_CERT` 指向公司网关实际提供的 `files.gamstek.info` 叶证书 PEM。执行 `node scripts/customer-delivery/bootstrap.cjs --company`，再用 `start.py --config <公司状态目录/config.json>` 启动。默认 HTTPS 后端为 `127.0.0.1:8445`。
3. 网关将 `/masspeclib2/` 下的请求转发到该 HTTPS 后端，去掉路径前缀，并保留查询参数、请求体及 Authorization 请求头。网关信任后端证书，客户端验证网关提供的证书指纹。访问 `https://files.gamstek.info/masspeclib2/health`，确认返回产品名 `MasspecLib2 Delivery`。
4. 使用生成的管理员配置登录，在数据库管理中登记上述目录的四个 SQLite 文件，并将各库设为只读。共享账号的只读权限由公司存储端提供。为查询读取保留稳定的 SQLite 文件版本，更新源文件后重新关联并校验查询。

## 打包验证

将生成的 `admin-profile.json` 放到管理员 Windows 构建目录，按部署说明执行 `delivery:build-editions` 和 `build-installers.ps1`。公司版将查询入口写入管理员 MSI，并关闭客户端直连数据库配置。使用未配置过软件的 Windows 安装新版，验证仅凭软件账号即可登录、查询谱图及详情。若用旧版本升级，首次启动会清除与公司入口不匹配的历史自动登录凭据。
