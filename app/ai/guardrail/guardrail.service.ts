import { Injectable } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import type { GuardrailCheckResult } from './guardrail.interface';
import { loadGuardrailConfig } from './internal/load-guardrail-config';

@Injectable()
export class GuardrailService {
  constructor(private readonly config: ConfigService) {}

  check(input: unknown): GuardrailCheckResult {
    const rules = loadGuardrailConfig(this.config);
    const value = typeof input === 'string' ? input : (JSON.stringify(input) ?? '');
    // Compile every pattern before checking so an invalid rule never silently bypasses protection.
    const patterns = (rules.blockedpatterns ?? []).map(pattern => new RegExp(pattern, 'i'));
    if ((rules.blockedkeywords ?? []).some(keyword => value.toLowerCase().includes(keyword.toLowerCase()))) {
      return { safe: false, reason: 'Input matched a blocked keyword' };
    }
    if (patterns.some(pattern => pattern.test(value))) {
      return { safe: false, reason: 'Input matched a blocked pattern' };
    }
    return { safe: true };
  }
}
