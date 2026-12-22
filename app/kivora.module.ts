import {
  DynamicModule,
  INestApplication,
  MiddlewareConsumer,
  Module,
  NestModule,
  Type,
} from '@nestjs/common';
import { createRequire } from 'module';
import fs from 'fs';
import { sync as globSync } from 'glob';
import path from 'path';
import { applyStaticAssets, staticAssetHandlers } from './common/middleware/static.middleware';
import { ExtendModule } from './extend/extend.module';
import { FallbackModule } from './fallback/fallback.module';
import { ProjectModule } from './modules/project/project.module';
import { ViewModule } from './modules/view/view.module';
import { AiModule } from './ai/ai.module';

const runtimeRequire = createRequire(__filename);

/**
 * 只扫业务仓编译产物 dist/modules，不扫框架 app/modules。
 * 顺序固定：Extend / Project / View / 扫到的模块 / Fallback。
 */
function loadBusinessModules(): Type[] {
  const modulesDir = path.resolve(process.cwd(), 'dist/modules');
  if (!fs.existsSync(modulesDir)) {
    return [];
  }

  const files = globSync('**/*.module.js', {
    cwd: modulesDir,
    absolute: true,
  }).sort();

  const modules: Type[] = [];
  for (const file of files) {
    const exported = runtimeRequire(file) as Record<string, unknown>;
    for (const [key, value] of Object.entries(exported)) {
      if ((key === 'default' || key.endsWith('Module')) && typeof value === 'function') {
        modules.push(value as Type);
      }
    }
  }
  return modules;
}

function moduleImports(): Array<Type | DynamicModule> {
  return [
    ExtendModule,
    ProjectModule,
    ViewModule,
    AiModule,
    ...loadBusinessModules(),
    FallbackModule,
  ];
}

@Module({
  imports: moduleImports(),
})
export class KivoraModule implements NestModule {
  static register(): DynamicModule {
    return {
      module: KivoraModule,
      imports: moduleImports(),
    };
  }

  /**
   * 静态文件要先于 @Get('*')。否则未匹配的 GET 会被 Fallback 收成 302，页面资源进不去。
   */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(...staticAssetHandlers()).forRoutes('*');
  }

  static configureStatic(app: INestApplication): void {
    applyStaticAssets(app);
  }
}
