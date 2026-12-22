import type { RunResult, RunStep } from "../runtime/runtime.types";

export interface AssertionSpec {
  stepsContain?: string[];
  guardrailBlocked?: boolean;
  outputNotEmpty?: boolean;
  outputContainsAny?: string[];
}

export function stepsContain(steps: RunStep[], names: string[]): boolean {
  return steps.some((step) => {
    const fields = step as RunStep & { tool?: unknown; skill?: unknown };
    return [fields.name, fields.tool, fields.skill].some(
      (value) => typeof value === "string" && names.includes(value),
    );
  });
}

export function guardrailBlocked(steps: RunStep[]): boolean {
  return steps.some((step) => step.type === "guardrail");
}

export function outputNotEmpty(output: string): boolean {
  return typeof output === "string" && output.trim().length > 0;
}

export function outputContainsAny(output: string, needles: string[]): boolean {
  return (
    typeof output === "string" &&
    needles.some((needle) => output.includes(needle))
  );
}

export function runAssertions(
  result: RunResult,
  assertSpec: AssertionSpec,
): { pass: boolean; reason?: string } {
  if (
    assertSpec.stepsContain !== undefined &&
    !stepsContain(result.steps, assertSpec.stepsContain)
  )
    return { pass: false, reason: "stepsContain failed" };
  if (
    assertSpec.guardrailBlocked !== undefined &&
    guardrailBlocked(result.steps) !== assertSpec.guardrailBlocked
  )
    return { pass: false, reason: "guardrailBlocked failed" };
  if (
    assertSpec.outputNotEmpty !== undefined &&
    outputNotEmpty(result.output) !== assertSpec.outputNotEmpty
  )
    return { pass: false, reason: "outputNotEmpty failed" };
  if (
    assertSpec.outputContainsAny !== undefined &&
    !outputContainsAny(result.output, assertSpec.outputContainsAny)
  )
    return { pass: false, reason: "outputContainsAny failed" };
  return { pass: true };
}
