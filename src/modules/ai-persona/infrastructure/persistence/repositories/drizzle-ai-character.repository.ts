import { and, eq, isNull, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { AiCharacterPersona } from "../../../domain/entities/ai-character-persona.ts";
import { BehaviorProfile } from "../../../domain/value-objects/behavior-profile.ts";
import type { IAiCharacterRepository } from "../../../domain/repositories/ai-character.repository.ts";
import {
  aiCharacters,
  loreEmbeddings,
  sessionBindings,
  type AiCharacterRow,
} from "../schemas/ai-persona.schema.ts";

type Db = NodePgDatabase<Record<string, never>>;

const toDomain = (row: AiCharacterRow, loreChunkCount: number, mode?: string): AiCharacterPersona | null => {
  const profile = BehaviorProfile.create(row.behaviorProfile);
  if (!profile.ok) return null;
  const character = AiCharacterPersona.create({
    id: row.id,
    guildId: row.guildId,
    name: row.name,
    avatarUrl: row.avatarUrl,
    sourceUrl: row.sourceUrl,
    profile: profile.value,
    loreChunkCount,
    mode: mode === "ACTIVE" ? "ACTIVE" : "PASSIVE",
    version: row.version,
  });
  return character.ok ? character.value : null;
};

type LoreChunkInput = { chunkText: string; sourceUrl: string | null; embedding: number[] };

export class DrizzleAiCharacterRepository implements IAiCharacterRepository {
  private readonly activeCache = new Map<string, { expires: number; characters: AiCharacterPersona[] }>();
  private revision = 0;

  constructor(private readonly db: Db) {}

  private invalidate(session?: string): void {
    this.revision++;
    if (session) this.activeCache.delete(session);
    else this.activeCache.clear();
  }

  async saveWithLore(character: AiCharacterPersona, loreChunks: LoreChunkInput[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .insert(aiCharacters)
        .values({
          id: character.id,
          guildId: character.guildId,
          name: character.name,
          avatarUrl: character.avatarUrl,
          sourceUrl: character.sourceUrl,
          behaviorProfile: character.profile.toJSON(),
          version: character.version,
        })
        .onConflictDoUpdate({
          target: aiCharacters.id,
          set: {
            name: character.name,
            avatarUrl: character.avatarUrl,
            behaviorProfile: character.profile.toJSON(),
            updatedAt: new Date(),
            version: character.version,
          },
        });
      if (loreChunks.length > 0) {
        await tx.insert(loreEmbeddings).values(
          loreChunks.map((chunk) => ({
            id: randomUUID(),
            guildId: character.guildId,
            aiCharacterId: character.id,
            chunkText: chunk.chunkText,
            sourceUrl: chunk.sourceUrl,
            embedding: chunk.embedding,
          })),
        );
      }
    });
    this.invalidate();
  }

  private async hydrate(rows: AiCharacterRow[]): Promise<AiCharacterPersona[]> {
    const out: AiCharacterPersona[] = [];
    for (const row of rows) {
      const countRows = await this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(loreEmbeddings)
        .where(and(eq(loreEmbeddings.aiCharacterId, row.id),
          sql`${loreEmbeddings.sourceUrl} IS DISTINCT FROM 'episodic-memori'`));
      const character = toDomain(row, countRows[0]?.count ?? 0);
      if (character) out.push(character);
    }
    return out;
  }

  async findById(guildId: string, aiCharacterId: string): Promise<AiCharacterPersona | null> {
    const rows = await this.db
      .select()
      .from(aiCharacters)
      .where(and(eq(aiCharacters.id, aiCharacterId), eq(aiCharacters.guildId, guildId), isNull(aiCharacters.deletedAt)))
      .limit(1);
    if (!rows[0]) return null;
    return (await this.hydrate(rows))[0] ?? null;
  }

  async findByName(guildId: string, name: string): Promise<AiCharacterPersona | null> {
    const rows = await this.db
      .select()
      .from(aiCharacters)
      .where(
        and(
          eq(aiCharacters.guildId, guildId),
          sql`lower(${aiCharacters.name}) = lower(${name})`,
          isNull(aiCharacters.deletedAt),
        ),
      )
      .limit(1);
    if (!rows[0]) return null;
    return (await this.hydrate(rows))[0] ?? null;
  }

  async addLore(aiCharacterId: string, loreChunks: LoreChunkInput[]): Promise<void> {
    const rows = await this.db.select({ guildId: aiCharacters.guildId }).from(aiCharacters).where(eq(aiCharacters.id, aiCharacterId)).limit(1);
    const guildId = rows[0]?.guildId;
    if (!guildId) return;
    await this.db.insert(loreEmbeddings).values(
      loreChunks.map((chunk) => ({
        id: randomUUID(),
        guildId,
        aiCharacterId,
        chunkText: chunk.chunkText,
        sourceUrl: chunk.sourceUrl,
        embedding: chunk.embedding,
      })),
    );
    this.invalidate();
  }

  async listActiveInSession(guildId: string, sessionKey: string): Promise<AiCharacterPersona[]> {
    if (!sessionKey.startsWith(guildId + ":")) return [];
    const cached = this.activeCache.get(sessionKey);
    if (cached && cached.expires > Date.now()) return [...cached.characters];
    const revision = this.revision;
    const rows = await this.db
      .select({
        character: aiCharacters, mode: sessionBindings.mode,
        count: sql<number>`(SELECT count(*)::int FROM ${loreEmbeddings}
          WHERE ${loreEmbeddings.aiCharacterId} = ${aiCharacters.id}
          AND ${loreEmbeddings.sourceUrl} IS DISTINCT FROM 'episodic-memori')`,
      })
      .from(sessionBindings)
      .innerJoin(aiCharacters, eq(sessionBindings.aiCharacterId, aiCharacters.id))
      .where(
        and(
          eq(sessionBindings.guildId, guildId),
          eq(aiCharacters.guildId, guildId),
          eq(sessionBindings.sessionKey, sessionKey),
          isNull(aiCharacters.deletedAt),
        ),
      );
    const characters = rows.map(r => toDomain(r.character, r.count, r.mode)).filter(c => c !== null);
    if (revision === this.revision) {
      if (this.activeCache.size >= 512) this.activeCache.delete(this.activeCache.keys().next().value!);
      this.activeCache.set(sessionKey, { characters, expires: Date.now() + 5000 });
    }
    return [...characters];
  }

  async bindSession(
    guildId: string,
    sessionKey: string,
    aiCharacterId: string,
    mode: "PASSIVE" | "ACTIVE",
  ): Promise<void> {
    const existing = await this.db
      .select({ id: sessionBindings.id })
      .from(sessionBindings)
      .where(and(eq(sessionBindings.sessionKey, sessionKey), eq(sessionBindings.aiCharacterId, aiCharacterId)))
      .limit(1);
    if (existing[0]) {
      await this.db
        .update(sessionBindings)
        .set({ mode, updatedAt: new Date() })
        .where(eq(sessionBindings.id, existing[0].id));
      this.invalidate(sessionKey);
      return;
    }
    await this.db.insert(sessionBindings).values({
      id: randomUUID(),
      guildId,
      sessionKey,
      aiCharacterId,
      mode,
    });
    this.invalidate(sessionKey);
  }

  async unbindSession(guildId: string, sessionKey: string, aiCharacterId?: string): Promise<void> {
    if (aiCharacterId) {
      await this.db
        .delete(sessionBindings)
        .where(
          and(
            eq(sessionBindings.guildId, guildId),
            eq(sessionBindings.sessionKey, sessionKey),
            eq(sessionBindings.aiCharacterId, aiCharacterId),
          ),
        );
      this.invalidate(sessionKey);
      return;
    }
    await this.db
      .delete(sessionBindings)
      .where(and(eq(sessionBindings.guildId, guildId), eq(sessionBindings.sessionKey, sessionKey)));
    this.invalidate(sessionKey);
  }

  async findBinding(
    guildId: string,
    sessionKey: string,
    aiCharacterId: string,
  ): Promise<{ mode: "PASSIVE" | "ACTIVE" } | null> {
    const rows = await this.db
      .select({ mode: sessionBindings.mode })
      .from(sessionBindings)
      .where(
        and(
          eq(sessionBindings.guildId, guildId),
          eq(sessionBindings.sessionKey, sessionKey),
          eq(sessionBindings.aiCharacterId, aiCharacterId),
        ),
      )
      .limit(1);
    const mode = rows[0]?.mode;
    if (mode === "ACTIVE" || mode === "PASSIVE") return { mode };
    return null;
  }
}
