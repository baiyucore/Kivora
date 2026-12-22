import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ApiSignGuard } from './common/guards/api-sign.guard';
import { ProjKeyInterceptor } from './common/interceptors/proj-key.interceptor';
import { ApiParamsValidationPipe } from './common/pipes/api-params-validation.pipe';
import { BootstrapOptions } from './config/bootstrap-options';
import { ConfigService } from './config/config.service';
import { KivoraModule } from './kivora.module';

export async function bootstrap(options: BootstrapOptions = {}) {
  const app = await NestFactory.create(AppModule.register(options));
  KivoraModule.configureStatic(app);
  const configService = app.get(ConfigService);
  app.useGlobalFilters(new AllExceptionsFilter(configService));
  app.useGlobalGuards(new ApiSignGuard(configService));
  app.useGlobalInterceptors(new ProjKeyInterceptor());
  app.useGlobalPipes(new ApiParamsValidationPipe());
  const port = process.env.PORT || 8080;
  const host = process.env.IP || '0.0.0.0';
  await app.listen(port, host);
  return app;
}
