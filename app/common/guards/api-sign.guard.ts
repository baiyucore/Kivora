import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
} from '@nestjs/common';
import md5 from 'md5';
import { ConfigService } from '../../config/config.service';

const SIGN_KEY = 'klx05hb3n1c9ujp8uhxbs2ikkiowp212';
const SIGN_TTL_MS = 600000;

interface SignRequest {
  path?: string;
  headers: Record<string, string | string[] | undefined>;
}

/**
 * 对照 app/middleware/api-sign-verify.js。
 * 白名单和 /api 以外的路径直接放行。失败时 HTTP 200 + code 445。
 */
@Injectable()
export class ApiSignGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<SignRequest>();
    const path = request.path ?? '';

    const whiteList = this.configService.get('apiSignVerify.whiteList');
    if (Array.isArray(whiteList) && whiteList.includes(path)) {
      return true;
    }

    if (path.indexOf('/api') < 0) {
      return true;
    }

    const sSign = readHeader(request.headers['s_sign']);
    const st = readHeader(request.headers['s_t']);
    const signature = md5(`${SIGN_KEY}_${st}`).toLowerCase();

    if (!sSign || !st || signature !== sSign.toLowerCase() || Date.now() - Number(st) > SIGN_TTL_MS) {
      throw new HttpException({
        success: false,
        message: 'signature not correct or api timeout!!',
        code: 445,
      }, 200);
    }

    return true;
  }
}

function readHeader(value: string | string[] | undefined): string {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    return value[0];
  }
  return '';
}
