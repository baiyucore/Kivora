export interface GuardrailResult {
  allowed: boolean;
  rule: string;
  reason?: string;
}
export interface GuardrailProvider {
  check(
    phase: "input" | "output",
    value: unknown,
    context: unknown,
  ): Promise<GuardrailResult>;
}

export interface GuardrailRuleSet {
  blockedkeywords?: string[];
  blockedpatterns?: string[];
}
export interface GuardrailCheckResult {
  safe: boolean;
  reason?: string;
}
