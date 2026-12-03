# DailyHealth · 校园健康打卡管理系统

> WEB 前端框架技术｜实验 15 · 中小型前端综合项目开发与部署｜G4 健康打卡管理系统

[![Vue](https://img.shields.io/badge/Vue-3.5.13-42b883)](https://vuejs.org/) [![Vite](https://img.shields.io/badge/Vite-6.0.7-646cff)](https://vite.dev/) [![Flask](https://img.shields.io/badge/Flask-3.1.3-333333)](https://flask.palletsprojects.com/) [![SQLite](https://img.shields.io/badge/Database-SQLite-003b57)](https://sqlite.org/)

**[在线体验](https://coco-yun.github.io/dailyhealth/) · [源代码](https://github.com/coco-yun/dailyhealth) · [API 健康检查](https://0xcoco.pythonanywhere.com/api/health)**

## 在线使用与双端切换

**用户直接访问：[https://coco-yun.github.io/dailyhealth/](https://coco-yun.github.io/dailyhealth/)**
<img width="180" height="184" alt="YIMV6R NE$}%8_YYH(`JU$R" src="https://github.com/user-attachments/assets/37119d95-214c-4c33-b303-e4dc2b91ac54" />


无需下载源码、安装软件或启动本地服务器。电脑和手机均使用同一个公网网址，登录后通过云端 Flask API 访问同一 SQLite 数据库。

| 使用方式        | 操作说明                                                                          |
| --------------- | --------------------------------------------------------------------------------- |
| 电脑网页端      | 在电脑浏览器打开上述网址，登录后进入网页布局。                                    |
| 手机移动端      | 在手机浏览器打开同一网址，登录后默认根据视口宽度适配移动布局（720px 及以下）。    |
| 网页端 → 移动端 | 登录后点击顶部导航栏右侧、搜索框左边的 `▣` 图标（鼠标悬停提示“切换移动端预览”）。 |
| 移动端 → 网页端 | 点击移动端顶部工具区的 **网页端** 按钮，即可恢复网页布局。                        |

两种布局属于同一个应用，不需要另开网址或重新登录；手动切换仅改变当前布局，不会切换账号或数据源。重新加载页面时默认重新根据视口宽度选择布局。

**首次使用：** 可在登录页注册演示学生账号，或向组长获取云端测试账号；管理员账号由组长单独提供。请仅填写虚构测试资料，不要提交真实健康或身份信息。

**推荐体验流程：** 电脑登录 → 提交今日健康打卡 → 点击 `▣` 切换移动端 → 查看历史记录 → 点击“网页端”返回 → 使用手机打开同一网址并登录相同账号，核验记录是否一致。

> 公网首页是用户使用入口；后端健康检查链接仅用于运维，`course.html` 主要用于本地课程技术验收，不作为公网用户登录入口。

## 项目介绍

DailyHealth 面向班级日常健康管理，将学生每日健康上报、历史记录、辅导员汇总与异常关注整合为一个可在电脑和手机浏览器使用的系统。项目不仅实现了课程要求的 Vue 组件化、动态与嵌套路由、双端组件库、Axios 和 Pinia，还在保留原有产品界面及 json-server 教学接口的基础上，引入 Flask REST API、JWT 身份认证与 SQLite 持久化，将原先依赖浏览器本地存储的前端应用推进为具备独立数据服务的前后端分离系统。通过统一请求封装、数据适配层、前后端双重权限检查和数据库用户—日期唯一约束，解决跨模块数据一致性与重复打卡问题；借助 Vite 多入口构建、路由懒加载、公共依赖分包和 GitHub Actions 自动发布，实现课程技术验证与公网产品演示的并行交付。这些改造体现了从需求分析、存量系统迁移、接口契约、数据建模、安全控制到持续部署的完整工程实践，而非仅完成静态页面展示。

## 功能与角色

| 学生 / 成员                            | 辅导员 / 管理员                |
| -------------------------------------- | ------------------------------ |
| 登录、注册、个人资料、密码管理         | 学生档案、权限管理             |
| 每日体温、健康状况、备注及扩展健康指标 | 全员汇总、未打卡标红、异常关注 |
| 历史打卡、连续打卡、公告提醒           | 公告置顶、请假审批、数据导出   |
| 饮食、运动、请假、课程、知识收藏、萌宠 | 班级统计、记录详情             |

核心 F1–F5 为验收必做；E6/E7 为期望项；CSV 导出为 O8 选做项。扩展模块及跨设备数据同步须以实际操作验证为准，健康助手不作为医疗诊断服务。

## 系统架构

```mermaid
flowchart TD
  A[PC / 手机浏览器] --> B[Vue 3 产品入口 index.html]
  A --> C[课程验证入口 course.html]
  B --> D[路由 / 组件 / Pinia / 数据适配]
  C --> E[Options API / Element Plus / Vant / Pinia]
  D --> F[Axios 统一请求]
  E --> F
  F -->|本地 mock| G[json-server :3001]
  G --> H[mock/db.json]
  F -->|公网 flask 产品入口| I[Flask REST API / JWT]
  I --> J[SQLAlchemy / SQLite]
  K[GitHub Actions] --> L[GitHub Pages]
  L --> B
```

**双入口说明：** `index.html` 与 `legacy.html` 保留产品界面，由 `src/legacy/app.js` 驱动；`course.html` 由 `src/main.js` 驱动，展示课程标准 SFC 与 Mock 接口。课程入口目前仍使用 Mock 查询式登录，不能直接当作 Flask 生产登录入口。公网演示使用首页；课程硬指标在本地 Mock 模式单独验收。

## 技术栈

| 层级       | 技术                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| 前端       | Vue 3.5.13、Vue Router 4.5.0、Vite 6.0.7                                                             |
| UI         | Element Plus 2.9.3、Vant 4.9.17                                                                      |
| 状态       | Pinia 2.3.1、pinia-plugin-persistedstate 4.2.0                                                       |
| 请求与日期 | Axios 1.7.9、dayjs 1.11.13                                                                           |
| 教学数据   | json-server 0.17.4（3001）                                                                           |
| 云端       | Python 3.12、Flask 3.1.3、Flask-SQLAlchemy 3.1.1、Flask-JWT-Extended 4.7.4、Flask-Cors 6.0.5、SQLite |
| 工程       | Git、GitHub Actions、GitHub Pages、PythonAnywhere                                                    |

前端版本取自项目阶段包 package.json；云端版本取自安装日志。以最终仓库锁文件及实际环境为准。

## 快速启动（Windows CMD）

```cmd
git clone https://github.com/coco-yun/dailyhealth.git
cd dailyhealth
npm.cmd ci
```

**模式 A｜课程本地联调（两个 CMD）**

窗口 1：

```cmd
npm.cmd run mock
```

窗口 2：

```cmd
set "VITE_DATA_MODE=mock"
set "VITE_API_BASE=/dailyhealth/api"
npm.cmd run dev
```

访问 http://localhost:5173/dailyhealth/course.html；产品界面可打开 http://localhost:5173/dailyhealth/。使用 `mock/db.json` 中的虚构测试账号；不可将真实数据放入 Mock 文件。不要在未备份时运行 seed（会覆盖模拟数据）。如接口端口异常，先核对 Vite proxy 的 mock 目标为 127.0.0.1:3001。

**模式 B｜真实后端本地联调**

窗口 1：

```cmd
cd backend
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python manage.py init-db
python manage.py create-user --username student01 --name "Test Student" --role user
python run.py
```

创建管理员可改用 `--username admin01 --name "Administrator" --role admin`，按提示自行设密码。已有数据库不必重新初始化或重复创建账号。

窗口 2（仓库根目录）：

```cmd
set "VITE_DATA_MODE=flask"
set "VITE_API_BASE=http://127.0.0.1:5000/api"
npm.cmd run dev
```

打开产品首页 http://localhost:5173/dailyhealth/；使用刚创建的本地账号。亦可使用已配置正确的 Vite Flask 代理。不要将本地地址写入公网构建。

**模式 C｜公网体验**

访问 https://coco-yun.github.io/dailyhealth/，使用云端独立演示账号（由组长私下提供）。不需要在访问者电脑启动 Flask 或 json-server。云端健康检查返回 `{"service":"dailyhealth-api","status":"ok"}` 只证明服务可访问，不能代替登录及业务写入验收。

## 测试、构建与部署

```cmd
npm.cmd test
set "VITE_DATA_MODE=flask"
set "VITE_API_BASE=https://0xcoco.pythonanywhere.com/api"
npm.cmd run build
```

本地 Mock preview 验证：先保持 json-server 开启，再在新 CMD 中设置 `VITE_DATA_MODE=mock`、`VITE_API_BASE=/dailyhealth/api`，重新 build 后执行 `npm.cmd run preview`，访问 http://localhost:4173/dailyhealth/course.html。公网 Flask 构建的 preview 来源为 localhost，可能被云端 CORS 拒绝；不要为此放宽生产跨域策略。

后端测试：在 backend 目录激活虚拟环境，执行 `python -m pytest -q`。

GitHub Pages 的 Source 选择 GitHub Actions；`.github/workflows/pages.yml` 在 main 推送后安装依赖、测试、构建、上传 dist 并部署。生产环境变量使用 `flask` 与云端 HTTPS API；Vite base 为 `/dailyhealth/`。PythonAnywhere 通过 WSGI 加载 `create_app()`，生产 `.env` 独立生成，CORS 允许前端 origin `https://coco-yun.github.io`。免费 Web 应用需定期手动续期（当前截图到期日为 2027-01-02，以控制台为准）。

## 目录结构

```text
DailyHealth/
├── .github/workflows/pages.yml
├── backend/
│   ├── app/                 # Flask 工厂、模型、验证、权限、路由
│   │   └── routes/          # auth / core / legacy
│   ├── tests/               # 后端自动化测试
│   ├── manage.py            # 初始化数据库和创建账号
│   ├── backup_db.py         # 数据库备份
│   └── prepare_cloud_env.py # 生产配置生成
├── mock/                    # json-server 数据与脚本
├── src/
│   ├── api/                 # Axios / 课程接口
│   ├── components/          # 课程通用组件
│   ├── legacy/              # 产品入口、适配层、路由、状态与组件
│   ├── router/              # 课程路由
│   ├── stores/              # 课程 Pinia 仓库
│   ├── utils/               # 日期工具
│   └── views/               # 课程页面
├── tests/                   # 前端测试
├── index.html / legacy.html / course.html
├── vite.config.js
└── README.md
```

## 实验结果与工程亮点

| 项目             | 已记录结果                                 |
| ---------------- | ------------------------------------------ |
| 云端后端 pytest  | 19/19，通过，25.74 s                       |
| 前端 Node test   | 24/24，通过（修正旧 demo 断言之后）        |
| Vite 生产构建    | 1786 模块，6.38 s，三个 HTML 入口          |
| Git 版本基线     | `1b8cb4e`，DailyHealth v2 cloud deployment |
| 公网健康检查     | 返回 status=ok                             |
| 公网双端真实读写 | 需保留最终验收证据，不以健康检查代替       |

以上为 2026-12-02 的开发日志记录，不是实时监控结果。生产构建日志中 app JS 为 200.79 kB（gzip 69.91 kB），vue vendor 为 173.88 kB（gzip 64.63 kB）；不能仅凭单次构建声称首屏提升百分比。

## 数据与安全

核心数据库为 users、punches、notices，扩展业务由 legacy_records 保存，登录保护使用 login_attempts；生产限流另有独立数据库。密码以哈希保存，JWT 按账号验证，打卡唯一键为 `(user_id, date)`。数据库、备份、`.env`、虚拟环境和真实身份健康数据不得上传公开仓库。课程 Mock 不具备正式认证安全性；当前系统定位课程演示，不用于真实校园敏感健康信息采集。密码重置人工核验、临时密码强制修改、并发与生产监控仍需进一步完善。

## 团队协作

项目从已有前端原型演进为集成版本。最终六人分工采用两名后端（组长兼架构部署、接口与数据）及四名前端（登录与路由、PC 管理、移动 UI、状态与扩展业务）。各成员在独立 feature 分支完成真实复测、缺陷修复或自动化测试、截图与代码讲解，PR 审核后合并。实际贡献以 Git 记录、测试证据和现场答辩为准，不追溯虚构既有实现的作者。
