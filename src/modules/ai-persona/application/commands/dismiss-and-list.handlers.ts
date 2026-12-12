import { ok, type Result } from "../../../../shared-kernel/result.ts";
import type { IAiCharacterRepository } from "../../domain/repositories/ai-character.repository.ts";
import type { SessionCharacterView } from "../dtos.ts";

export class DismissCharacterHandler {
  constructor(private readonly repo: IAiCharacterRepository) {}

  async execute(guildId: string, sessionKey: string, aiCharacterId?: string): Promise<Result<number, string>> {
    await this.repo.unbindSession(guildId, sessionKey, aiCharacterId);
    return ok(0);
  }
}

export class ListActiveSessionCharactersHandler {
  constructor(private readonly repo: IAiCharacterRepository) {}

  async execute(guildId: string, sessionKey: string): Promise<SessionCharacterView[]> {
    const characters = await this.repo.listActiveInSession(guildId, sessionKey);
    const views: SessionCharacterView[] = [];
    for (const character of characters) {
      const binding = await this.repo.findBinding(guildId, sessionKey, character.id);
      views.push({
        aiCharacterId: character.id,
        name: character.name,
        mode: binding?.mode ?? "PASSIVE",
        loreChunkCount: character.loreChunkCount,
      });
    }
    return views;
  }
}
