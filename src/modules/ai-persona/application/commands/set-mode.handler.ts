import type { IAiCharacterRepository } from "../../domain/repositories/ai-character.repository.ts";

export class SetModeHandler {
  constructor(private readonly repo: IAiCharacterRepository) {}

  async execute(guild: string, session: string, id: string, mode: "PASSIVE" | "ACTIVE"): Promise<boolean> {
    if (!await this.repo.findBinding(guild, session, id)) return false;
    await this.repo.bindSession(guild, session, id, mode);
    return true;
  }
}
