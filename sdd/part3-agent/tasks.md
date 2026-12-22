# Part3 tasks · Agent Runtime Harness

> 依据 [spec.md](./spec.md) 和 [plan.md](./plan.md)，沿用已确定的十四条路线。每条列出最终产出与约束，详细实现和验收随对应任务展开。

| 任务 | 完成标准 |
|------|----------|
| T1 目录骨架 | 十三层目录与公共接口骨架、npm 公共导出和类型声明；npm run build 通过，demo build:modules 产出 dist/skills/*.js；复用现有 Nest / Vite 结构，骨架不代表全部功能已实现 |
| T2 LLM 通路 | curl /api/ai/chat 有回复；curl -N chat/stream 逐字吐出；改 ai.llm.default 一行换厂商仍通；demo 自写 Provider 注册跑通 |
| T3 首个 Skill | Skill 编译产物扫描与注册、首个 project-query 业务技能；启动日志列出技能，查询返回数据库真实项目；查询逻辑与数据库资源留在 demo |
| T4 Tool + Agent 扫描 | 业务 Tool 接入、Agent 扫描与目录接口；/api/ai/tool/list 与 agent/list 返回注册表；Agent 保持纯声明，执行循环归框架 |
| T5 Orchestrator | POST /api/ai/agent/run 返回 runId+output+steps；steps 可见 skill 调用与轮次 |
| T6 流式协议 · Chat 组件 | agent-chat 逐字渲染；tool-call-card 渲染 step；打 /agent/run/stream 端到端通 |
| T7 Chat 页 · Trace 页 | demo 的 Agent 实验室与 Trace 回放页；dashboard 可对话，复制 runId 可回放；框架零改动，页面使用既有 custom 扩展位 |
| T8 MCP 客户端 | demo config 声明 server；Chat steps 出现外部进程 tool，形态同内置 Skill |
| T9 RAG 检索 | 框架 Embedding 能力及完整摄取、切分、索引、检索组合；fixture 灌库后回答带出处，steps 显示命中片段；修改 ai.rag.chunk 后重灌，切分粒度随配置变化，向量索引经 Store |
| T10 Thread · Checkpoint | 框架 Memory 上下文管理、Thread 与 Checkpoint 恢复；可回答上下文追问，重启后同 threadId 上下文仍在；持久化经业务方注入的 Store |
| T11 Guardrail · Eval | 危险输入被拦且 Trace 可见；npm run eval 跑出 pass/fail，eval 页看同一份报告；框架无 /api/ai/eval |
| T12 LangChain · LangGraph | steps 含 planner=langchain 或 node=plan\|execute\|observe；Chat/Trace 页不改 |
| T13 Multi-Agent | 复合任务 steps 可见委派链路；Chat 可见跨 agent 协同 |
| T14 Part3 复盘 | 完整 walkthrough、接入说明和 npm 可交付产物；覆盖流式/MCP/RAG/记忆/Guardrail/Trace/Eval/第三方编排/多 Agent；落实无状态边界和外部项目安装使用能力 |

## 共同约束

- 当前任务继承 spec 的稳定面和禁止项。所有 AI HTTP 端点复用既有登录与验签，运行接口保留 runId / output / steps，流式 done 与 JSON 成功结果同构。
- 框架提供通用服务与编排。业务定义、配置、页面和持久化资源在业务仓，Trace、记忆与向量索引经 Store。LangChain / LangGraph 和多 Agent 复用统一结果及步骤协议。
- T5 / T6 提供 T7 所需的 Trace 保存与读取能力，使增加页面时可以保持框架零改动。
- 现有代码已包含部分目标能力。推进任务时核对已有实现与预期产出，保留可复用部分，并处理 plan 中列出的相关差异。

任务表描述规划中的交付目标，本轮文档整理未逐条验证功能完成情况。仅依据文件存在不能记录任务完成。
