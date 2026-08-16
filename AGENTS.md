# ProTrain Haus 开发交接说明

## 项目目的

本仓库是 ProTrain Haus 培训咨询网站的移动端优先视觉原型。

当前业务目标刻意保持简单：

1. 让访客快速理解三个培训方向。
2. 让访客查看简短的服务介绍。
3. 将更具体的沟通引导至 WhatsApp。

这不是课程管理平台。

目前课程内容、图片、日期、价格、名额和具体安排均由工作人员通过 WhatsApp 与客户沟通。

## 指令优先级

用户在当前任务中给出的明确指令，优先于本文件中对“当前视觉实现”的描述。

当用户明确要求重新设计、视觉优化或前端重构时，可以大幅调整：

- 页面布局
- 字体与字号
- 间距
- 卡片结构
- Section 组成
- Header / Footer 展示方式
- CTA 的尺寸与位置

但除非用户明确要求改变项目范围，否则不要擅自修改：

- 业务模式
- 路由结构
- 技术架构
- WhatsApp 规则
- Git 安全规则

## 当前交接状态

- 当前工作分支：`codex/courses-whatsapp-prototype`
- 修改前先检查 `git status` 和近期 Git 历史
- 除非用户明确确认原型，否则不要合并到 `main`
- 当前原型可以正常通过 Astro 静态构建

## 当前路由

- `/` — 当前通过零延迟静态 HTML meta refresh 跳转到 `/courses/`
- `/courses/` — 培训目录首页
- `/courses/cooking/` — Cooking 服务介绍
- `/courses/homecare/` — Home Care 服务介绍
- `/courses/infantcare/` — Infant Care 服务介绍
- `/courses/[slug]/[section]/` — 二级培训方向及其具体课程分支

保持 `/courses/` 作为稳定的课程目录路径。

未来完整公司官网制作完成后，只替换 `src/pages/index.astro`，不要把课程页面移动到 `/`。

Header 中的 ProTrain Haus 品牌文字应继续链接到 `/`。

目前访问 `/` 会通过根路径跳转返回 `/courses/`。

## 技术基线

- Astro `7.2.0`
- TypeScript strict 配置
- 仅静态生成
- 使用原生 Astro Components 和原生 CSS
- 只有确实需要时才使用少量浏览器原生 JavaScript
- 不使用 React
- 不使用 Tailwind
- 不使用组件库
- 不使用 Cloudflare Astro SSR adapter
- 未来计划使用 Cloudflare Workers Static Assets 托管生成的 `dist/`

除非用户明确改变项目范围，否则不要引入：

- SSR
- 数据库
- Server API
- 登录系统
- 在线支付
- 在线报名系统
- CMS
- 新依赖

## 重要文件

- `src/pages/index.astro` — 临时根路径跳转
- `src/pages/courses/index.astro` — Courses 首页
- `src/pages/courses/[slug].astro` — 三个培训分类共用模板
- `src/pages/courses/[slug]/[section].astro` — 二级培训方向共用模板
- `src/content/categories/*.json` — 双语培训分类数据
- `src/content.config.ts` — Category Content Collection schema
- `src/config/site.ts` — 品牌、SEO 和 WhatsApp 配置
- `src/components/CategoryCard.astro` — 首页培训分类卡片
- `src/components/WhatsAppButton.astro` — WhatsApp CTA 与消息生成
- `src/components/SiteHeader.astro` 和 `SiteFooter.astro` — 公共 Header / Footer
- `src/styles/global.css` — 当前响应式视觉系统
- `public/images/categories/` — 当前三张 WebP 培训分类图片
- `artifacts/check-layout.mjs` — 本地 Chromium / Edge 布局与整页截图辅助脚本

## 内容模型

目前只有一个 Astro Content Collection：`categories`。

每个分类包含：

- `slug`
- `titleEn`
- `titleZh`
- `summaryEn`
- `summaryZh`
- `image`
- `imageAltEn`
- `imageAltZh`
- 一个或多个双语 `sections`
- 每个 section 包含独立 `slug`、双语标题、双语摘要、可选图片字段和可为空的双语 `items` 子项列表
- `order`

除非业务需求发生变化，否则不要增加：

- 单独课程
- Session
- 价格
- 名额
- Availability
- Booking state

等字段。

## WhatsApp 规则

- WhatsApp 号码只能从 `PUBLIC_WHATSAPP_NUMBER` 读取
- 本地测试使用被忽略的 `.env.local`
- 永远不要打印、提交或硬编码真实测试号码或业务号码
- `.env.example` 只能包含示例格式
- 电话号码使用纯国际数字格式，不包含 `+`、空格或连字符
- 分类咨询链接应自动填入对应的英文和中文分类名称
- 如果没有配置号码，CTA 应保持可见但不可用
- 不要自动发送消息
- 只能在用户主动点击后打开带预填文本的 WhatsApp

WhatsApp 是当前网站主要的咨询入口。

如果用户明确要求重新设计前端，可以改变 WhatsApp CTA 的视觉表现，例如：

- inline
- sticky
- compact
- 重新定位

但必须保证：

- 不遮挡重要内容
- 不影响手机 safe area
- 不破坏原有消息生成逻辑
- WhatsApp 仍然是主要咨询路径

## 稳定视觉原则

除非用户明确要求改变方向，否则保持：

- Mobile-first
- 重点检查 360–430px 宽度
- 使用约 390px viewport 作为主要手机视觉测试尺寸
- Premium but understated
- 安静、实用、服务导向
- 符合真实的新加坡家庭培训 / 服务型企业定位
- 英文为主
- 中文为辅，并在视觉上更安静
- 除非用户提供新图片，否则保留现有 Cooking、Home Care、Infant Care 分类图片
- 让图片承担主要视觉表现，UI 本身保持克制
- 使用暖白、近黑和克制的红色作为当前主要视觉方向
- WhatsApp 操作可以使用 WhatsApp green
- 避免不必要的装饰性 UI
- 避免过大的字体
- 避免没有意义的大面积留白
- 优先保证服务内容清晰和 WhatsApp 转化，而不是追求设计展示感

## 当前视觉状态

以下内容只是对当前实现的描述，并不是永久设计约束。

当用户明确要求重新设计时，可以修改这些内容。

当前：

- Courses 首页在手机端使用三个紧凑横向图文分类入口
- Category 页面在 Header 后直接展示 Explore 二级培训方向卡片，不提前展开具体课程子项
- 二级培训方向卡片预留图片区域，点击后进入对应 `/courses/[slug]/[section]/` 页面
- 二级培训方向卡片在手机端保持紧凑，只显示图片、双语标题、topic 数量和进入箭头
- 具体课程子项只在对应二级培训方向页面中展示
- 二级培训方向详情页优先在首屏展示标题与具体 topics，减少重复介绍和展示型留白
- Category 与二级方向页面使用紧凑的深色 WhatsApp enquiry 区域
- Header 当前只显示 PH 品牌图标和 ProTrain Haus 品牌文字，不显示 tagline、Courses 或 All areas 入口
- 当前没有开发原型提示 banner
- 当前没有 viewport-fixed 或 floating WhatsApp 按钮
- WhatsApp CTA 当前位于正常页面流中
- Footer 当前只包含品牌和简短介绍
- 当前没有公司首页 placeholder

进行重新设计时，应优先考虑：

- 手机端可用性
- 信息层级
- 页面整体视觉一致性

不需要为了保留旧布局而保留效果不好的设计。

## 当前已完成范围

- Mobile-first 双语 Courses 首页
- 三个结构化 Category 数据
- 三个 Category 详情页
- 十一个二级培训方向详情页
- Mobile / Tablet / Desktop 响应式布局
- 三张当前培训图片已转换为优化后的 WebP
- Category-specific 双语 WhatsApp 咨询链接
- `/` 静态跳转至 `/courses/`
- 公共 Header 和 Footer
- Astro type checking
- 静态 production build

进行前端重新设计后，这些功能应继续正常工作，除非用户明确要求修改。

## 明确不在当前范围内

除非用户明确改变需求，否则不要实现：

- 独立课程页面
- 菜品图库
- 日期
- 价格
- 剩余名额
- 实时 availability
- 在线报名
- 在线支付
- 自动排期
- 用户账号
- Staff Admin
- CMS
- Membership system
- 数据库
- API
- SSR
- 家庭管理 App
- AI Assistant
- Hardware features
- 正式 Cloudflare 部署
- 正式生产域名
- 印刷用正式二维码

## 仍需业务方确认的信息

- 最终 Logo 源文件
- 正式品牌颜色
- 官方 WhatsApp Business 号码
- 经确认的双语服务介绍
- 经确认的培训重点
- 最终正式图片或 AI 图片
- 图片使用权确认
- 公司地址（如果需要公开）
- 地图链接（如果需要公开）
- 长期正式域名
- 域名所有权
- DNS 控制权
- 最终内容审批负责人

不要假设 `protrainhaus.com` 已经注册或由业务方控制。

不要把未经确认的信息当作正式业务信息。

## 本地开发流程

安装并运行：

```powershell
npm.cmd install
npm.cmd run dev -- --host 0.0.0.0
```

桌面端通常访问：

`http://localhost:4321/`

同一局域网中的手机可以访问：

`http://<computer-lan-ip>:4321/`

每次实现修改后运行：

```powershell
npm.cmd run check
npm.cmd run build
```

## 最低回归检查

修改后至少检查：

- `/` 会立即跳转到 `/courses/`
- `/courses/` 不会反向跳转到 `/`
- `/courses/` 可以正常构建和打开
- `/courses/cooking/` 可以正常构建和打开
- `/courses/homecare/` 可以正常构建和打开
- `/courses/infantcare/` 可以正常构建和打开
- 二级培训方向页面可以正常构建和打开，例如 `/courses/cooking/chinese-family-cooking/`
- Category 页面只展示二级培训方向卡片，具体课程子项不会提前展开
- Header 右侧不显示 Courses 或 All areas 入口
- Header 品牌文字仍然链接到 `/`
- WhatsApp 链接包含正确的双语 Category 消息
- 未配置 WhatsApp 时不会产生错误或误导性的交互
- 360–430px 下不存在横向滚动
- 手机端不存在意外重叠
- 图片不会变形
- 重要内容不会被 fixed / sticky UI 遮挡
- `.env.local` 仍然被 Git 忽略且未追踪

如果为了截图或检查启动了临时 preview server 或 headless browser，验证完成后关闭它。

## Git 工作流

- 除非用户要求其他分支，否则继续在 `codex/courses-whatsapp-prototype` 工作
- 修改前检查 `git status`
- 保留与当前任务无关的用户改动
- 不要覆盖或回退无关修改
- 保持修改范围集中在当前任务
- Commit 应保持小而明确
- 合适时允许创建本地 Commit
- 除非用户明确要求，否则不要 Push
- 未经用户明确同意，不要合并到 `main`
- 未经用户明确同意，不要重写共享 Git 历史
- 未经用户明确同意，不要删除分支

Git 历史是当前项目的主要回滚机制。
