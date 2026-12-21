import { err, ok, type Result } from "../../../../shared-kernel/result.ts";
import type { MemoryRepository, MemoryScope } from "../../domain/repositories/memory.repository.ts";
import type { AiCharacterPersona } from "../../domain/entities/ai-character-persona.ts";
import { memoryTopic, respondToPlayer } from "../../domain/services/character-memory.ts";
import { chooseSpeaker, cleanReply } from "../../domain/services/conversation-director.ts";
import type { EventBus } from "../../../../shared-kernel/event-bus.ts";
import type { IAttributionPort, IWebhookDispatcherPort } from "../../../../shared-kernel/ports.ts";
import type { IAiCharacterRepository } from "../../domain/repositories/ai-character.repository.ts";
import type { ILoreEmbeddingRepository } from "../../domain/repositories/lore-embedding.repository.ts";
import { PersonaPromptAssemblerService, TOKEN_BUDGET, type ChatTurn } from "../../domain/services/persona-prompt-assembler.service.ts";
import { AntiLoopGuardService } from "../../domain/services/anti-loop-guard.service.ts";
import type { ILlmCompletionPort } from "../ports/llm-completion.port.ts";
import type { IEmbeddingGeneratorPort } from "../ports/embedding-generator.port.ts";
import type { ISessionHistoryPort } from "../ports/session-history.port.ts";
import type { IInferenceQueuePort } from "../ports/inference-queue.port.ts";
import type { GenerateReplyInput, GenerateReplyOutput } from "../dtos.ts";

const RAG_TOP_K = 4;

const replyEnvelopeSchema = {
  type: "object",
  properties: { reply: { type: "string" } },
  required: ["reply"],
  additionalProperties: false,
} as const;

export class GenerateCharacterReplyHandler {
  private readonly assembler = new PersonaPromptAssemblerService();
  private readonly guard = new AntiLoopGuardService();

  constructor(
    private readonly repo: IAiCharacterRepository,
    private readonly loreRepo: ILoreEmbeddingRepository,
    private readonly llm: ILlmCompletionPort,
    private readonly embeddings: IEmbeddingGeneratorPort,
    private readonly history: ISessionHistoryPort,
    private readonly queue: IInferenceQueuePort,
    private readonly webhooks: IWebhookDispatcherPort,
    private readonly attribution: IAttributionPort,
    private readonly events: EventBus,
    private readonly memory: MemoryRepository,
    private readonly minimumScore = 0.45,
  ) {}

  async execute(input: GenerateReplyInput): Promise<Result<GenerateReplyOutput, string>> {
    const active = await this.repo.listActiveInSession(input.guildId, input.sessionKey);
    if (!active.length) return ok({ responded: false, reason: "no-active-character" });
    const history = await this.history.list(input.sessionKey);
    const speakerId = input.characterId ?? input.authorId;
    if (!input.authorIsAi) {
      await this.history.push(input.sessionKey, {
        speakerName: input.authorName, speakerId, messageId: input.messageId,
        isAi: false, content: input.content, timestamp: Date.now(),
      });
    } else if (!this.guard.canRespond(history, true)) {
      return ok({ responded: false, reason: "anti-loop" });
    }

    const ref = input.referencedMessageId ? await this.attribution.get(input.referencedMessageId) : null;
    const refId = ref?.isAi && ref.sessionKey === input.sessionKey ? ref.characterId : undefined;
    const target = chooseSpeaker(active, input.content, input.authorIsAi ? speakerId : undefined, refId,
      history, Boolean(input.referencedMessageId || /<@!?\d+>/.test(input.content)));
    if (!target) return ok({ responded: false, reason: "not-triggered" });

    input.onStart?.();
    const promptHistory = input.authorIsAi && history.at(-1)?.messageId === input.messageId ? history.slice(0, -1) : history;
    const scope = { guildId: input.guildId, sessionKey: input.sessionKey, characterId: target.id, playerId: speakerId };
    const generated = await this.generate(scope, target, input, promptHistory);
    if (!generated) return ok({ responded: false, reason: "llm-error" });
    const { reply, vector, relationship } = generated;
    const webhookMessageId = await this.webhooks.send(input.threadId ?? input.channelId, {
      username: target.name, avatarUrl: target.avatarUrl, content: reply,
    });
    await this.history.push(input.sessionKey, {
      speakerName: target.name, speakerId: target.id, messageId: webhookMessageId,
      isAi: true, content: reply, timestamp: Date.now(),
    });
    await this.attribution.set({
      webhookMessageId, guildId: input.guildId, channelId: input.channelId,
      sessionKey: input.sessionKey, authorId: null, characterId: target.id,
      characterName: target.name, isAi: true, model: this.llm.model,
    });
    if (relationship) {
      const topic = memoryTopic(input.content);
      await this.memory.remember(scope, relationship, topic && vector.length
        ? { topic, content: input.content, embedding: vector } : null);
    }
    await this.events.publish("AiCharacterRepliedEvent", {
      guildId: input.guildId, channelId: input.channelId, threadId: input.threadId,
      sessionKey: input.sessionKey, messageId: webhookMessageId, aiCharacterId: target.id,
      characterName: target.name, model: this.llm.model, content: reply,
    });
    return ok({
      responded: true,
      reply: { aiCharacterId: target.id, characterName: target.name, model: this.llm.model, content: reply },
    });
  }

  async regenerate(guildId: string, sessionKey: string, destination: string): Promise<Result<string, string>> {
    const history = await this.history.list(sessionKey);
    const last = history.at(-1);
    const player = history.at(-2);
    if (!last?.isAi || !last.speakerId || !last.messageId || !player?.speakerId || player.isAi) {
      return err("Hanya jawaban terakhir yang langsung menanggapi pemain bisa dibuat ulang.");
    }
    const target = await this.repo.findById(guildId, last.speakerId);
    if (!target) return err("Karakter tidak ditemukan.");
    const scope = { guildId, sessionKey, characterId: target.id, playerId: player.speakerId };
    const generated = await this.generate(scope, target, {
      authorName: player.speakerName, authorIsAi: false, content: player.content,
    }, history.slice(0, -2), last.content);
    if (!generated) return err("Gagal membuat jawaban baru.");
    await this.webhooks.edit(destination, last.messageId, generated.reply);
    await this.history.replaceLast(sessionKey, { ...last, content: generated.reply });
    return ok("Balasan terakhir diperbarui.");
  }

  private async generate(scope: MemoryScope, target: AiCharacterPersona,
    input: Pick<GenerateReplyInput, "authorName" | "authorIsAi" | "content">, history: ChatTurn[], alternative?: string) {
    const started = Date.now();
    let vector: number[] = [];
    try {
      vector = (await this.embeddings.embed([input.content]))[0] ?? [];
    } catch {
      console.warn("[AI] Embedding unavailable, using recent context.");
    }
    const [lore, scene, recall] = await Promise.all([
      vector.length ? this.loreRepo.searchTopK(scope.guildId, target.id, vector, RAG_TOP_K) : [],
      this.history.scene(scope.sessionKey),
      input.authorIsAi ? null : this.memory.recall(scope, vector),
    ]);
    const relationship = recall && !alternative
      ? respondToPlayer(recall.relationship, input.content, Date.now()) : recall?.relationship ?? null;
    const assembled = this.assembler.assemble({
      characterName: target.name, profile: target.profile.toJSON(),
      loreChunks: lore.filter(c => c.score >= this.minimumScore), history,
      userMessage: input.content, speakerName: input.authorName, scene, memories: recall?.memories.map(m => m.content) ?? [],
      relationship: relationship
        ? `Suasana hati: ${relationship.mood}. Kepercayaan: ${relationship.trust}/10. Jumlah interaksi: ${relationship.familiarity}.`
        : "",
    });
    const messages = [
      { role: "system" as const, content: assembled.systemPrompt },
      ...assembled.historyTurns.map(turn => ({
        role: turn.isAi && turn.speakerId === target.id ? ("assistant" as const) : ("user" as const),
        content: `${turn.speakerName}: ${turn.content}`,
      })),
      { role: "user" as const, content: assembled.userMessage },
    ];
    const previous = [...history].reverse().find(t => t.isAi && t.speakerId === target.id)?.content;
    const ready = Date.now();
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (alternative || attempt) messages[0]!.content += "\nBerikan tanggapan berbeda dari: " + (alternative ?? previous ?? "");
        const raw = await this.queue.run(() => this.llm.complete(messages, TOKEN_BUDGET.maxCompletion, replyEnvelopeSchema, assembled.temperature));
        const reply = cleanReply(raw, target.name, previous);
        if (reply && reply !== alternative && (reply !== previous || reply.length < 12)) {
          console.info("[AI] reply", { contextMs: ready - started, generationMs: Date.now() - ready, attempts: attempt + 1 });
          return { reply, relationship, vector };
        }
      }
    } catch {
      console.error("[AI] Completion failed.");
    }
    return null;
  }
}
