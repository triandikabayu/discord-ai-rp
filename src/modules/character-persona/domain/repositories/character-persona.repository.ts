import type { CharacterPersona } from "../entities/character-persona.ts";

export type CharacterPersonaFilter = { guildId: string; ownerId: string };

export interface ICharacterPersonaRepository {
  save(persona: CharacterPersona): Promise<void>;
  findById(guildId: string, characterId: string): Promise<CharacterPersona | null>;
  findByOwner(guildId: string, ownerId: string): Promise<CharacterPersona[]>;
  findByName(guildId: string, ownerId: string, displayName: string): Promise<CharacterPersona | null>;
  softDelete(guildId: string, characterId: string): Promise<void>;
}
