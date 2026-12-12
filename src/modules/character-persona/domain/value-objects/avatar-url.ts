import { err, ok, type Result } from "../../../../shared-kernel/result.ts";

export class AvatarUrl {
  private constructor(readonly value: string) {}

  static create(raw: string): Result<AvatarUrl, string> {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return err(`Invalid avatar url: ${raw}`);
    }
    if (url.protocol !== "https:") return err("Avatar url must use https");
    return ok(new AvatarUrl(url.toString()));
  }
}
