import { HttpException, ValidationPipe } from '@nestjs/common';
import { ValidationError } from 'class-validator';

/**
 * 对照 app/middleware/api-params-verify.js。
 * query 和 body 共用这一份配置。
 * project 以外的 API 迁移时沿用现有 DTO 写法：class，不要 interface；
 * @Query() / @Body() 接这个 class。必填字符串 @IsString() + @IsNotEmpty()，可选 @IsOptional()。
 * 失败保持 HTTP 200 + { success: false, message, code: 442 }。
 */
export class ApiParamsValidationPipe extends ValidationPipe {
  constructor() {
    super({
      whitelist: true,
      transform: true,
      exceptionFactory: (errors: ValidationError[]) => new HttpException({
        success: false,
        message: `request validate fail: ${formatValidationErrors(errors).join(', ')}`,
        code: 442,
      }, 200),
    });
  }
}

function formatValidationErrors(errors: ValidationError[], dataPath = 'data'): string[] {
  return errors.flatMap((error) => {
    const propertyPath = `${dataPath}.${error.property}`;
    const constraints = error.constraints ?? {};
    const keys = Object.keys(constraints);
    const missing = error.value === undefined || error.value === null;
    const lines: string[] = [];

    if (missing && keys.length > 0) {
      lines.push(`${dataPath} should have required property '${error.property}'`);
    } else {
      if (keys.includes('isString')) {
        lines.push(`${propertyPath} should be string`);
      }
      if (keys.includes('isNumber') || keys.includes('isInt')) {
        lines.push(`${propertyPath} should be number`);
      }
      for (const key of keys) {
        if (key === 'isString' || key === 'isNumber' || key === 'isInt') {
          continue;
        }
        const text = constraints[key];
        if (text) {
          lines.push(text);
        }
      }
    }

    if (error.children?.length) {
      lines.push(...formatValidationErrors(error.children, propertyPath));
    }
    return lines;
  });
}
