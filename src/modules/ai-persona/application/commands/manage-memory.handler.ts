import type { MemoryRepository, MemoryScope } from "../../domain/repositories/memory.repository.ts";

export class ManageMemoryHandler {
  constructor(private readonly memory: MemoryRepository) {}

  async execute(scope: MemoryScope, forgetId?: string): Promise<string> {
    if (forgetId) {
      if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(forgetId)) return "ID memori tidak valid.";
      return await this.memory.forget(scope, forgetId) ? "Ingatan dihapus." : "Ingatan tidak ditemukan.";
    }
    const { memories, relationship } = await this.memory.recall(scope, []);
    const mood = relationship ? `Suasana hati terakhir: ${relationship.mood}. Kepercayaan: ${relationship.trust}.` : "";
    return [mood, ...memories.map(m => `\n\`${m.id}\` · ${m.content.slice(0, 140)}`)].join("\n").trim() || "Belum ada ingatan.";
  }
}
