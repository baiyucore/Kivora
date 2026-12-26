import { RagModule } from '../rag/rag.module';
import { Module } from '@nestjs/common';
import { SkillModule } from '../skill/skill.module';
import { ToolRegistryService } from './tool-registry.service';
import { ExecutorService } from './executor.service';

@Module({
  imports: [RagModule, SkillModule],
  providers: [ToolRegistryService, ExecutorService],
  exports: [ToolRegistryService, ExecutorService],
})
export class ToolModule {}
