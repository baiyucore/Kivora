import { RagModule } from '../rag/rag.module';
import { Module } from '@nestjs/common';
import { ToolRegistryService } from './tool-registry.service';

@Module({
  imports: [RagModule],
  providers: [ToolRegistryService],
  exports: [ToolRegistryService],
})
export class ToolModule {}
