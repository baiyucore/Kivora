import { Controller, Get, Param, Query } from '@nestjs/common';
import nunjucks from 'nunjucks';
import path from 'path';
import { ConfigService } from '../../config/config.service';
import { LoggerProvider } from '../../extend/logger.provider';

const viewEnv = nunjucks.configure(path.resolve(process.cwd(), 'app/public'), {
  noCache: true,
  trimBlocks: true,
});

@Controller('view')
export class ViewController {
  constructor(
    private readonly configService: ConfigService,
    private readonly loggerProvider: LoggerProvider,
  ) {}

  /**
   * /view/:page 以及 /view/:page/... 都渲染 entry.{page}.tpl。
   * 第一段之后的路径留给前端路由。
   */
  @Get([':page', ':page/{*path}'])
  renderPage(
    @Param('page') page: string,
    @Param() params: Record<string, unknown>,
    @Query() query: Record<string, unknown>,
  ): string {
    this.loggerProvider.logger.info(`[ViewController] query: ${JSON.stringify(query)}`);
    this.loggerProvider.logger.info(`[ViewController] params: ${JSON.stringify(params)}`);

    return viewEnv.render(`dist/entry.${page}.tpl`, {
      projKey: query.proj_key,
      name: this.configService.get('name'),
      env: process.env._ENV ?? 'local',
      options: JSON.stringify(this.configService.getBootstrapOptions()),
    });
  }
}
