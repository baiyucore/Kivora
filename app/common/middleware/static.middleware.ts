import { INestApplication } from '@nestjs/common';
import express from 'express';
import path from 'path';

interface HttpApp {
  use(handler: express.RequestHandler): void;
}

const staticOptions = { fallthrough: true, redirect: false };

/**
 * 对照原先 koa-static 的两行。
 * 找不到文件就 next()。给 Nest 中间件和 express.use 共用，保证通配路由之前先找静态文件。
 */
export function staticAssetHandlers(): express.RequestHandler[] {
  return [
    express.static(path.resolve(__dirname, '../../../app/public'), staticOptions),
    express.static(path.resolve(process.cwd(), 'app/public'), staticOptions),
  ];
}

export function applyStaticAssets(app: INestApplication): void {
  const httpApp = app.getHttpAdapter().getInstance() as HttpApp;
  for (const handler of staticAssetHandlers()) {
    httpApp.use(handler);
  }
}
