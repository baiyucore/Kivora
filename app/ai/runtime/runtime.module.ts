import { Module } from '@nestjs/common';
import { AgentModule } from '../agent/agent.module';
import { SkillModule } from '../skill/skill.module';
import { ToolModule } from '../tool/tool.module';
import { StoreModule } from '../store/store.module';
import { TraceService } from '../trace/trace.service';
import { ThreadService } from '../memory/thread.service';
import { CheckpointService } from '../memory/checkpoint.service';
import { GuardrailService } from '../guardrail/guardrail.service';
import { LangChainPlannerService } from './langchain/langchian-planner.service';
import { LangGraphOrchestratorService } from './langgraph/langgraph-orchestrator.service';

@Module({
  imports: [AgentModule, SkillModule, ToolModule, StoreModule],
  providers: [TraceService, ThreadService, CheckpointService, GuardrailService, LangChainPlannerService, LangGraphOrchestratorService],
  exports: [TraceService, ThreadService, CheckpointService, GuardrailService, LangGraphOrchestratorService],
})
export class RuntimeModule {}
