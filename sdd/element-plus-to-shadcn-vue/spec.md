# Element Plus → shadcn-vue · spec（已确认）

> 本文件的目标、稳定面、禁止和验收已由项目负责人确认；后续方案以本文件为依据。

## 目标

在保持 Vue 3 技术栈的前提下，将 `kivora` 框架和 `kivora-demo` 业务项目中的 Element Plus 界面迁移到 shadcn-vue 风格的组件体系。页面布局和用户交互保持，视觉样式采用 shadcn-vue 风格。

## 稳定面（合同）

- `kivora` 的页面启动、Vue Router、Pinia、服务端页面路由和前后端 API 约定继续工作；这次迁移不改变业务数据和服务端行为。
- `kivora-demo` 的登录、项目列表、dashboard 和 demo 页面保留现有访问路径及主要操作流程。
- dashboard 的导航、项目切换、搜索、列表、分页、创建、编辑、详情、删除确认、加载状态和操作反馈继续可用；布局结构保持，具体视觉使用 shadcn-vue 风格。
- 框架提供的 `schema-form`、`schema-search-bar`、`schema-table` 继续根据业务 schema 动态渲染。现有 `comType`、字段显示与禁用、默认值、必填校验、枚举选项等配置，在 `kivora-demo` 的实际使用场景中保持原有含义。
- `schema-form` 的 `validate()`、`getValue()`；`schema-search-bar` 的取值、重置与事件；`schema-table` 的数据加载、分页和操作事件等对业务组件的调用关系继续可用。
- 业务扩展入口继续可用，包括 dashboard 路由、header 用户区域、表单控件、搜索控件和 schema-view 组件。`kivora-demo` 自定义的 textarea 控件继续参与表单渲染与校验。
- 现有深色页面中的文字、表单、表格、浮层和反馈信息保持清晰可用；中文标签与提示信息保持。

## 禁止

- 为使用 shadcn/ui 而将项目改为 React，或把页面改成另一套业务流程。
- 为替换 UI 而修改 API 路径、请求与响应字段、登录逻辑或动态 schema 的业务含义。
- 在最终迁移结果中继续依赖 Element Plus 的全局注册、组件、指令、消息 API、图标包或主题样式。
- 未经人工确认，静默删除现有业务 schema 配置项或扩展入口。

## 验收（Part 结束）

1. `kivora` 与 `kivora-demo` 的开发和生产构建均可运行；页面中不再出现因缺少 Element Plus 而产生的组件、样式或运行时错误。
2. `kivora-demo` 的登录 → 项目列表 → dashboard 流程可完成；dashboard 导航、搜索、表格分页、创建、编辑、详情与删除确认的行为与迁移前一致。
3. demo 页的 schema 搜索、表格、表单以及业务自定义 textarea 控件可正常展示、输入、校验、提交和重置。
4. 加载提示、错误消息、成功反馈、抽屉或弹层、下拉菜单等交互在对应页面中可见且可操作；整体布局延续现有结构，采用 shadcn-vue 风格。
5. 两个项目的应用代码不再直接使用 Element Plus 组件标签、导入、指令和主题样式；相关依赖从项目依赖声明中移除。

## 后续处理原则

- 当前 schema 配置中有直接传给 Element Plus 的组件专属属性。“尽量保持现有 schema 接口”作为本 Part 的原则；后续若发现无法等价适配的属性，先列明具体差异，由你决定兼容方式，再写入 plan 和 tasks。
