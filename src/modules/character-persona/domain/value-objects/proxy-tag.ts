import { err, ok, type Result } from "../../../../shared-kernel/result.ts";

export type ProxyTagPattern = { prefix: string | null; suffix: string | null };

const PLACEHOLDER = "text";

export class ProxyTag {
  private constructor(
    readonly prefix: string | null,
    readonly suffix: string | null,
  ) {}

  static create(pattern: ProxyTagPattern): Result<ProxyTag, string> {
    const prefix = pattern.prefix ?? null;
    const suffix = pattern.suffix ?? null;
    if (!prefix?.trim() && !suffix?.trim()) return err("Proxy tag needs a prefix or a suffix");
    return ok(new ProxyTag(prefix, suffix));
  }

  static fromUserInput(raw: string): Result<ProxyTag, string> {
    const input = raw.trim();
    if (!input) return err("Proxy tag cannot be empty");
    const idx = input.toLowerCase().indexOf(PLACEHOLDER);
    if (idx >= 0) {
      return ProxyTag.create({
        prefix: input.slice(0, idx) || null,
        suffix: input.slice(idx + PLACEHOLDER.length) || null,
      });
    }
    return ProxyTag.create({ prefix: `${input} `, suffix: null });
  }

  specificity(): number {
    return (this.prefix?.length ?? 0) + (this.suffix?.length ?? 0);
  }

  matches(content: string): boolean {
    const trimmed = content.trim();
    if (this.prefix && !trimmed.toLowerCase().startsWith(this.prefix.toLowerCase())) {
      return false;
    }
    if (this.suffix && !trimmed.toLowerCase().endsWith(this.suffix.toLowerCase())) {
      return false;
    }
    const payload = this.stripTags(trimmed);
    return payload.trim().length > 0;
  }

  stripTags(content: string): string {
    let out = content.trim();
    if (this.prefix && out.toLowerCase().startsWith(this.prefix.toLowerCase())) {
      out = out.slice(this.prefix.length);
    }
    if (this.suffix && out.toLowerCase().endsWith(this.suffix.toLowerCase())) {
      out = out.slice(0, out.length - this.suffix.length);
    }
    return out.trim();
  }
}
