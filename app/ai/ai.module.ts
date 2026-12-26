import { Module } from '@nestjs/common';
import { RagModule } from './rag/rag.module';
import { McpModule } from './mcp/mcp.module';
import { AiController } from './ai.controller';
import { AiAuthGuard } from './auth/ai-auth.guard';
import { SkillModule } from './skill/skill.module';
import { ToolModule } from './tool/tool.module';
import { AgentModule } from './agent/agent.module';
import { TraceController } from './trace/trace.controller';
import { StoreModule } from './store/store.module';
import { RuntimeModule } from './runtime/runtime.module';

@Module({
  imports: [RagModule, SkillModule, AgentModule, StoreModule, ToolModule, McpModule, RuntimeModule],
  controllers: [AiController, TraceController],
  providers: [
    AiAuthGuard,
  ],
  exports: [
    RagModule,
    SkillModule,
    AgentModule,
    ToolModule,
    StoreModule,
    RuntimeModule,
  ],
})
export class AiModule {}
