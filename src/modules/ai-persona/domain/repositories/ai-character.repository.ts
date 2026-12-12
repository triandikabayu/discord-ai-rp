import type { AiCharacterPersona } from "../entities/ai-character-persona.ts";

export interface IAiCharacterRepository {
  saveWithLore(
    character: AiCharacterPersona,
    loreChunks: { chunkText: string; sourceUrl: string | null; embedding: number[] }[],
  ): Promise<void>;
  findById(guildId: string, aiCharacterId: string): Promise<AiCharacterPersona | null>;
  findByName(guildId: string, name: string): Promise<AiCharacterPersona | null>;
  addLore(
    aiCharacterId: string,
    loreChunks: { chunkText: string; sourceUrl: string | null; embedding: number[] }[],
  ): Promise<void>;
  listActiveInSession(guildId: string, sessionKey: string): Promise<AiCharacterPersona[]>;
  bindSession(
    guildId: string,
    sessionKey: string,
    aiCharacterId: string,
    mode: "PASSIVE" | "ACTIVE",
  ): Promise<void>;
  unbindSession(guildId: string, sessionKey: string, aiCharacterId?: string): Promise<void>;
  findBinding(guildId: string, sessionKey: string, aiCharacterId: string): Promise<{ mode: "PASSIVE" | "ACTIVE" } | null>;
}
