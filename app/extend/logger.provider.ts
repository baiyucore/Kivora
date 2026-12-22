import { Injectable } from '@nestjs/common';
import * as log4js from 'log4js';

/**
 * 对照 app/extend/logger.js。
 * 本地（_ENV=local）打到控制台，其余落盘。本步只注册，业务下集再注入使用。
 */
@Injectable()
export class LoggerProvider {
  readonly logger: Console | log4js.Logger;

  constructor() {
    if (process.env._ENV === 'local') {
      this.logger = console;
    } else {
      log4js.configure({
        appenders: {
          console: {
            type: 'console',
          },
          dateFile: {
            type: 'dateFile',
            filename: './logs/application.log',
            pattern: '.yyyy-MM-dd',
          },
        },
        categories: {
          default: {
            appenders: ['console', 'dateFile'],
            level: 'trace',
          },
        },
      });
      this.logger = log4js.getLogger();
    }
  }
}
