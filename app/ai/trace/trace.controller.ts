import { BadRequestException, Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { AiAuthGuard } from '../auth/ai-auth.guard';
import { TraceService } from './trace.service';

@Controller('api/ai/trace')
@UseGuards(AiAuthGuard)
export class TraceController {
  constructor(private readonly trace: TraceService) {}

  @Get(':runId')
  async get(@Param('runId') runId: string) {
    if (!/^[a-zA-Z0-9_-]+$/.test(runId)) throw new BadRequestException('Invalid runId');
    const record = await this.trace.get(runId);
    if (!record) throw new NotFoundException('Trace not found');
    return record;
  }
}
