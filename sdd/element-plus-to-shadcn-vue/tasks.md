# Element Plus → shadcn-vue · tasks

> 按 [spec.md](./spec.md) 的合同和 [plan.md](./plan.md) 的已定路线执行。一次只实施一条任务；完成标准未达到时不进入下一条。

| 任务 | 工作范围 | 完成标准 |
| --- | --- | --- |
| T1 共用 UI 基础与构建接线 | 在 `kivora` 建立 JavaScript 形式的 shadcn-vue 基础组件、主题变量、图标与 Tailwind/Vite 接线；使 `kivora-demo` 在本地验证时使用本次迁移的框架代码。 | 两仓现有页面入口在开发和生产构建中能加载共用主题及组件样式；demo 不会解析到未迁移的旧框架版本；Vue 页面启动、路由和 Pinia 仍可用。 |
| T2 反馈与加载基础 | 在框架中提供消息、通知、确认和区域加载的 UI 入口，接入 `boot` 与 `$curl` 的请求错误提示；保留后续页面迁移所需的调用方式。 | 任一页面能显示中文成功/错误反馈和确认弹层；请求错误仍按原有分支提示；加载状态可在页面或区域显示；`boot(pageComponent, { routes, libs })` 调用形状不变。 |
| T3 schema 表单控件 | 迁移 `schema-form` 的 input、inputNumber、select 及表单布局和校验显示，保留表单控件注册表与业务覆盖入口。 | 现有 schema 无需整体改写；`comType`、显示/禁用、默认值、必填、枚举和 AJV 校验在框架表单中保持含义；`validate()`、`getValue()` 的调用和结果保持可用；已使用的 `option` 属性有明确映射。 |
| T4 schema 搜索控件 | 迁移 `schema-search-bar` 的 input、select、dynamicSelect、dateRange 及搜索/重置按钮，保留搜索控件业务扩展入口。 | 默认值、枚举和动态选项加载可用；日期范围取值与原请求参数一致；`load/search/reset` 事件以及 `reset()`、`getValue()` 保持可用；已使用的 `option` 属性有明确映射。 |
| T5 schema 表格与服务端分页 | 用 shadcn-vue Table 基础组件替换表格视图，保留 `schema-table` 的数据请求、列规则、操作区和分页状态。 | `/list` 请求仍携带原有查询参数及 `page/size`；总数、页码、页大小、列显示、列宽、固定操作列和 `toFixed` 结果正确；`operate` 事件及四个公开方法保持可用；加载和空数据状态可见。 |
| T6 dashboard 布局与导航 | 迁移框架 header、sider、dashboard 容器、顶部/侧边菜单、项目切换、图标和深色主题；保留路由与 header 扩展插槽。 | dashboard 原有布局、滚动区域、导航层级和项目切换可用；dashboard 路由扩展、header 用户区域和 schema-view 组件扩展仍能装载；下拉与浮层在深色页面中清晰可操作。 |
| T7 dashboard schema-view 操作 | 迁移搜索面板、表格面板、创建/编辑抽屉、详情面板、删除确认及其加载和反馈呈现。 | dashboard 的搜索、分页、创建、编辑、详情、删除确认逐项可完成；提交数据和 API 路径保持；取消确认不删除数据；成功/错误/加载反馈在对应时机出现；原有 schema-view 业务扩展调用保持。 |
| T8 demo 页面与业务扩展 | 迁移 `kivora-demo` 的登录、项目列表、demo 页、用户菜单和自定义 textarea 控件；复用 `kivora` 的组件与主题。 | 登录 → 项目列表 → dashboard 访问路径及流程可完成；demo 页 schema 搜索、表格、表单可展示、输入、校验、提交和重置；textarea 继续通过业务表单控件注册表渲染并参与校验；页面布局与中文提示保持。 |
| T9 移除 Element Plus 并做整体验收 | 清理两仓的全局注册、组件标签、指令、消息 API、图标、主题样式、`.el-*` 选择器和依赖声明；使用本地迁移后的框架完成两仓回归。 | 两仓开发与生产构建、主要页面流程和 spec 的五项验收全部通过；应用代码检索不到直接 Element Plus 用法；依赖声明不再包含 Element Plus 及其图标包；demo 验证时确实使用本次迁移后的 `kivora`。 |

若实施某条任务时发现实际使用的 Element Plus `option` 无法等价适配，先按 spec 列明差异并确认兼容方式，再更新 plan 与对应任务；不静默删除配置项或扩展入口。
