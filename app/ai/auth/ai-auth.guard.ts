import { CanActivate, ExecutionContext, Inject, Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import md5 from 'md5';
import type { AiAuthRequest, AiAuthVerifier } from './auth.interface';

export const AI_AUTH_VERIFIER = Symbol.for('kivora.ai.auth.verifier');

@Injectable()
export class AiAuthGuard implements CanActivate {
  constructor(@Optional() @Inject(AI_AUTH_VERIFIER) private readonly verifier?: AiAuthVerifier) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AiAuthRequest>();
    const signature = request.headers.s_sign;
    const timestamp = request.headers.s_t;
    const time = typeof timestamp === 'string' ? Number(timestamp) : NaN;
    if (typeof signature !== 'string' || !Number.isFinite(time) || time > Date.now() || Date.now() - time > 600000 ||
        md5(`klx05hb3n1c9ujp8uhxbs2ikkiowp212_${timestamp}`).toLowerCase() !== signature.toLowerCase()) {
      throw new UnauthorizedException('Invalid request signature');
    }
    const identity = await this.verifier?.verify(request);
    if (!identity) throw new UnauthorizedException('AI authentication required');
    request.aiIdentity = identity;
    return true;
  }
}
