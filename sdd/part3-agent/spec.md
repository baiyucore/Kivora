# Part3 spec · Agent Runtime Harness

> 本文件确定最终目标、特殊合同和禁止改动范围。分层见 [plan.md](./plan.md)，任务及产出见 [tasks.md](./tasks.md)。

## 目标

在已有 Vite + Nest 之上，为 kivora 增加可发布到 npm、供其他业务项目使用的 Agent Runtime Harness，使业务方能够通过框架运行 Agent。

本 Part 规划完整能力路线，从目录和接口骨架开始逐步实现。覆盖模型调用、Skill/Tool、Agent 编排、JSON 与流式输出、MCP、RAG、记忆、Guardrail、Trace、Eval 和多 Agent。沿用既有路线中的 LangChain / LangGraph 适配。

框架负责通用执行、编排和能力组合。业务方提供业务 Skill/Tool、声明型 Agent、配置、页面和外部资源实现，kivora-demo 作为接入示例。完成交付时应能从 npm 包公开入口使用框架能力。

## 稳定面（合同）

- `serverStart()` / `frontendBuild()` 不变
- `POST /api/ai/agent/run` → `{ runId, output, steps }`，字段名锁死
- 流式端点的 `done` 事件与 JSON 端点同构
- `/api/ai/*` 走登录 + 验签，不进白名单
- 登录沿用业务仓已有的全局登录 Guard，验签沿用框架 ApiSignGuard
- 前端全部在 kivora-demo，页面走已有的 custom 扩展位，框架不新增 `moduleType`
- Trace、记忆、checkpoint 和向量索引等持久数据经 Store 接口访问，具体实现与路径由业务方注入
- 模型接入保留 OpenAI 兼容 Provider 和自定义 LlmProvider 的扩展方式，选型由业务配置决定
- 编排方式、MCP 或多 Agent 的扩展沿用统一结果和步骤合同，Chat / Trace 页面保持兼容
- Eval 通过框架库能力运行，demo 的 `npm run eval` 与 Eval 页使用同一份报告，框架无 `/api/ai/eval`
