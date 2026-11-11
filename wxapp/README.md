# IoT 物联网平台 · 微信小程序（wxapp）

原生微信小程序客户端，参考 `mobile/`（uni-app H5/App）与 `docs/API.md`、`docs/ARCHITECTURE.md` 实现，覆盖概览、设备、产品、告警、公告、固件、OTA 与个人中心共 16 个页面。

- 技术形态：原生 WXML / WXSS / JS（CommonJS），无运行时 npm 依赖
- 后端协议：`{ code, message, data }`，`code === 0` 成功
- 鉴权：`Authorization: Bearer <token>`，token 由平台账号密码登录获取
- 视觉：沿用移动端主色 `#2b6de8`、`#f5f6fa` 页面底、20rpx 圆角卡片、纯 CSS 柱状图与动效

## 目录结构

```
wxapp/
├── app.js / app.json / app.wxss      # 入口、路由、全局设计系统
├── project.config.json               # 开发者工具项目配置（AppID 占位）
├── sitemap.json
├── config/index.js                    # 后端地址、预置服务器、storage key
├── utils/
│   ├── request.js                     # wx.request / wx.uploadFile 封装
│   ├── api.js                         # 全部接口模块
│   ├── auth.js                        # 会话、权限判断、静默刷新资料
│   ├── format.js                      # 状态字典与格式化
│   ├── motion.js                      # 数字滚动、柱状图采样
│   └── nav.js                         # tab 跳转、pendingFilter、toast/modal/copy
├── components/
│   ├── bar-chart/                     # 趋势/指标柱状图
│   ├── bottom-sheet/                  # 底部表单弹层
│   ├── empty-state/                   # 空态/加载态
│   └── status-pill/                   # 状态胶囊
├── pages/                             # 16 页，每页 js/json/wxml/wxss
├── static/tab/                        # 5 组 tabBar PNG（81x81）
└── scripts/
    ├── check.mjs                      # 静态校验（零依赖）
    └── gen-icons.mjs                  # tabBar 图标生成器
```

## 快速开始

1. 打开微信开发者工具 → 导入项目 → 目录选择本仓库的 `wxapp/`。
2. AppID：
   - 仅本地预览可用 `touristappid`（已写在 `project.config.json`）；
   - 真机调试/发布请替换为自己的小程序 AppID。
3. 开发阶段勾选「详情 → 本地设置 → 不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」。
4. 启动后端（仓库根目录 `npm start` 或 `cd server && npm start`），默认 `http://127.0.0.1:3000/api`。
5. 使用平台种子账号登录：
   - `admin / Admin@123`（全权限）
   - `ops / Ops@12345`（运维管理员，无系统/用户管理）
   - `viewer / Viewer@123`（只读访客）

> 真机预览时 `127.0.0.1` 指向手机自身，请在小程序「我的 → 服务器设置」切换为电脑局域网地址（如 `http://192.168.0.127:3000/api`）。

## 服务器地址与上线要求

- 默认地址在 `config/index.js`：
  - `develop` / `trial`：`http://127.0.0.1:3000/api`（开发者工具与后端同机）
  - 预置「局域网（NAS）」：`http://192.168.0.127:3000/api`（真机预览/局域网后端）
  - `release`：`https://iot.example.com/api`（占位，上线前必须替换）
- 运行时可在「我的 → 服务器设置」切换，持久化到 storage 的 `iot_server_base_url`；保存后会用公开的 `/api/health` 测试连通性。
- **正式版限制**：`wx.request` 只允许 HTTPS，且域名必须在小程序后台「开发管理 → 服务器域名」配置为 request 合法域名。当前后端是 HTTP，需要 Nginx/Caddy 等反向代理终止 TLS，例如：

```nginx
server {
  listen 443 ssl;
  server_name iot.example.com;
  ssl_certificate     /etc/ssl/iot.example.com.pem;
  ssl_certificate_key /etc/ssl/iot.example.com.key;

  location /api/ {
    proxy_pass http://127.0.0.1:3000/api/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
  }
  location /uploads/ {
    proxy_pass http://127.0.0.1:3000/uploads/;
  }
}
```

- 头像等 `/uploads/**` 静态资源同样需要在小程序后台配置 downloadFile 合法域名（或由后端同域反代）。
- 头像上传使用 `wx.chooseMedia`、固件上传使用 `wx.chooseMessageFile`，正式版需在小程序后台「设置 → 服务内容声明 → 用户隐私保护指引」声明对应用途，否则相关接口会被隐私拦截。

## 页面与权限

| 页面 | 路径 | 主要能力 | 权限 |
|---|---|---|---|
| 概览 | `pages/dashboard/dashboard` | 问候、未读公告跑马灯、4 项统计、7/30 天趋势、快捷入口 | `dashboard:view` |
| 登录 | `pages/login/login` | 登录/注册、服务器入口、已登录自动跳转 | 公开 |
| 设备 | `pages/devices/devices` | 搜索、分组筛选、状态筛选、分页、增删改 | `device:view` / `device:edit` / `device:delete` |
| 设备详情 | `pages/devices/detail` | 概要卡、基本信息、远程控制、影子、指标、属性、生命周期、接入文档 | `device:view`；控制需 `device:edit` |
| 产品 | `pages/product/product` | 本地搜索、创建、删除 | `product:view` / `product:manage` |
| 产品详情 | `pages/product/detail` | 设备列表、物模型属性、编辑/删除 | `product:view` / `product:manage` |
| 告警 | `pages/alerts/alerts` | 统计、状态筛选、分页 | `alert:view` |
| 告警详情 | `pages/alerts/detail` | 文档式详情、建议方案、标记处理、查看设备 | `alert:view` / `alert:handle` |
| 公告 | `pages/announcements/announcements` | 未读数、全部已读、分页 | `announcement:view` |
| 公告详情 | `pages/announcements/detail` | 查看即已读、手动标记已读 | `announcement:view` |
| 固件 | `pages/firmware/firmware` | 搜索/状态/产品筛选、上传、发布、废弃、删除 | `firmware:view` / `firmware:manage` |
| OTA | `pages/ota/ota` | 任务列表、创建任务（全部/灰度组/指定设备） | `ota:view` / `ota:manage` |
| OTA 详情 | `pages/ota/detail` | 进度、暂停/恢复/推送/重试/取消、失败设备、Job 明细 | `ota:view` / `ota:manage` |
| 我的 | `pages/profile/profile` | 用户卡、头像上传、菜单、退出 | 登录 |
| 服务器设置 | `pages/profile/server` | 预置/自定义地址、连通性测试、域名提示 | 登录 |
| 修改密码 | `pages/profile/password` | 原密码 + 新密码 + 确认 | 登录 |

权限判断读取 `user.permissions`（后端按用户组实时返回），仅用于隐藏按钮/入口，安全边界仍在后端。401 清会话回登录；403 只提示无权限，**不会登出**。

## 与移动端的行为差异（修复项）

1. 403 不再触发登出，只有 401 才清理会话。
2. 修改密码使用后端字段 `old_password` / `new_password`。
3. 概览统计卡跳转设备页时通过 `globalData.pendingFilter` 传递 `status=online`，设备页 `onShow` 消费并清空。
4. 产品详情设备列表改用 `?product=产品名`（后端不支持 `product_id`）。
5. 设备详情开启下拉刷新（移动端注册了处理函数但未开启）。
6. 固件上传通过 `wx.uploadFile` 的 `onProgressUpdate` 展示真实进度。
7. 按权限隐藏新增/编辑/删除/处理/上传等写操作入口。
8. 首屏加载统一收口到 `onShow`（设备详情用 `_shownOnce` 避免重复请求）。
9. 告警详情优先使用列表页传入的 `globalData.alertDetail`/本地缓存，未命中才回查列表；标记处理后同步更新缓存。
10. OTA 计划时间使用原生日期 + 时间选择器，避免手填格式错误。

## 关键实现说明

- **请求封装**：`utils/request.js` 每次请求读取 `getBaseUrl()`，支持运行时切换服务器；统一解析 envelope、超时 15s、`silent` 可关闭提示。
- **上传**：`utils/request.js#upload` 封装 `wx.uploadFile`，解析字符串响应，支持进度回调；用于头像与固件。
- **跨 tab 参数**：`wx.switchTab` 不支持 query，`utils/nav.js` 把 query 写入 `getApp().globalData.pendingFilter`，目标页 `takePendingFilter()` 读取并清空。
- **告警详情缓存**：告警没有 `GET /alerts/:id`，列表加载时缓存最多 50 条到 storage `alert_list_cache`，并优先使用列表传入的当前记录。
- **图表**：纯 WXML/WXSS 柱状图，`utils/motion.js` 按桶平均压到 ≤24 根；电量按 0–100 绝对比例，信号按窗口 min-max 相对缩放；点击柱子显示气泡。
- **动效**：`app.wxss` 提供 `anim-page/rise/drop/pop/bar/badge` 等类，点按反馈用 `hover-class`；`prefers-reduced-motion` 下自动降级。
- **弹层**：`bottom-sheet` 打开时自动 `wx.hideTabBar`，关闭恢复，避免原生 tabBar 盖住遮罩。
- **无 SSE**：小程序不支持 EventSource，设备和 OTA 进度通过进入页面/下拉刷新/手动刷新更新。

## 开发与校验

```bash
cd wxapp

# 静态校验：JSON、页面四件套、tabBar 图标、JS 语法、Vue/uni 残留、
# 跳转目标、WXML 标签配对、事件处理函数、包体估算
node scripts/check.mjs

# 后端 API 冒烟（需先启动后端；默认 admin/Admin@123）
node scripts/smoke-api.mjs

# 指定地址/账号（变量带 SMOKE_ 前缀，避免与系统 USERNAME/PASSWORD 冲突）
API_BASE=http://192.168.0.127:3000/api SMOKE_USER=ops SMOKE_PASS=Ops@12345 node scripts/smoke-api.mjs

# 重新生成 tabBar 图标（零依赖，输出到 static/tab）
node scripts/gen-icons.mjs
```

校验通过输出示例：

```
[info] 页面 16 个，JS 28 个，WXML 20 个
[info] 包体估算 230 KB（101 文件，不含 scripts）

✅ 校验通过：0 个错误，0 个警告
```

## 已知限制

1. 正式版必须 HTTPS + 小程序后台配置 request 合法域名；当前后端为 HTTP，需要 TLS 反代。
2. 运行时「服务器设置」主要面向开发/体验版；正式版仍受合法域名限制，任意 LAN 地址无法直接使用。
3. 固件上传使用 `wx.chooseMessageFile`，只能从微信会话中选择文件；请先把固件发送到「文件传输助手」或任意会话。
4. 未接入微信登录：后端没有 `code2session` 接口，继续使用平台账号密码。
5. 无实时推送：进入页面/下拉刷新时更新，设备状态与 OTA 进度不会自动推送。
6. 未包含管理端的用户/用户组/系统配置/API 统计/MQTT 监控页面（与移动端范围一致）。
7. 头像等 `/uploads/**` 图片在正式版同样需要配置 downloadFile 合法域名。

## 相关文档

- [docs/API.md](../docs/API.md)：后端接口契约
- [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md)：鉴权与权限体系
- [docs/INTEGRATION.md](../docs/INTEGRATION.md)：设备接入指南
- [docs/MQTT.md](../docs/MQTT.md)：MQTT 主题与报文
- [mobile/](../mobile/)：uni-app 移动端参考实现
