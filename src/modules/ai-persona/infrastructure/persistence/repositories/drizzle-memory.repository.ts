import { and, desc, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { MemoryRepository, MemoryScope, MemoryEntry } from "../../../domain/repositories/memory.repository.ts";
import type { Relationship } from "../../../domain/services/character-memory.ts";
import { memories, relationships } from "../schemas/ai-persona.schema.ts";

type Table = typeof memories | typeof relationships;
const scopeColumns = (t: Table) => [t.guildId, t.sessionKey, t.characterId, t.playerId];
const matches = (t: Table, s: MemoryScope) => and(
  eq(t.guildId, s.guildId), eq(t.sessionKey, s.sessionKey),
  eq(t.characterId, s.characterId), eq(t.playerId, s.playerId),
);

export class DrizzleMemoryRepository implements MemoryRepository {
  constructor(private readonly db: NodePgDatabase<Record<string, never>>) {}

  async recall(scope: MemoryScope, vector: number[]) {
    const order = vector.length
      ? sql`${memories.embedding} <=> ${JSON.stringify(vector)}::vector`
      : desc(memories.updatedAt);
    const [states, entries] = await Promise.all([
      this.db.select({ state: relationships.state }).from(relationships).where(matches(relationships, scope)),
      this.db.select({ id: memories.id, content: memories.content }).from(memories)
        .where(matches(memories, scope)).orderBy(order).limit(vector.length ? 3 : 10),
    ]);
    return { relationship: states[0]?.state ?? null, memories: entries };
  }

  async remember(scope: MemoryScope, state: Relationship, entry: MemoryEntry | null) {
    await this.db.transaction(async tx => {
      await tx.insert(relationships).values({ ...scope, state }).onConflictDoUpdate({
        target: scopeColumns(relationships), set: { state },
      });
      if (entry) await tx.insert(memories).values({ ...scope, ...entry }).onConflictDoUpdate({
        target: [...scopeColumns(memories), memories.topic],
        set: { content: entry.content, embedding: entry.embedding, updatedAt: new Date() },
      });
    });
  }

  async forget(scope: MemoryScope, id: string) {
    const removed = await this.db.delete(memories).where(and(matches(memories, scope), eq(memories.id, id)))
      .returning({ id: memories.id });
    return removed.length === 1;
  }
}
