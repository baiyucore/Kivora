import { Controller, Get, Res } from '@nestjs/common';
import { ConfigService } from '../config/config.service';

interface RedirectResponse {
  redirect(code: number, url: string): void;
}

@Controller()
export class FallbackController {
  constructor(private readonly configService: ConfigService) {}

  /**
   * 对照 kivora-core/loader/router.js 的 router.get('*')。
   * 必须在业务模块之后注册，否则 GET /api/proj/product/list 会被这里抢走。
   */
  @Get('*')
  fallback(@Res() response: RedirectResponse): void {
    const homePage = this.configService.get('homePage');
    const target = typeof homePage === 'string' && homePage ? homePage : '/';
    response.redirect(302, target);
  }
}
