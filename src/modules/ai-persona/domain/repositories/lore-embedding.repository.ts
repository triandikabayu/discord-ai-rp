export type LoreChunkMatch = { chunkText: string; sourceUrl: string | null; score: number };

export interface ILoreEmbeddingRepository {
  searchTopK(guildId: string, aiCharacterId: string, queryEmbedding: number[], k: number): Promise<LoreChunkMatch[]>;
  countByCharacter(aiCharacterId: string): Promise<number>;
}
