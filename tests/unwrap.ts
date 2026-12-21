import type { Result } from "../src/shared-kernel/result.ts";

export function unwrap<T>(result: Result<T, string>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}
