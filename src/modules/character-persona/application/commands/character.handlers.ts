import { err, ok, type Result } from "../../../../shared-kernel/result.ts";
import { CharacterPersona } from "../../domain/entities/character-persona.ts";
import type { ICharacterPersonaRepository } from "../../domain/repositories/character-persona.repository.ts";
import { ProxyTag } from "../../domain/value-objects/proxy-tag.ts";
import { AvatarUrl } from "../../domain/value-objects/avatar-url.ts";
import type {
  CharacterListView,
  CreateCharacterInput,
  CreateCharacterOutput,
  UpdateCharacterInput,
} from "../dtos.ts";
import { randomUUID } from "node:crypto";

export class CreateCharacterHandler {
  constructor(private readonly repo: ICharacterPersonaRepository) {}

  async execute(input: CreateCharacterInput): Promise<Result<CreateCharacterOutput, string>> {
    const existing = await this.repo.findByName(input.guildId, input.ownerId, input.displayName);
    if (existing) return err(`Karakter "${input.displayName}" sudah ada di server ini.`);

    const tag = ProxyTag.create(input.proxyTag);
    if (!tag.ok) return err(tag.error);
    if (input.avatarUrl) {
      const avatar = AvatarUrl.create(input.avatarUrl);
      if (!avatar.ok) return err(avatar.error);
    }

    const persona = CharacterPersona.create({
      id: randomUUID(),
      guildId: input.guildId,
      ownerId: input.ownerId,
      displayName: input.displayName,
      avatarUrl: input.avatarUrl ?? null,
      bio: input.bio,
      tags: [tag.value],
      version: 1,
    });
    if (!persona.ok) return err(persona.error);

    await this.repo.save(persona.value);
    return ok({ characterId: persona.value.id });
  }
}

export class UpdateCharacterHandler {
  constructor(private readonly repo: ICharacterPersonaRepository) {}

  async execute(input: UpdateCharacterInput): Promise<Result<void, string>> {
    const persona = await this.repo.findById(input.guildId, input.characterId);
    if (!persona || persona.ownerId !== input.ownerId) {
      return err("Karakter tidak ditemukan atau bukan milikmu.");
    }
    let tags = persona.tags;
    if (input.proxyTag) {
      const tag = ProxyTag.create(input.proxyTag);
      if (!tag.ok) return err(tag.error);
      tags = [tag.value];
    }
    if (input.avatarUrl) {
      const avatar = AvatarUrl.create(input.avatarUrl);
      if (!avatar.ok) return err(avatar.error);
    }
    const updated = CharacterPersona.create({
      id: persona.id,
      guildId: persona.guildId,
      ownerId: persona.ownerId,
      displayName: input.displayName ?? persona.displayName,
      avatarUrl: input.avatarUrl === undefined ? persona.avatarUrl : input.avatarUrl,
      bio: input.bio ?? persona.bio,
      tags: [...tags],
      version: persona.version + 1,
    });
    if (!updated.ok) return err(updated.error);
    await this.repo.save(updated.value);
    return ok(undefined);
  }
}

export class ListCharactersHandler {
  constructor(private readonly repo: ICharacterPersonaRepository) {}

  async execute(guildId: string, ownerId: string): Promise<CharacterListView[]> {
    const personas = await this.repo.findByOwner(guildId, ownerId);
    return personas.map((p) => ({
      characterId: p.id,
      displayName: p.displayName,
      avatarUrl: p.avatarUrl,
      bio: p.bio,
      tag: p.tags[0] ? { prefix: p.tags[0].prefix, suffix: p.tags[0].suffix } : null,
    }));
  }
}
