import type { ProxyTag } from "../../../character-persona/domain/value-objects/proxy-tag.ts";

const DEFAULT_OOC_PREFIXES = ["//", "(("] as const;

export const isOoc = (content: string, oocPrefixes: readonly string[] = DEFAULT_OOC_PREFIXES): boolean => {
  const trimmed = content.trim();
  if (!trimmed) return true;
  for (const prefix of oocPrefixes) {
    if (prefix === "((") {
      if (trimmed.startsWith("((") && trimmed.endsWith("))")) return true;
      continue;
    }
    if (trimmed.startsWith(prefix)) return true;
  }
  return false;
};

export type TagCandidate = { characterId: string; tag: ProxyTag };

export class ProxyTagMatcherService {
  match(content: string, candidates: readonly TagCandidate[]): TagCandidate | null {
    const sorted = [...candidates].sort((a, b) => b.tag.specificity() - a.tag.specificity());
    for (const candidate of sorted) {
      if (candidate.tag.matches(content)) return candidate;
    }
    return null;
  }
}
