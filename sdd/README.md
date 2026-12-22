# SDD · spec → plan → tasks

每个 Part 在 `sdd/` 下放三份文档。

    spec   最终目标 · 要明确的特殊稳定面 · 不动哪些地方
    plan   从目标出发 · 分层、职责与层间关系
    tasks  按分层拆任务 · 每条写最终产出与约束

执行时直接在 Prompt 里引用三份文档和要做的任务，例如「参考 `sdd/part3-agent/` 下的 `spec.md`、`plan.md`、`tasks.md`，实现 T2」。详细实现和验收随任务展开。当前阶段需要补充必要信息时，先暂停等待回复。

| Part | 目录 |
|------|------|
| Vite | part1-vite/ |
| Nest | part2-nest/ |
| Agent | part3-agent/ |

真源在本仓库。vibe 和 spec 打架，听这些 Markdown。
