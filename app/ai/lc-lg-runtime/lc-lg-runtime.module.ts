import { Module } from '@nestjs/common';
import { AgentModule } from '../agent/agent.module';
import { SkillModule } from '../skill/skill.module';
import { ToolModule } from '../tool/tool.module';
import { LlmModule } from '../llm/llm.module';
import { RuntimeModule } from '../runtime/runtime.module';
import { ExecutorService } from '../runtime/executor.service';
import { LangChainPlannerService } from './langchain/langchian-planner.service';
import { LangGraphOrchestratorService } from './langgraph/langgraph-orchestrator.service';

@Module({
  imports: [AgentModule, SkillModule, ToolModule, LlmModule, RuntimeModule],
  providers: [LangChainPlannerService, LangGraphOrchestratorService, ExecutorService],
  exports: [LangGraphOrchestratorService],
})
export class LcLgRuntimeModule {}
