import type { IEmbeddingGeneratorPort } from "../ports/embedding-generator.port.ts";
import type { IAiCharacterRepository } from "../../domain/repositories/ai-character.repository.ts";
import { chunkText } from "../commands/summon-and-learn.handler.ts";
import { BehaviorProfile } from "../../domain/value-objects/behavior-profile.ts";
import { AiCharacterPersona } from "../../domain/entities/ai-character-persona.ts";
import { err, ok, type Result } from "../../../../shared-kernel/result.ts";

export class TrainCharacterHandler {
  constructor(
    private readonly repo: IAiCharacterRepository,
    private readonly embeddings: IEmbeddingGeneratorPort,
  ) {}

  async execute(
    guildId: string,
    aiCharacterId: string,
    loreText: string,
    kind = "lore",
  ): Promise<Result<{ addedChunks: number }, string>> {
    const character = await this.repo.findById(guildId, aiCharacterId);
    if (!character) return { ok: false, error: "Karakter AI tidak ditemukan." };

    if (!loreText.trim()) return err("Materi tidak boleh kosong.");
    if (kind !== "lore") {
      const data = character.profile.toJSON();
      if (kind === "dialogue") {
        const [context, ...parts] = loreText.split("|");
        const dialogue = parts.join("|").trim();
        if (!context?.trim() || !dialogue) return err("Gunakan format situasi | dialog.");
        data.fewShotExamples = [{ context: context.trim(), dialogue }, ...data.fewShotExamples].slice(0, 8);
      } else if (kind === "personality") {
        data.speechStyle = loreText;
        delete data.voice;
      } else if (kind === "correction") {
        data.inCharacterBoundaries = loreText;
      } else return err("Jenis latihan tidak dikenal.");
      const profile = BehaviorProfile.create(data);
      if (!profile.ok) return profile;
      const updated = AiCharacterPersona.create({
        id: character.id, name: character.name, guildId, avatarUrl: character.avatarUrl,
        sourceUrl: character.sourceUrl, profile: profile.value, loreChunkCount: character.loreChunkCount,
        version: character.version + 1,
      });
      if (!updated.ok) return updated;
      await this.repo.saveWithLore(updated.value, []);
      return ok({ addedChunks: 0 });
    }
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
