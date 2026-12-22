# kivora

一个企业级全栈应用框架。HTTP 内核已从 Koa 迁到 NestJS，前端构建用 Vite。业务仓通过 Nest Module 扩展框架。

## Part2 成果

- Koa 内核和 loader 已删除，框架和 demo 都用 Nest Module
- `serverStart()` / `frontendBuild()` 签名不变，8080 监听不变
- API 路径、返回格式（442 / 445 / 446）和 cookie 与 1.0 一致
- 内核在 `app/`，与 pages、vite、public、view 同级
- 业务 Module 由业务仓 `dist/modules/**/*.module.js` 扫描注入，Fallback 最后

## 顶层目录

| 路径 | 说明 |
|------|------|
| `app/main.ts` | Nest 启动入口，编译到 `dist/main.js` |
| `app/app.module.ts` | 根 Module：ConfigModule + KivoraModule.register() |
| `app/kivora.module.ts` | Extend / Project / View / 扫描到的模块 / Fallback |
| `app/common/` | Guard、Pipe、Filter、Interceptor、静态兜底 |
| `app/config/` | 配置 Module |
| `app/extend/` | Database、Logger |
| `app/fallback/` | 未匹配 GET 的兜底，必须最后注册 |
| `app/modules/` | 框架内置 Module，只留 project、view |
| `app/pages/` | 前端页面 |
| `app/vite/` | Vite 构建（dev / prod） |
| `app/public/` | 框架静态资源 |
| `app/view/` | `.tpl` 模板 |
| `app/types/` | 类型契约，`Request.projKey` |
| `app/ai/` | Part3 将放这里（Agent / LLM），本 Part 不实现 |
| `config/` | 框架默认配置 |
| `model/` | model 加载器，只留 `index.js` |
| `dist/` | Nest 编译产物 |
| `index.js` | 对外入口：`serverStart` / `frontendBuild` |
| `test/` | `npm test` 回归。同级有 kivora-demo 时 chdir 去读 demo 的 model |
| `sdd/` | 设计与任务文档 |

包名：`@gubaiyu/kivora`。入口是根目录 `index.js`。类型子路径 `./types/express` 指向 `app/types/express.d.ts`。

---

## 安装与依赖

### 克隆后在本仓库安装

从 Git 拉取代码后，在 **kivora 仓库根目录** 安装依赖（`node_modules` 不会提交，需本地自行安装）：

```bash
git clone git@github.com:baiyucore/Kivora.git kivora
cd kivora
npm install
```

### 在业务项目中安装

业务项目通过 npm 依赖本包时，在 **业务项目根目录** 执行：

```bash
npm install @gubaiyu/kivora
```

若尚未发布到 npm，可在业务项目的 `package.json` 里用 Git 地址等形式声明依赖，再执行 `npm install`。

### 本地联调（npm link）

改 kivora 源码时，希望业务项目立刻用到当前目录的版本，可以用 **npm link**：

**1. 在 kivora 仓库根目录**（需已 `npm install`）：

```bash
cd /path/to/kivora
npm install
npm link
```

会在全局注册包名 `@gubaiyu/kivora`，指向当前目录。

**2. 在业务项目根目录**：

```bash
cd /path/to/your-business-app
npm link @gubaiyu/kivora
```

之后业务项目 `require('@gubaiyu/kivora')` 会解析到本地 kivora 目录；修改 kivora 后重启业务进程即可验证（前端构建若带缓存，必要时清缓存或重新构建）。

**取消 link，恢复 registry / lockfile 里的正式依赖：**

```bash
# 业务项目
cd /path/to/your-business-app
npm unlink @gubaiyu/kivora
npm install

# kivora 仓库（可选，取消全局 link）
cd /path/to/kivora
npm unlink
```

> 注意：link 期间业务项目的 `node_modules/@gubaiyu/kivora` 是指向本地的符号链接；提交代码时不要误把 link 状态当成已发布版本。

---

## 常用命令

在 kivora 仓库根目录：

| 命令 | 说明 |
|------|------|
| `npm install` | 安装依赖 |
| `npm link` | 将 `@gubaiyu/kivora` 注册到全局，供其他项目 `npm link @gubaiyu/kivora` |
| `npm run lint` | ESLint 检查（提交前 ghooks 也会跑） |
| `npm test` | 运行 Mocha 测试（`_ENV=local`） |

---

## 本地配置与忽略项

`.gitignore` 中常见忽略：

- `node_modules` — 依赖目录，用 `npm install` 生成
- `config.local.js` — 本地私有配置，可复制 `config/config.default.js` 思路自行添加
- `dist`、`*.tsbuildinfo` — `npm run build` 生成
- `app/public/dist`、`outputs` — 前端构建产物

---

### model配置
```javascript
{
  mode: 'dashboard', // 模版类型，不同模版类型对应不一样的模版数据结构
  name: '', // 名称
  desc: '', // 描述
  icon: '', // icon
  homePage: ‘’, // 首页(项目配置)
  // 头部菜单
  menu: [{
    key: '', // 菜单唯一描述，
    name: '', // 菜单名称
    menuType: '', // 枚举值：group / module

    // 当 menuType == group 时，可填
    subMenu: [{
      // 可递归 menuItem
    }, ...],

    // 当 menuType == module 时，可填
    moduleType: '', // 枚举值：sider/iframe/custom/schema

    // 当 moduleType == sider 时
    siderConfig: {
      menu: [{
        // 可递归 menuItem(除 moduleType === sider)
      }, ...]
    },

    // 当 moduleType == iframe 时
    iframeConfig: {
      path: '', // iframe 路径
    },

    // 当 moduleType == custom 时
    customConfig: {
      path: '', // 自定义路由路径
    },

    // 当 moduleType == schema 时
    schemaConfig: {
      api: '', // 数据源API（遵循 RESTFUL 规范）
      schema: { // 板块数据结构
        type: 'object',
        properties: {
          key: {
            ...schema, // 标准 schema 配置
            type: '', // 字段类型
            label: '', // 字段的中文名
            // 字段在 table 中的相关配置
            tableOption: {
              ...elTableColumnConfig, // 标准 el-table-column 配置
              toFixed: 0, // 保留小数点后几位
              visible: true, // 默认为 true（false 时，表示不在表单中显示）
            },
            // 字段在 search-bar 中的相关配置
            searchOption: {
              ...eleComponentConfig, // 标准 el-component-column 配置
              comType: '', // 配置组件类型 input/select/.....
              default: '', // 默认值

              // comType === 'select'
              enumList: [], // 下拉框可选项

              // comType === 'dynamicSelect'
              api: ''
            },
            // 字段在不同动态 component 中的相关配置，前缀对应 componentComfig 中的键值
            // 如：componentConfig.createForm，这里对应 createFormOption
            // 字段在 createForm 中相关配置
            createFormOption: {
              ...eleComponentConfig, // 标准 el-component 配置
              comType: '', // 控件类型 input/selct/input-number
              visible: true, // 是否展示 (true/false)，默认为 true
              disabled: false, // 是否禁用 (true/false)，默认为 false
              default: '', // 默认值

              // comType === 'select' 时生效
              enumList: [] // 枚举列表
            },
            // 字段在 editForm 表单中的相关配置
            editFormOption: {
              ...eleComponentConfig, // 标准 el-component 配置
              comType: '', // 控件类型 input/selct/input-number
              visible: true, // 是否展示 (true/false)，默认为 true
              disabled: false, // 是否禁用 (true/false)，默认为 false
              default: '', // 默认值

              // comType === 'select' 时生效
              enumList: [] // 枚举列表
            },
            detailPanelOption: {
              ...eleComponentConfig // 标准 el-component 配置
            }
          },
          ...
        },
        required: [], // 标记哪些字段是必填项
      },
      // table 相关配置
      tableConfig: {
        headerButtons: [{
          label: '', // 按钮中文名
          eventKey: '', // 按钮事件名
          // 按钮事件具体配置
          eventOption: {
            // 当 eventKey === 'showComponent'
            comName: '' // 组件名称
          },
          ...elButtonConfig // 标准 el-button 配置
        }, ...],
        rowButtons: [{
          label: '', // 按钮中文名
          eventKey: '', // 按钮事件名
          eventOption: {
            // 当 eventKey === 'showComponent'
            comName: '' // 组件名称

            // 当 eventKey === 'remove'
            params: {
              // paramKey = 参数的键值
              // rowValueKey = 参数值, 格式为 schema::tableKey，到 table 中找相应的字段
              paramKey: rowValueKey
            }
          }, // 按钮事件具体配置
          ...elButtonConfig // 标准 el-button 配置
        }, ...]
      },
      // search-bar 相关配置
      searchConfig: {},
      // 动态组件 相关配置
      componentConfig: {
        // create-form 表单相关配置
        createForm: {
          title: '', // 表单标题
          saveBtnText: '', // 保存按钮文案
        },
        // edit-form 表单相关配置
        editForm: {
          mainKey: '', // 表单主键，用于唯一标识要修改的数据对象
          title: '', // 表单标题
          saveBtnText: '', // 保存按钮文案
        },
        // detail-panel 相关配置
        detailPanel: {
          mainKey: '', // 表单主键，用于唯一标识要修改的数据对象
          title: '', // 表单标题
        }
        // ...支持用户动态扩展
      }
    }
  }, ...]
}
```


### 服务端启动
``` javascript
const {
  serverStart
} = require('@gubaiyu/kivora');

// 启动 kivora 服务
const app = serverStart({});
```


### 自定义服务端

业务写在业务仓 `app/modules/**/*.module.ts`，先 `npm run build:modules` 编译到 `dist/modules`。框架启动时只扫这个目录，不扫框架自己的 `app/modules`。不要把 Auth、User、Product 写回框架的 `KivoraModule` 或 `AppModule`。


### 前端构建

`frontendBuild(env)` 签名不变。`local` 走 Vite 开发服务，`production` 走 Vite 生产构建。业务项目的 `build.js` 仍是：

```javascript
const { frontendBuild } = require('@gubaiyu/kivora');

frontendBuild(process.env._ENV);
```

## 双终端启动（开发）

在业务仓（kivora-demo）开两个终端：

```bash
# 终端 A：Vite，出脚本和 HMR
npm run build:dev

# 终端 B：Nest 读页面、渲染 .tpl
npm run dev
```

终端 B 监听 8080。Vite 端口以框架 `app/vite/config/vite.dev.js` 为准，当前是 9003。

生产：

```bash
npm run build:prod
npm run prod
```

生产模板里的 css/js 是 `/dist/prod/...`，由 Nest 在 `NestFactory.create` 之后挂上的 `express.static` 提供，目录是 `app/public`。

#### 与 webpack 1.0 的差异

| | webpack 1.0 | Vite |
|---|---|---|
| 多入口 | 扫描 `entry.*.js` 放进 `entry` | 同样扫描，放进 `rollupOptions.input` |
| `.tpl` | html-webpack-plugin 写入 `app/public/dist/*.tpl` | `kivora-tpl-plugin` 写同一位置，仍给服务端渲染 |
| 开发进程 | Express 挂 webpack-dev-middleware，单进程占 9002 | 终端 A `build:dev`，终端 B `npm run dev`（Nest 8080） |
| `frontendBuild` | `frontendBuild(env)`，`local` / `production` | 签名相同，内部分岔改为 `app/vite/dev.js` / `app/vite/prod.js` |

#### Part1 完成 checklist

- [x] `frontendBuild(env)` 签名未改，demo `build.js` 未改
- [x] `.tpl` 仍给服务端渲染，不是官方单页 `index.html`
- [x] 开发：终端 A 出脚本，8080 读页面
- [x] 业务页 `import` 路径未改
- [x] dev 模板使用 Vite origin 绝对地址（当前 `http://127.0.0.1:9003`）
- [x] prod 模板使用 `/dist/prod/` ，express.static 可访问
- [x] `app/webpack/` 已删除，webpack 专用依赖已移除


### 自定义页面扩展
* 在 `app/pages/` 目录下写入口 entry.xxx.js

### dashboard / custom-view 自定义页面扩展
* 在 `app/pages/dashboard/xxxx` 下写页面

### dashboard / shcema-view / components 动态组件扩展
1. 在 `app/pages/dashboard/complex-view/schema-view/components` 下写组件
2. 配置到 `app/pages/dashboard/complex-view/schema-view/components/component-config.js`

### schema-form 控件扩展
1. 在 `app/widgets/schema-form/complex-view` 下写控件
2. 配置到 `app/widgets/schema-form/form-item-config.js`

### schema-search-bar 控件扩展
1. 在 `app/widgets/schema-search-bar/complex-view` 下写控件
2. 配置到 `app/widgets/schema-search-bar/search-item-config.js`
