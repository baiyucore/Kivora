import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import { ConfigService } from '../../config/config.service';

interface HttpServerResponse {
  headersSent: boolean;
  status(code: number): this;
  json(body: unknown): void;
  redirect(code: number, url: string): void;
}

/**
 * 对照 app/middleware/error-handler.js。
 * 只接没人处理的抛错。Controller 的 success / fail 是正常 return，不会进这里。
 * HttpException 原样写出。Koa 里未匹配路由不进 error-handler；
 * Nest 的 NotFoundException 同样保持 404，不收成 50000。
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly configService: ConfigService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<HttpServerResponse>();
    if (response.headersSent) {
      return;
    }
    const message = this.exceptionMessage(exception);

    if (message && message.indexOf('template not found') > -1) {
      response.redirect(302, `${this.configService.get('homePage')}`);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      response.status(status).json(
        typeof body === 'object' && body !== null
          ? body
          : { statusCode: status, message: body },
      );
      return;
    }

    response.status(200).json({
      succes: false,
      code: 50000,
      message: '网络异常 请稍后重试',
    });
  }

  private exceptionMessage(exception: unknown): string {
    if (exception instanceof Error) {
      return exception.message;
    }
    if (typeof exception === 'object' && exception !== null && 'message' in exception) {
      const message = (exception as { message: unknown }).message;
      return typeof message === 'string' ? message : '';
    }
    return '';
  }
}
