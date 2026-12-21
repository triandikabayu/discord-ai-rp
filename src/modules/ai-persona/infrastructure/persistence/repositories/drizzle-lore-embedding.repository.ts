import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { ILoreEmbeddingRepository, LoreChunkMatch } from "../../../domain/repositories/lore-embedding.repository.ts";
import { loreEmbeddings } from "../schemas/ai-persona.schema.ts";

type Db = NodePgDatabase<Record<string, never>>;

export class DrizzleLoreEmbeddingRepository implements ILoreEmbeddingRepository {
  constructor(private readonly db: Db) {}

  async searchTopK(
    guildId: string,
    aiCharacterId: string,
    queryEmbedding: number[],
    k: number,
  ): Promise<LoreChunkMatch[]> {
    const vectorLiteral = `[${queryEmbedding.join(",")}]`;
    const rows = await this.db
      .select({
        chunkText: loreEmbeddings.chunkText,
        sourceUrl: loreEmbeddings.sourceUrl,
        score: sql<number>`1 - (${loreEmbeddings.embedding} <=> ${vectorLiteral}::vector)`,
      })
      .from(loreEmbeddings)
      .where(and(eq(loreEmbeddings.guildId, guildId), eq(loreEmbeddings.aiCharacterId, aiCharacterId),
        sql`${loreEmbeddings.sourceUrl} IS DISTINCT FROM 'episodic-memori'`))
      .orderBy(sql`${loreEmbeddings.embedding} <=> ${vectorLiteral}::vector`)
      .limit(k);
    return rows;
  }

  async countByCharacter(aiCharacterId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(loreEmbeddings)
      .where(and(eq(loreEmbeddings.aiCharacterId, aiCharacterId),
        sql`${loreEmbeddings.sourceUrl} IS DISTINCT FROM 'episodic-memori'`));
    return rows[0]?.count ?? 0;
  }
}
