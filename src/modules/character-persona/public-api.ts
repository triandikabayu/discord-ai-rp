import type { CharacterPersona } from "./domain/entities/character-persona.ts";
import type {
  CharacterListView,
  CharacterSummary,
  CharacterTagCandidate,
  CreateCharacterInput,
  CreateCharacterOutput,
  UpdateCharacterInput,
} from "./application/dtos.ts";
import type { Result } from "../../shared-kernel/result.ts";

export interface ICharacterPersonaPublicApi {
  createCharacter(input: CreateCharacterInput): Promise<Result<CreateCharacterOutput, string>>;
  updateCharacter(input: UpdateCharacterInput): Promise<Result<void, string>>;
  listByOwner(guildId: string, ownerId: string): Promise<CharacterListView[]>;
  findByName(guildId: string, ownerId: string, displayName: string): Promise<CharacterSummary | null>;
  listTagCandidates(guildId: string, ownerId: string): Promise<CharacterTagCandidate[]>;
  getSummary(guildId: string, characterId: string): Promise<CharacterSummary | null>;
}
