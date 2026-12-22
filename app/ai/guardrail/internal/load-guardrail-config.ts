import type { ConfigService } from '../../../config/config.service';
import type { GuardrailRuleSet } from '../guardrail.interface';

export function loadGuardrailConfig(config: ConfigService): GuardrailRuleSet {
  const rules = (config.get('ai.guardrail') ?? {}) as GuardrailRuleSet;
  if (!rules || typeof rules !== 'object' || Array.isArray(rules)) {
    throw new Error('Invalid guardrail configuration');
  }
  for (const value of [rules.blockedkeywords, rules.blockedpatterns]) {
    if (value !== undefined && (!Array.isArray(value) || value.some(item => typeof item !== 'string' || !item))) {
      throw new Error('Invalid guardrail rules');
    }
  }
  return rules;
}
