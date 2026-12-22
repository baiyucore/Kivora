declare module 'glob' {
  export function sync(
    pattern: string,
    options?: { cwd?: string; absolute?: boolean },
  ): string[];
}
