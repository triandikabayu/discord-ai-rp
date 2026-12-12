import type {
  CharacterListView,
  CharacterSummary,
  CharacterTagCandidate,
  CreateCharacterInput,
  CreateCharacterOutput,
  UpdateCharacterInput,
} from "./application/dtos.ts";
import type { ICharacterPersonaPublicApi } from "./public-api.ts";
import type { Result } from "../../shared-kernel/result.ts";
import { CreateCharacterHandler, ListCharactersHandler, UpdateCharacterHandler } from "./application/commands/character.handlers.ts";
import type { ICharacterPersonaRepository } from "./domain/repositories/character-persona.repository.ts";

export class CharacterPersonaPublicApi implements ICharacterPersonaPublicApi {
  private readonly createHandler: CreateCharacterHandler;
  private readonly updateHandler: UpdateCharacterHandler;
  private readonly listHandler: ListCharactersHandler;

  constructor(private readonly repo: ICharacterPersonaRepository) {
    this.createHandler = new CreateCharacterHandler(repo);
    this.updateHandler = new UpdateCharacterHandler(repo);
    this.listHandler = new ListCharactersHandler(repo);
  }

  createCharacter(input: CreateCharacterInput): Promise<Result<CreateCharacterOutput, string>> {
    return this.createHandler.execute(input);
  }

  updateCharacter(input: UpdateCharacterInput): Promise<Result<void, string>> {
    return this.updateHandler.execute(input);
  }

  listByOwner(guildId: string, ownerId: string): Promise<CharacterListView[]> {
    return this.listHandler.execute(guildId, ownerId);
  }

  async findByName(guildId: string, ownerId: string, displayName: string): Promise<CharacterSummary | null> {
    const persona = await this.repo.findByName(guildId, ownerId, displayName);
    if (!persona) return null;
    return { characterId: persona.id, displayName: persona.displayName, avatarUrl: persona.avatarUrl };
  }

  async listTagCandidates(guildId: string, ownerId: string): Promise<CharacterTagCandidate[]> {
    const personas = await this.repo.findByOwner(guildId, ownerId);
    const candidates: CharacterTagCandidate[] = [];
    for (const persona of personas) {
      for (const tag of persona.tags) {
        candidates.push({
          characterId: persona.id,
          displayName: persona.displayName,
          avatarUrl: persona.avatarUrl,
          tag: { prefix: tag.prefix, suffix: tag.suffix },
        });
      }
    }
    return candidates;
  }

  async getSummary(guildId: string, characterId: string): Promise<CharacterSummary | null> {
    const persona = await this.repo.findById(guildId, characterId);
    if (!persona) return null;
    return { characterId: persona.id, displayName: persona.displayName, avatarUrl: persona.avatarUrl };
  }
}
