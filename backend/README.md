# DailyHealth API — Stage 07-A

本目录是独立后端，不修改现有 Vue 前端。它为后续 07-B 前端接入、07-C PythonAnywhere 部署准备真实 API。

## 本阶段做什么

- Flask + SQLAlchemy + SQLite（本地及免费课程演示）。
- `POST /api/auth/login`：服务端校验密码哈希，签发 8 小时 Bearer JWT。
- 用户、打卡、公告 API；学生只能访问自己的资料和打卡，管理员权限由服务端数据库角色校验。
- 数据库唯一约束阻止同一用户同一天重复打卡，并处理并发冲突。
- 保留原版扩展集合：`meals`、`workouts`、`leaves`、`bookmarks`、`contacts`、`resetRequests`、`pets`、`courses`，并按用户隔离。
- CORS 默认仅允许本地开发地址和现有 GitHub Pages 来源；部署时按实际来源收紧。
- 登录失败达到 5 次后，对同一账号/IP 暂停 15 分钟。

**此阶段不接管现有前端登录**。当前前端仍使用 Mock 的 `GET /users?username=...&password=...`。真实 API 使用安全的 `POST /auth/login`；必须完成 07-B 前端令牌接入后才能切换，不能把旧 GET 登录暴露到公网。

## 1. 本机安装与启动（Windows CMD）

进入本目录：

```cmd
cd /d D:\learn\B\health-app\backend
python -m venv .venv
.venv\Scripts\activate
python -m pip install -r requirements.txt
copy .env.example .env
```

编辑 `.env`，至少把 `JWT_SECRET_KEY` 改为随机的长密钥。开发环境默认使用 `instance/dailyhealth.db`，无需配置 MySQL。

创建本地数据表：

```cmd
python manage.py init-db
```

创建管理员（密码会在终端中隐藏输入，不写进代码）：

```cmd
python manage.py create-user --username admin01 --name "系统管理员" --role admin
```

创建学生测试账号：

```cmd
python manage.py create-user --username student01 --name "测试学生" --class-name "计算机测试班" --role user
```

启动：

```cmd
python run.py
```

健康检查：`http://127.0.0.1:5000/api/health`。接口测试另开 CMD：

```cmd
python -m pip install pytest
pytest -q
```

## 2. API 契约

所有除 `/api/health`、`POST /api/auth/login` 以外的 API 均要求请求头：

```http
Authorization: Bearer <accessToken>
```

| 方法 | 路径 | 权限 / 用途 |
|---|---|---|
| GET | `/api/health` | 公共健康检查 |
| POST | `/api/auth/login` | 账号密码登录，返回 `accessToken` 和 `user` |
| GET | `/api/auth/me` | 当前登录用户 |
| GET | `/api/users` | 管理员：用户列表 |
| POST | `/api/users` | 管理员：创建学生账号，密码自动哈希 |
| GET/PUT | `/api/users/:id` | 本人或管理员：读取/修改允许字段 |
| DELETE | `/api/users/:id` | 管理员：删除学生，禁止删除管理员或自己 |
| GET/POST | `/api/punches` | 本人查询/提交；管理员查询全员/代录（唯一约束防重复） |
| GET/PUT | `/api/punches/:id` | 本人或管理员：读取/修改 |
| DELETE | `/api/punches/:id` | 管理员：删除 |
| GET | `/api/notices` | 所有登录用户：查看公告 |
| POST/PUT/DELETE | `/api/notices[/ :id]` | 管理员：公告增删改 |
| GET/POST | `/api/{meals,workouts,leaves,bookmarks,pets,resetRequests}` | 原版扩展数据，按用户隔离 |
| GET/POST/PUT/DELETE | `/api/{contacts,courses}` | 扩展集合；写入受管理员角色限制 |

成功响应沿用前端原有字段：`userId`、`className`、`date`、`temp`、`status`、`note`、`createdAt`。错误统一返回 `{ "message": "..." }`。

## 3. PythonAnywhere 免费课程演示部署（前端接入后执行）

免费账户中使用 SQLite 文件，不需要 MySQL。仅适用于低并发、虚构数据的课程演示；不用于真实学生资料。不要启用 WAL（网络文件系统限制）。定期备份数据库；免费额度与续期以账户页面为准。

1. 上传 ZIP 到 PythonAnywhere home，在 Bash 执行 `mkdir -p ~/dailyhealth-api && unzip dailyhealth-stage07A-free-sqlite.zip -d ~/dailyhealth-api`（以实际文件名为准）。
2. 在 Web 页确认可用 Python 版本，以同一版本创建 virtualenv，安装 requirements.txt。
3. 在 backend 目录创建 .env（随机 JWT 密钥），执行 `python manage.py init-db` 和 `create-user` 创建虚构测试账号。
4. Web 页选择 Manual configuration，设置 virtualenv 路径，将 wsgi.py.example 内容复制到平台 WSGI 文件，确保项目路径正确。
5. Reload 后访问 HTTPS 域名的 /api/health。云端前端接入前，不进行公开业务验收。

数据库文件保存在 backend/instance/dailyhealth.db，不要提交 GitHub。

## 4. 安全边界

- 目前只用于虚构课程测试数据，不可录入真实学生健康资料、真实学号、真实联系方式。
- 前端路由守卫不是安全边界；所有角色和记录归属均由 API 服务端再次验证。
- JWT 不是加密；不要把密码、体温、备注等敏感信息放入 token。
- 本版不包含医疗数据合规认证、审计留存策略或正式隐私政策；若要用于真实学校健康管理，需先做学校授权、数据保护评估、备份/恢复和合规审查。

## 5. 下一步

07-A：本机后端独立运行与 API 测试。
07-B：在不改动 UI 的前提下，修改 `src/api/request.js` 与 `src/api/punchApi.js`，实现 Bearer token、登录 POST、token 过期处理，并保留 mock/demo 两种模式。
07-C：部署 PythonAnywhere 免费 SQLite API，验证公网 HTTPS、CORS、学生/管理员权限与跨设备数据一致性。
