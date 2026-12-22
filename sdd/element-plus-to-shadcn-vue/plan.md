# Element Plus → shadcn-vue · plan（已确定）

> 依据已确认的 [spec.md](./spec.md) 描述迁移位置和机制。组件源码归属与表格视图路线已由项目负责人确认。

## 改哪 / 不改哪

| 改哪 | 不改哪 |
| --- | --- |
| `kivora` 的 Vite 样式接入、`boot.js` 中的 UI 初始化、主题与图标来源 | `boot` 的页面挂载方式、Vue Router、Pinia、服务端页面路由 |
| `kivora` 的 header、sider、dashboard、schema-view，以及表单、搜索、表格控件的 Element Plus 视图层 | dashboard 路由与业务扩展入口、schema 的业务字段含义、API 路径与返回数据 |
| `kivora` 的消息、通知、确认和加载反馈；两个项目中的 Element Plus 样式、导入及依赖 | `$curl` 的请求约定、创建/编辑/删除的业务流程 |
| `kivora-demo` 的登录、项目列表、demo 页、用户菜单和自定义 textarea 的 UI | 这些页面的访问路径、表单数据、操作事件及 Monaco 编辑器职责 |

## 策略

1. **先建立共用的 UI 基础，再迁页面。** 基础 UI 组件源码与主题放在 `kivora`，`kivora-demo` 复用并只保留业务扩展。以 shadcn-vue 的 Vue 组件源代码、Tailwind 样式和主题变量构成基础层；业务页面显式导入组件，不再通过 `app.use(ElementUI)` 获取全局组件。现有项目是 JavaScript，组件生成配置采用 JavaScript 形式，不将这次 UI 迁移扩成 TypeScript 改造。
2. **保留框架组件的对外形状，替换内部呈现。** `schema-form`、`schema-search-bar`、`schema-table` 仍接收现有 schema 和 props，保留公开方法、事件与业务组件注册表；在内部将 `option` 映射为新控件的属性、状态和样式，不要求业务 schema 整体改写。
3. **按用户路径推进两仓。** 先让共用主题、反馈和布局在 `kivora` 中可用，再迁框架 schema 控件与 dashboard，最后迁 `kivora-demo` 的登录、项目列表、demo 页及业务扩展控件；每个阶段都对照原有页面行为和下一阶段的依赖。最终再移除两仓 Element Plus 依赖和遗留样式。

## 关键机制

| 现有职责 | 迁移后的承接方式 |
| --- | --- |
| `app/pages/boot.js` 全局注册 Element Plus、导入主题 | 加载统一的 shadcn-vue 主题 CSS，挂载全局反馈容器；保留 `boot(pageComponent, { routes, libs })` 调用形状。`app/vite/config/vite.base.js` 接入 Tailwind，并确保框架与业务项目的组件样式都进入开发和生产构建。 |
| `el-row`、`el-container`、`el-header`、`el-main`、`el-aside` 与 `el-card` 承载布局 | 用原生布局元素、现有 CSS 布局规则及需要的 Card 组件维持 header、sider、内容区和列表卡片的位置、尺寸与滚动关系。逐处替换依赖 `.el-*` 的深层样式。 |
| 菜单、项目切换、用户菜单、图标 | 导航结构继续使用现有路由和菜单数据；菜单及下拉交互由相应 Vue 组件承接，图标换成新组件体系使用的图标来源。业务 header 扩展入口保持。 |
| `schema-form` 与 demo textarea | 保留 `comType → component` 的注册和业务覆盖机制；输入、数字输入、选择、textarea 等控件改用新基础组件。继续由控件提供 `validate()`、`getValue()`，保留 AJV 校验、必填、默认值、显示和禁用语义。 |
| `schema-search-bar` | 保留 `input/select/dynamicSelect/dateRange` 注册和业务扩展入口；适配默认值、枚举选项、动态选项加载、日期范围取值；保留 `load/search/reset` 事件以及 `reset()`、`getValue()`。 |
| `schema-table` | 用 shadcn-vue 的 Table 基础组件呈现行列；保留当前 `/list` 请求、`page/size` 参数、总数、页大小切换、页码切换、列显示和 `toFixed` 数据处理，分页仍由现有服务端请求驱动。保留 `operate` 事件及 `initData/loadTableData/showLoading/hideLoading`。列宽等已使用的 `option` 由适配层转换，操作列保留固定位置。 |
| `ElMessage`、`ElNotification`、`ElMessageBox` 与 `v-loading` | 建立框架级反馈入口供 `$curl`、创建/编辑/删除和 demo 登录调用；删除确认用确认弹层，加载状态用页面或区域级加载呈现；中文反馈内容和触发时机保持。 |
| 深色主题与浮层 | 在统一主题变量下处理页面背景、文字、边框、表单、表格、下拉、抽屉和弹层；浮层的挂载位置与层级需覆盖 dashboard 与 demo 页面。 |

## 对照与验证

- **构建对照：** 在 `kivora` 和 `kivora-demo` 各自验证开发、生产入口；验证期间让 demo 使用本次迁移后的本地 `kivora`，确认业务项目能解析并输出框架中的组件样式，页面启动后无缺失组件或样式。demo 当前声明的是 `@gubaiyu/kivora` 版本依赖，交付时需对应迁移后的框架版本。
- **流程对照：** 按登录 → 项目列表 → dashboard → 搜索/分页 → 创建/编辑/详情/删除确认走通；记录原有请求参数、返回处理、反馈和导航结果，迁移后逐项对照。
- **schema 对照：** 用 demo 页实际的 schema 检查输入、选择、数字输入、日期范围和自定义 textarea；验证显示、禁用、默认值、枚举、必填、校验、取值、重置与表格操作事件。
- **清理对照：** 检索两仓应用代码中的 `element-plus`、`@element-plus/icons-vue`、`<el-`、`v-loading` 和 `.el-`，确认相关依赖、导入、标签、指令和主题样式均已移除。

## 已确定的路线与兼容处理

1. **组件源码归属。** 基础 UI 组件和主题放在 `kivora`，`kivora-demo` 复用并只保留业务扩展；业务项目构建需扫描框架组件样式。
2. **表格视图实现。** 使用 shadcn-vue 的 Table 基础组件呈现行列，由现有 `schema-table` 继续管理服务端分页、数据加载和操作。
3. **Element Plus 专属 `option` 的兼容边界。** 当前已看到表单/搜索控件属性与表格列属性直接传给旧组件。迁移对应控件时逐项盘点两仓实际使用的属性，能等价映射的写入适配规则。若发现无法等价适配的属性，先列出属性、现有行为和候选处理方式，由项目负责人决定，再更新 plan 和对应 tasks。

## 技术参考

- [shadcn-vue 的 Vite 接入](https://shadcn-vue.com/docs/installation/vite)、[JavaScript 组件配置](https://shadcn-vue.com/docs/javascript)、[组件配置文件](https://shadcn-vue.com/docs/components-json)。这些资料用于确定接入方式，不改变本 Part 的 spec 或现有业务合同。
