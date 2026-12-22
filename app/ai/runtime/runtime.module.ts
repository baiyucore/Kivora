import { Module } from '@nestjs/common';
import { AgentModule } from '../agent/agent.module';
import { SkillModule } from '../skill/skill.module';
import { ToolModule } from '../tool/tool.module';
import { LlmModule } from '../llm/llm.module';
import { StoreModule } from '../store/store.module';
import { TraceService } from '../trace/trace.service';
import { ThreadService } from '../memory/thread.service';
import { CheckpointService } from '../memory/checkpoint.service';
import { GuardrailService } from '../guardrail/guardrail.service';
import { PlannerService } from './planner.service';
import { ExecutorService } from './executor.service';
import { OrchestratorService } from './orchestrator.service';

@Module({
  imports: [AgentModule, SkillModule, ToolModule, LlmModule, StoreModule],
  providers: [TraceService, ThreadService, CheckpointService, GuardrailService, PlannerService, ExecutorService, OrchestratorService],
  exports: [TraceService, ThreadService, CheckpointService, GuardrailService, PlannerService, ExecutorService, OrchestratorService],
})
export class RuntimeModule {}
