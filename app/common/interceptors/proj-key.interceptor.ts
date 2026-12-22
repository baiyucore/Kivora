import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';

interface ProjRequest {
  path?: string;
  url?: string;
  headers: {
    proj_key?: string | string[];
  };
  projKey?: string;
}

/**
 * 对照 app/middleware/project-handler.js。
 * 只处理路径里带 /api/proj/ 的请求。缺 proj_key 时直接 446，不进后续处理。
 */
@Injectable()
export class ProjKeyInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<ProjRequest>();
    const path = request.path ?? request.url ?? '';

    if (path.indexOf('/api/proj/') < 0) {
      return next.handle();
    }

    const header = request.headers.proj_key;
    const projKey = Array.isArray(header) ? header[0] : header;

    if (!projKey) {
      throw new HttpException({
        success: false,
        message: 'proj_key not found',
        code: 446,
      }, 200);
    }

    request.projKey = projKey;
    return next.handle();
  }
}
