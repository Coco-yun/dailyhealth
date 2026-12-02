# DailyHealth — 原版界面恢复版

默认首页恢复为原始 Vite 项目的 app.js 和 styles.css，原始源码逐字节保留。原版不加载课程版的 Element Plus/Vant 全局样式，避免覆盖视觉。

- 原版首页：http://localhost:5173/dailyhealth/
- 课程技术验证入口：http://localhost:5173/dailyhealth/course.html
- 原版备用入口：http://localhost:5173/dailyhealth/legacy.html

启动：双击 start-local.cmd，或分别运行 npm run mock 与 npm run dev。已有依赖可复用。

本次仅恢复默认入口，不代表原版已接入 json-server、Pinia 或 Router。两个入口的数据独立；原版仍使用浏览器本地存储。不要录入真实个人及健康信息。云端 API 尚未接入，公开部署仅适用于虚构数据演示。

## 上一阶段课程版说明（保留供后续融合参考）

# DailyHealth 校园健康打卡 · G4 课程重构版

目标：先满足实验15的 T1–T7，再迁移原版扩展功能和真实云端后端。基于用户提供的校园健康打卡 Vite 项目，保留完整原始 app.js、CSS 和旧 App.vue 在 src/legacy；旧页面由 legacy.html 独立运行。course.html 是课程核心业务重构，不是原版界面的无损替换。两个入口的数据不共享。

## 1. 本地启动（Windows CMD，Node 22 推荐）

在项目目录运行 `npm install`（首次生成 package-lock.json，随后应提交锁文件）。双击 `start-local.cmd` 或打开两个 CMD：

```cmd
npm run mock
```

另一个窗口：

```cmd
npm run dev
```

浏览器打开 http://localhost:5173/dailyhealth/course.html ，接口 http://127.0.0.1:3001/users 。如需重置虚构数据，先停止 mock，再执行 `npm run seed`（会覆盖 mock/db.json），重新启动 mock。初始历史记录只生成昨日与前日，便于测试今日打卡。

学生账号 20230001 / 123456；管理员 counselor / admin123。均为虚构课程测试账号。

## 2. 构建、预览与部署

保持 mock 服务运行，执行：

```cmd
npm test
npm run build
npm run preview
```

打开 http://localhost:4173/dailyhealth/course.html 验证课程构建产物；默认构建为本地 mock 模式，preview 代理到 3001。若端口冲突，以终端显示为准。

公开静态平台没有 json-server，所以 GitHub Actions 明确使用 VITE_DATA_MODE=demo 生成演示产物。演示模式通过 Axios adapter 在浏览器使用虚构数据；不连接公网数据库、不跨设备共享。不能把它称为真实云端后端。若教师要求线上也使用真实接口，请先部署独立 API，且需要教师确认双模式方案。当前的 API 查询登录只适用于模拟环境。

固定网址：https://coco-yun.github.io/dailyhealth/ 。仓库 https://github.com/coco-yun/dailyhealth 。先备份现有仓库，在独立 feature 分支提交，完成测试后合并 dev，再由组长合并 main。Settings → Pages → Source 选择 GitHub Actions。工作流自动构建演示版。首次提交前，检查原仓库是否已有其他 Pages workflow，避免重复部署。建议先在分支审阅，不要 force push。

## 3. 公共接口契约

| 方法 | 地址（json-server） | 用途 |
|---|---|---|
| GET | /users?username=…&password=… | 仅课程模拟登录，不可用于真实认证 |
| GET | /users | 管理汇总 |
| GET | /users/:id | 编辑资料前读取 |
| PUT | /users/:id | 更新个人资料（保留其他字段） |
| GET | /punches?userId=… | 个人记录 |
| GET | /punches | 管理员汇总 |
| GET | /punches/:id | 动态详情 |
| POST | /punches | 每日打卡 |
| GET/POST | /notices | 公告查询/发布 |
| PUT/DELETE | /notices/:id | 公告编辑/删除 |

punches: id/userId/date/temp/status/note/createdAt；日期 YYYY-MM-DD，温度 35–42℃。连续打卡从今天往前计算，今天未打卡则为0（按原分工要求）。接口直接返回资源或数组。页面调用 src/api/punchApi.js，统一 axios 响应解包。请求错误由调用方 catch 提示。

## 4. 注意事项与未完成事项

- json-server 不提供真实权限验证；前端路由守卫、重复提交检查不等于服务端安全控制，并发仍可能产生重复记录。禁止真实学号、密码、联系方式及健康数据进入本项目。
- 公开演示使用虚构账户；原版与课程版数据隔离，未自动迁移原本浏览器的私有数据。
- 原版保留：健康分析、请假相关源码、饮食运动、课程、萌宠、健康助手、知识库等；并未全部迁移到 Vue SFC 或 API。原版原有缺陷没有全部修复。
- PythonAnywhere 尚未部署真实 API；正式部署须重新实现服务端登录、密码哈希、权限、数据校验、唯一约束、HTTPS、CORS 及存储安全，不可直接指向公开 json-server。
- 本次环境 npm registry DNS 不通，尚未安装依赖，未验证 Vite 编译、真实浏览器或公网。已执行无依赖的源码结构测试和 JS/新 SFC script 语法检查。

详见 docs/验收与分工.md。
