# Part3 plan · Agent Runtime Harness

> 根据 [spec.md](./spec.md) 的目标规划分层、职责和协作关系。最终产出及约束见 [tasks.md](./tasks.md)，具体实现与详细验收随任务展开。

## 项目现状

kivora 是供业务仓安装使用的全栈框架，HTTP 内核为 Nest，前端构建为 Vite。根入口提供 serverStart / frontendBuild，业务 Nest Module 由业务仓 dist/modules 扫描接入。配置通过 ConfigService 读取，业务页面使用已有 custom 扩展位。

当前 app/ai 已包含模型 Gateway、Skill / Agent 扫描、工具注册、Orchestrator、MCP、RAG、记忆、Trace 和 Eval 等实现，并已接入 KivoraModule。以下路线同时用于梳理已有能力和补齐目标，已有文件不能单独证明对应任务已完成。

## 改哪 / 不改哪

| 改 | 不改 |
|----|------|
| 框架完善 `app/ai/`（按分层组织职责）及 npm 公共导出 | `serverStart()` / `frontendBuild()` 签名、8080、Vite 双终端 |
| 框架挂 `/api/ai/*` Controller，走现有 Guard | 验签白名单、登录管道；不为演示关掉鉴权 |
| demo：Skill / Tool / Agent 声明、Store 实现、`config.default.js` → `ai.llm` | 框架不写「查项目」等业务 |
| demo 前端：dashboard custom 页（Chat / Trace / Eval） | 框架不新增 `moduleType`；不另起 `index.html` 或独立前端工程 |
| 扫描 `dist/skills`（及对等的 tool / agent 产物） | demo 不自写 `runAgent()`；编排只在框架 Orchestrator |

## 策略

- **职责归属**：通用执行、协议与能力组合在 kivora，业务定义、页面、配置及外部资源实现在业务仓
- **先骨架后通路**：先确定分层和公共接口，再接通模型及业务能力，由框架编排形成统一运行入口
- **先 JSON 后流式**：`POST /api/ai/agent/run` 字段先锁死，流式 `done` 与之同构，再接 Chat 组件
- **无状态框架**：Trace / 记忆 / 向量索引一律走 Store 接口，实现与路径由 demo 注入
- **模型不逐家写**：一份 OpenAI 兼容 provider 覆盖大部分厂商；选型走 demo `config.default.js` → `ai.llm`；框架没有的模型由 demo 实现 `LlmProvider` 注册进来

## 三种复用方式

| 方式 | 用在哪 |
|------|--------|
| 扫描注册 | Skill / Tool / Agent 声明、MCP server 配置；demo 编译到 `dist/skills/*.js` 等，启动时扫进注册表 |
| 接口 + 换实现 | `LlmProvider`、Embedding、Store；demo 可换厂商或自写 Provider |
| 纯框架逻辑 | Orchestrator、流式协议、Guardrail 管道、Eval runner 形态、Trace 记录形状 |

Embedding 的调用管理、Memory 的上下文管理以及 RAG 的组合流程属于框架职责。业务方通过模型和 Store 接口提供外部实现。

## 分层（`app/ai/`）

llm / embedding / store / skill / tool / mcp / agent / runtime / rag / memory / guardrail / trace / eval

| 层 | 职责 | 与其他层的关系 |
|----|------|----------------|
| llm | 模型选择、统一调用和增量输出，提供 OpenAI 兼容 Provider 与自定义 Provider 接口 | 为 runtime 提供模型能力，配置由业务仓提供 |
| embedding | 统一文本向量化调用、批量处理与结果校验，适配向量模型 | 为 rag 的摄取和查询提供向量，外部 Provider 可换 |
| store | 定义 Trace、Memory、Vector 等持久化接口及资源注入边界 | trace、memory 和 rag 依赖接口，业务方提供实现与路径 |
| skill | 扫描业务技能定义，组织描述、输入合同和处理函数 | 归一为 runtime 可调用的能力，业务处理留在业务仓 |
| tool | 工具注册、查找与统一调用合同，支持业务工具接入 | 供 runtime 调用，承接内置工具与 MCP 工具 |
| mcp | 根据业务配置管理 MCP 客户端、发现工具和调用工具 | 外部工具归一到 tool 的调用与步骤协议 |
| agent | 扫描纯声明 Agent，描述模型、指令和可用能力 | 供 runtime 解析，不承载执行循环 |
| runtime | 框架 Orchestrator、模型与工具循环、生命周期、步骤和结果归一化 | 组合已注册能力，管理第三方编排策略及多 Agent 委派 |
| rag | 数据摄取、配置切分、向量化、索引、检索和出处装配 | 组合 embedding 与 Store，向 runtime 提供命中片段并记录 steps |
| memory | thread 上下文读取、消息装配、记忆更新和 checkpoint 恢复 | 经 Store 读写，为 runtime 提供跨请求上下文 |
| guardrail | 运行前后检查与拦截，规则由业务方配置或替换 | 在 runtime 中执行检查，结果进入 trace |
| trace | 保存运行事件、步骤、状态与结果，按 runId 查询回放 | 经 Store 持久化，为 demo Trace 页提供数据 |
| eval | 运行数据集、调用评判器并汇总报告 | 调用框架运行能力，demo CLI 和 Eval 页读取同一报告 |

Controller、DTO 和 JSON/SSE 处理归对应领域，Chat 属于 llm，Agent 运行属于 agent，工具列表属于 tool，回放查询属于 trace。共享装配与类型文件按需要组织，AI 层复用既有登录和验签管道。

## 协作关系

- 普通运行从 Agent 声明出发，由 runtime 解析模型与可用能力，调用 llm、执行 Skill/Tool，再把结果送回模型，最终汇总 output 和 steps。
- 启用记忆时，runtime 通过 memory 读写 thread 上下文。启用 RAG 时，由 rag 组合 embedding 和 Store 提供检索片段及出处。MCP 通过统一工具合同加入调用过程。
- guardrail 参与运行检查，trace 保存过程与结果。持久数据经 Store 接口流向业务方提供的后端，框架服务保留单次运行的临时状态。
- JSON 与流式复用框架执行和结果合同。LangChain / LangGraph 策略、多 Agent 子运行都转换为统一步骤，供已有 Chat/Trace 页面消费。
- Eval 通过框架库入口执行，报告交给业务仓展示。npm 包同时交付可调用的 JavaScript、类型声明和必要运行依赖。

## 关键机制

- **HTTP 合同**：`POST /api/ai/agent/run` 返回 `{ runId, output, steps }`；流式 `/api/ai/agent/run/stream` 的 `done` 事件同构。禁止改这三个字段名。
- **鉴权**：`/api/ai/*` 与现有 `/api` 一样走登录 + `ApiSignGuard`，不进 `apiSignVerify.whiteList`。
- **扫描**：对齐 Part2 的 `dist/modules`：业务 Skill 等先 `build:modules` 再扫产物，不扫源码、不把业务写进 `KivoraModule`。
- **页面**：Chat / Trace / Eval 在 kivora-demo，用已有 `moduleType: custom` + `customConfig.path`；组件消费 `steps`（含 skill 调用、轮次、MCP tool、检索片段、委派链路）。框架 `app/pages` 不新增 Agent 入口。
- **LangChain / LangGraph / Multi-Agent**：作为 runtime 可插策略，只丰富 `steps`（如 `planner=langchain`、`node=plan|execute|observe`、委派链路）；Chat / Trace 页不改字段假设。
- **Eval**：报告文件由 CLI 写出，demo eval 页读同一份；框架无 eval HTTP API。

## 现有实现需要衔接的部分

- app/ai/ai.controller.ts 当前集中承担 Chat、Agent、RAG 和 Trace 等端点，领域归属需要在相关任务中整理。当前运行成功结果还经过 success/data 包装，runtime/runtime.types.ts 的 RunResult 额外要求 threadId，需要与 spec 锁定的公开结果合同核对，thread 标识应由运行上下文管理。
- store/store.module.ts 当前直接绑定文件 Store，store/internal/load-store-config.ts 还提供框架默认目录，需要完善使用方注入实现与路径的边界。
- SkillScannerService 和 AgentScannerService 已分别读取 dist/skills 与 dist/agents 的业务产物。ToolRegistryService 当前主要注册框架内置工具，业务工具接入需与同一扩展边界衔接。
- 当前 npm exports 以根入口及 dist 子路径为主。骨架和交付任务需要整理 AI 公共导出与声明，明确外部消费方式。

以上记录现状与目标的差异，实际修正归入对应任务。详细字段设计、异常处理和验证步骤在推进任务时明确。
