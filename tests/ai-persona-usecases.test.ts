import { TrainCharacterHandler } from "../src/modules/ai-persona/application/commands/train-character.handler.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventBus } from "../src/shared-kernel/event-bus.ts";
import { ok } from "../src/shared-kernel/result.ts";
import type { IAttributionPort, IWebhookDispatcherPort } from "../src/shared-kernel/ports.ts";
import type { AiCharacterPersona } from "../src/modules/ai-persona/domain/entities/ai-character-persona.ts";
import type { IAiCharacterRepository } from "../src/modules/ai-persona/domain/repositories/ai-character.repository.ts";
import type { ILoreEmbeddingRepository, LoreChunkMatch } from "../src/modules/ai-persona/domain/repositories/lore-embedding.repository.ts";
import type { ChatTurn } from "../src/modules/ai-persona/domain/services/persona-prompt-assembler.service.ts";
import type { ILoreFetcherPort } from "../src/modules/ai-persona/application/ports/lore-fetcher.port.ts";
import type { ILlmCompletionPort } from "../src/modules/ai-persona/application/ports/llm-completion.port.ts";
import type { IEmbeddingGeneratorPort } from "../src/modules/ai-persona/application/ports/embedding-generator.port.ts";
import type { ISessionHistoryPort } from "../src/modules/ai-persona/application/ports/session-history.port.ts";
import { SummonAndLearnCharacterHandler } from "../src/modules/ai-persona/application/commands/summon-and-learn.handler.ts";
import { GenerateCharacterReplyHandler } from "../src/modules/ai-persona/application/commands/generate-character-reply.handler.ts";

const GUILD = "1111111111111111111";
const CHANNEL = "2222222222222222222";
const SESSION = `${GUILD}:${CHANNEL}`;

const profileProps = {
  coreIdentity: "Kapal bajak laut yang ceria.",
  worldviewAndRelationships: "Laut adalah rumah; kru adalah keluarga.",
  speechStyle: "Ramai, penuh seruan, panggil semua 'nak'.",
  actionMannerisms: "*menertawakan sambil menepuk punggung kapten*",
  fewShotExamples: [
    { context: "menuju pulau", dialogue: "Siapkan layar! Angin sedang berpihak pada kita!" },
    { context: "menemukan harta", dialogue: "Nak, ini hari yang pantas dicatat!" },
    { context: "bertemu musuh", dialogue: "Meriam siap? Beri mereka sambutan hangat!" },
    { context: "malam di dek", dialogue: "Bintang tidak pernah bohong tentang arah." },
    { context: "kehilangan kru", dialogue: "Laut memberi, laut mengambil." },
  ],
  inCharacterBoundaries: "Tidak pernah penakut; tidak pernah berbicara seperti asisten AI.",
};

class MemoryAiRepo implements IAiCharacterRepository {
  characters = new Map<string, AiCharacterPersona>();
  bindings = new Map<string, { mode: "PASSIVE" | "ACTIVE" }>();
  savedLore: { chunkText: string; sourceUrl: string | null; embedding: number[] }[] = [];

  async saveWithLore(character: AiCharacterPersona, loreChunks: MemoryAiRepo["savedLore"]): Promise<void> {
    this.characters.set(character.id, character);
    this.savedLore.push(...loreChunks);
  }
  async findById(guildId: string, id: string): Promise<AiCharacterPersona | null> {
    return [...this.characters.values()].find((c) => c.guildId === guildId && c.id === id) ?? null;
  }
  async findByName(guildId: string, name: string): Promise<AiCharacterPersona | null> {
    return [...this.characters.values()].find((c) => c.guildId === guildId && c.name.toLowerCase() === name.toLowerCase()) ?? null;
  }
  async addLore(aiCharacterId: string, loreChunks: MemoryAiRepo["savedLore"]): Promise<void> {
    this.savedLore.push(...loreChunks);
  }
  async listActiveInSession(guildId: string, sessionKey: string): Promise<AiCharacterPersona[]> {
    return [...this.characters.values()].filter((c) => this.bindings.has(`${sessionKey}:${c.id}`));
  }
  async bindSession(guildId: string, sessionKey: string, aiCharacterId: string, mode: "PASSIVE" | "ACTIVE"): Promise<void> {
    this.bindings.set(`${sessionKey}:${aiCharacterId}`, { mode });
  }
  async unbindSession(guildId: string, sessionKey: string, aiCharacterId?: string): Promise<void> {
    for (const key of this.bindings.keys()) {
      if (!key.startsWith(`${sessionKey}:`)) continue;
      if (!aiCharacterId || key.endsWith(`:${aiCharacterId}`)) this.bindings.delete(key);
    }
  }
  async findBinding(guildId: string, sessionKey: string, aiCharacterId: string): Promise<{ mode: "PASSIVE" | "ACTIVE" } | null> {
    return this.bindings.get(`${sessionKey}:${aiCharacterId}`) ?? null;
  }
}

class MemoryHistory implements ISessionHistoryPort {
  async scene() { return ""; }
  async setScene() {}
  async replaceLast(key: string, turn: ChatTurn) {
    this.store.set(key, [...(await this.list(key)).slice(0, -1), turn]);
  }
  store = new Map<string, ChatTurn[]>();
  async push(sessionKey: string, turn: ChatTurn): Promise<void> {
    const turns = this.store.get(sessionKey) ?? [];
    turns.push(turn);
    this.store.set(sessionKey, turns.slice(-20));
  }
  async list(sessionKey: string): Promise<ChatTurn[]> {
    return this.store.get(sessionKey) ?? [];
  }
}

const fetcher: ILoreFetcherPort = {
  fetchCharacterLore: vi.fn(async (name: string) => ({
    biographyText: `${name} adalah kapal bajak laut legendaris.\n\nIa mengawaki kru dengan setia.\n\n"Siapkan layar!" katanya.`,
    quotes: ["Siapkan layar!", "Laut memberi, laut mengambil."],
    sourceUrl: "https://wiki.example.com/Kael",
  })),
};

const llm: ILlmCompletionPort = {
  model: "gemma-test",
  complete: vi.fn(async (messages) => {
    const last = messages.at(-1)?.content ?? "";
    if (last.includes("Source material")) return JSON.stringify(profileProps);
    return last.includes("Masuki adegan") ? "Selamat datang!" : "*muncul sambil tersenyum* Halo, nak!";
  }),
};

const embeddings: IEmbeddingGeneratorPort = {
  dimensions: 4,
  embed: vi.fn(async (texts: string[]) => texts.map(() => [0.1, 0.2, 0.3, 0.4])),
};

const loreRepo: ILoreEmbeddingRepository = {
  searchTopK: vi.fn(async (_g: string, _c: string, _e: number[], k: number): Promise<LoreChunkMatch[]> => {
    return [{ chunkText: "Kael pernah berlayar ke utara.", sourceUrl: null, score: 0.9 }];
  }),
  countByCharacter: vi.fn(async () => 3),
};

const webhooks: IWebhookDispatcherPort = {
  send: vi.fn(async () => "wh-1"),
  edit: vi.fn(async () => undefined),
  delete: vi.fn(async () => undefined),
};

const attribution: IAttributionPort = {
  set: vi.fn(async () => undefined),
  get: vi.fn(async () => null),
  delete: vi.fn(async () => undefined),
};

const queue = { run: async <T,>(task: () => Promise<T>): Promise<T> => task() };

const build = () => {
  const bus = new EventBus();
  const repo = new MemoryAiRepo();
  const history = new MemoryHistory();
  const memory = {
    recall: vi.fn(async () => ({ memories: [], relationship: null })),
    remember: vi.fn(async () => undefined),
    forget: vi.fn(async () => true),
  };
  const summon = new SummonAndLearnCharacterHandler(repo, fetcher, llm, embeddings, history, webhooks, bus, queue, attribution);
  const reply = new GenerateCharacterReplyHandler(repo, loreRepo, llm, embeddings, history, queue, webhooks, attribution, bus, memory);
  return { bus, repo, history, summon, reply, memory };
};

beforeEach(() => { vi.clearAllMocks(); });

describe("SummonAndLearnCharacterHandler", () => {
  it("fetches lore, distills profile, stores chunks, binds session, greets", async () => {
    const { repo, history, summon } = build();
    const result = await summon.execute({
      guildId: GUILD,
      sessionKey: SESSION,
      channelId: CHANNEL,
      name: "Kael",
      wikiUrl: "https://wiki.example.com/Kael",
    });

    expect(result.ok).toBe(true);
    expect(result.ok && result.value.learnedFrom).toBe("wiki");
    expect(repo.savedLore.length).toBeGreaterThan(0);
    expect(repo.savedLore.every((c) => c.embedding.length === 4)).toBe(true);
    expect(await history.list(SESSION)).toHaveLength(1);
    expect(webhooks.send).toHaveBeenCalled();
  });

  it("reuses existing character without re-learning, only binds session", async () => {
    const { repo, summon } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    const loreCount = repo.savedLore.length;

    const second = await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "kael" });

    expect(second.ok).toBe(true);
    expect(repo.savedLore.length).toBe(loreCount);
    expect((await repo.listActiveInSession(GUILD, SESSION)).length).toBe(1);
  });
});

describe("TrainCharacterHandler", () => {
  it("adds dialogue directly to the profile and updates speaking style without polluting lore", async () => {
    const { summon, repo } = build();
    const created = await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    if (!created.ok) throw Error(created.error);
    const id = created.value.aiCharacterId;
    const before = repo.savedLore.length;
    const train = new TrainCharacterHandler(repo, embeddings);
    expect((await train.execute(GUILD, id, "bad format", "dialogue")).ok).toBe(false);
    await train.execute(GUILD, id, "Hujan | Tutup layar!", "dialogue");
    await train.execute(GUILD, id, "Singkat", "personality");
    await train.execute(GUILD, id, "Tidak membocorkan rahasia", "correction");
    const character = await repo.findById(GUILD, id);
    expect(character?.profile.fewShotExamples[0]).toEqual({ context: "Hujan", dialogue: "Tutup layar!" });
    expect(character?.profile.speechStyle).toBe("Singkat");
    expect(character?.profile.inCharacterBoundaries).toBe("Tidak membocorkan rahasia");
    expect(repo.savedLore.length).toBe(before);
  });
});

describe("GenerateCharacterReplyHandler", () => {
  const baseInput = {
    guildId: GUILD,
    channelId: CHANNEL,
    sessionKey: SESSION,
    messageId: "m1",
    authorId: "4444444444444444444",
    authorName: "Aya",
    authorIsAi: false,
  };

  it("does not respond when no AI character is bound", async () => {
    const { reply } = build();
    const result = await reply.execute({ ...baseInput, content: "Kael, di mana kau?" });
    expect(result).toEqual(ok({ responded: false, reason: "no-active-character" }));
  });

  it("responds when character is mentioned: RAG + prompt + webhook + attribution", async () => {
    const { repo, history, summon, reply } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });

    const result = await reply.execute({ ...baseInput, content: "Kael, bagaimana cuaca di laut?" });

    expect(result.ok).toBe(true);
    expect(result.ok && result.value.responded).toBe(true);
    expect(loreRepo.searchTopK).toHaveBeenCalled();
    expect(llm.complete).toHaveBeenCalled();
    expect(webhooks.send).toHaveBeenCalledWith(CHANNEL, expect.objectContaining({ username: "Kael" }));
    expect(attribution.set).toHaveBeenCalledWith(expect.objectContaining({ isAi: true, model: "gemma-test" }));
    expect((await history.list(SESSION)).at(-1)?.isAi).toBe(true);
    void repo;
  });

  it("responds when replying to an AI webhook message", async () => {
    const { summon, reply, history } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    history.store.set(SESSION, []);

    const record = vi.mocked(attribution.set).mock.calls[0]![0];
    vi.mocked(attribution.get).mockResolvedValueOnce(record);
    const result = await reply.execute({ ...baseInput, content: "Halo", referencedMessageId: record.webhookMessageId });
    expect(result.ok && result.value.responded).toBe(true);
    expect((await history.list(SESSION)).at(-1)?.speakerName).toBe("Kael");
  });

  it("blocks response after two consecutive AI turns (anti-loop)", async () => {
    const { history, summon, reply } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    history.store.set(SESSION, [
      { speakerName: "Aya", isAi: false, content: "mulai", timestamp: 1 },
      { speakerName: "Kael", isAi: true, content: "satu", timestamp: 2 },
      { speakerName: "Rin", isAi: true, content: "dua", timestamp: 3 },
    ]);

    const result = await reply.execute({ ...baseInput, authorIsAi: true, content: "Kael, lanjutkan" });
    expect(result.ok && result.value.reason).toBe("anti-loop");
  });

  it("human message resets the AI chain so the character responds again", async () => {
    const { history, summon, reply } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    history.store.set(SESSION, [
      { speakerName: "Kael", isAi: true, content: "satu", timestamp: 1 },
      { speakerName: "Rin", isAi: true, content: "dua", timestamp: 2 },
    ]);

    const afterAiChain = await reply.execute({ ...baseInput, authorIsAi: true, content: "Kael, lanjutkan" });
    expect(afterAiChain.ok && afterAiChain.value.reason).toBe("anti-loop");

    const human = await reply.execute({ ...baseInput, content: "Kael, aku di sini lagi" });
    expect(human.ok && human.value.responded).toBe(true);
    const turns = await history.list(SESSION);
    expect(turns.filter((t) => !t.isAi).length).toBeGreaterThanOrEqual(1);
  });

  it("records human messages in session history", async () => {
    const { history, summon, reply } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    history.store.set(SESSION, []);

    await reply.execute({ ...baseInput, content: "obrolan biasa tanpa nama" });
    const turns = await history.list(SESSION);
    expect(turns).toHaveLength(1);
    expect(turns[0]).toMatchObject({ speakerName: "Aya", isAi: false });
  });

  it("isolates short facts by proxy identity and keeps them out of shared lore", async () => {
    const { repo, summon, reply, memory } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    const count = repo.savedLore.length;
    await reply.execute({ ...baseInput, content: "Kael, namaku Dika.", characterId: "proxy-1" });
    expect(memory.remember).toHaveBeenCalledWith(expect.objectContaining({ sessionKey: SESSION, playerId: "proxy-1" }),
      expect.anything(), expect.objectContaining({ topic: "name", content: "Kael, namaku Dika." }));
    expect(repo.savedLore).toHaveLength(count);
  });

  it("does not save lengthy filler as a memory", async () => {
    const { summon, reply, memory } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    await reply.execute({ ...baseInput, content: "Kael, " + "haha".repeat(30) });
    expect(memory.remember).toHaveBeenCalledWith(expect.anything(), expect.anything(), null);
  });

  it("drops weak lore, routes to the thread and regenerates without another turn", async () => {
    const { summon, reply, history, memory } = build();
    const threadId = "123456789123456789";
    const sessionKey = SESSION + ":" + threadId;
    await summon.execute({ guildId: GUILD, sessionKey, channelId: CHANNEL, threadId, name: "Kael" });
    vi.mocked(loreRepo.searchTopK).mockResolvedValueOnce([{ chunkText: "irrelevant", score: 0.1, sourceUrl: null }]);
    await reply.execute({ ...baseInput, threadId, sessionKey, content: "Kael, di mana?" });
    expect(vi.mocked(llm.complete).mock.calls.at(-1)?.[0][0]?.content).not.toContain("irrelevant");
    expect(webhooks.send).toHaveBeenLastCalledWith(threadId, expect.anything());
    vi.mocked(llm.complete).mockResolvedValueOnce('{"reply":"Di sini!"}');
    await reply.regenerate(GUILD, sessionKey, threadId);
    expect(webhooks.edit).toHaveBeenCalledWith(threadId, "wh-1", "Di sini!");
    expect(await history.list(sessionKey)).toHaveLength(3);
    expect(memory.remember).toHaveBeenCalledTimes(1);
  });

  it("continues with scene and history when embeddings fail", async () => {
    const { summon, reply } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    vi.mocked(embeddings.embed).mockRejectedValueOnce(new Error("offline"));
    const result = await reply.execute({ ...baseInput, content: "Kael, hai" });
    expect(result.ok && result.value.responded).toBe(true);
    expect(loreRepo.searchTopK).not.toHaveBeenCalled();
  });

  it("routes AI turns only once and excludes the sending NPC", async () => {
    const { summon, reply, history, memory } = build();
    const first = await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Rin" });
    if (!first.ok) throw Error(first.error);
    const sender = first.value.aiCharacterId;
    const content = "Kael memanggil Rin";
    history.store.set(SESSION, [{ speakerId: sender, speakerName: "Kael", messageId: "m1", content, isAi: true, timestamp: 1 }]);
    const result = await reply.execute({ ...baseInput, authorName: "Kael", authorIsAi: true, characterId: sender, content });
    expect(result.ok && result.value.reply?.characterName).toBe("Rin");
    expect(vi.mocked(llm.complete).mock.calls.at(-1)?.[0].slice(1)).toEqual([{ role: "user", content: "Kael: " + content }]);
    expect(memory.remember).not.toHaveBeenCalled();
  });

  it("does not respond when character is not mentioned and mode is PASSIVE", async () => {
    const { summon, reply } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });

    const result = await reply.execute({ ...baseInput, content: "obrolan biasa tanpa nama" });
    expect(result).toEqual(ok({ responded: false, reason: "not-triggered" }));
  });

  it("returns llm-error when completion fails", async () => {
    const { summon, reply } = build();
    await summon.execute({ guildId: GUILD, sessionKey: SESSION, channelId: CHANNEL, name: "Kael" });
    (llm.complete as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("GPU OOM"));

    const result = await reply.execute({ ...baseInput, content: "Kael, jawab" });
    expect(result).toEqual(ok({ responded: false, reason: "llm-error" }));
  });
});
