import { eq, and, isNull, desc, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { CharacterPersona } from "../../../domain/entities/character-persona.ts";
import { ProxyTag } from "../../../domain/value-objects/proxy-tag.ts";
import type { ICharacterPersonaRepository } from "../../../domain/repositories/character-persona.repository.ts";
import { characterPersonas, type CharacterPersonaRow } from "../schemas/persona.schema.ts";

type Db = NodePgDatabase<Record<string, never>>;

const toDomain = (row: CharacterPersonaRow): CharacterPersona | null => {
  const tags: ProxyTag[] = [];
  for (const pattern of row.proxyTags) {
    const tag = ProxyTag.create(pattern);
    if (tag.ok) tags.push(tag.value);
  }
  const persona = CharacterPersona.create({
    id: row.id,
    guildId: row.guildId,
    ownerId: row.ownerId,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    bio: row.bio,
    tags,
    version: row.version,
  });
  return persona.ok ? persona.value : null;
};

const toPersistence = (persona: CharacterPersona) => ({
  id: persona.id,
  guildId: persona.guildId,
  ownerId: persona.ownerId,
  displayName: persona.displayName,
  avatarUrl: persona.avatarUrl,
  bio: persona.bio,
  proxyTags: persona.tags.map((t) => ({ prefix: t.prefix, suffix: t.suffix })),
  updatedAt: new Date(),
  version: persona.version,
});

export class DrizzleCharacterPersonaRepository implements ICharacterPersonaRepository {
  constructor(private readonly db: Db) {}

  async save(persona: CharacterPersona): Promise<void> {
    const row = toPersistence(persona);
    await this.db
      .insert(characterPersonas)
      .values(row)
      .onConflictDoUpdate({ target: characterPersonas.id, set: row });
  }

  async findById(guildId: string, characterId: string): Promise<CharacterPersona | null> {
    const rows = await this.db
      .select()
      .from(characterPersonas)
      .where(and(eq(characterPersonas.id, characterId), eq(characterPersonas.guildId, guildId), isNull(characterPersonas.deletedAt)))
      .limit(1);
    return rows[0] ? toDomain(rows[0]) : null;
  }

  async findByOwner(guildId: string, ownerId: string): Promise<CharacterPersona[]> {
    const rows = await this.db
      .select()
      .from(characterPersonas)
      .where(and(eq(characterPersonas.guildId, guildId), eq(characterPersonas.ownerId, ownerId), isNull(characterPersonas.deletedAt)))
      .orderBy(desc(characterPersonas.createdAt));
    return rows.map(toDomain).filter((p): p is CharacterPersona => p !== null);
  }

  async findByName(guildId: string, ownerId: string, displayName: string): Promise<CharacterPersona | null> {
    const rows = await this.db
      .select()
      .from(characterPersonas)
      .where(
        and(
          eq(characterPersonas.guildId, guildId),
          eq(characterPersonas.ownerId, ownerId),
          sql`lower(${characterPersonas.displayName}) = lower(${displayName})`,
          isNull(characterPersonas.deletedAt),
        ),
      )
      .limit(1);
    return rows[0] ? toDomain(rows[0]) : null;
  }

  async softDelete(guildId: string, characterId: string): Promise<void> {
    await this.db
      .update(characterPersonas)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(characterPersonas.id, characterId), eq(characterPersonas.guildId, guildId)));
  }
}
