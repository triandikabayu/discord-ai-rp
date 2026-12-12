import type { IEmbeddingGeneratorPort } from "../ports/embedding-generator.port.ts";
import type { IAiCharacterRepository } from "../../domain/repositories/ai-character.repository.ts";
import { chunkText } from "../commands/summon-and-learn.handler.ts";
import { ok, type Result } from "../../../../shared-kernel/result.ts";

export class TrainCharacterHandler {
  constructor(
    private readonly repo: IAiCharacterRepository,
    private readonly embeddings: IEmbeddingGeneratorPort,
  ) {}

  async execute(
    guildId: string,
    aiCharacterId: string,
    loreText: string,
  ): Promise<Result<{ addedChunks: number }, string>> {
    const character = await this.repo.findById(guildId, aiCharacterId);
    if (!character) return { ok: false, error: "Karakter AI tidak ditemukan." };

    const chunks = chunkText(loreText).filter((c) => c.trim());
    if (chunks.length === 0) return ok({ addedChunks: 0 });

    const vectors = await this.embeddings.embed(chunks);
    const loreChunks = chunks.map((chunk, i) => ({
      chunkText: chunk,
      sourceUrl: null,
      embedding: vectors[i] ?? [],
    }));
    await this.repo.addLore(aiCharacterId, loreChunks);
    return ok({ addedChunks: chunks.length });
  }
}
