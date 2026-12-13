import { ok, type Result } from "../../../../shared-kernel/result.ts";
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
const MAX_AI_HISTORY_CHARS = 240;

const replyEnvelopeSchema = {
  type: "object",
  properties: { reply: { type: "string" } },
  required: ["reply"],
  additionalProperties: false,
} as const;

function extractReply(text: string): string {
  try {
    const parsed = JSON.parse(text) as { reply?: string };
    if (typeof parsed.reply === "string" && parsed.reply.trim()) return parsed.reply.trim();
  } catch {
    // bukan JSON → pakai teks mentah
  }
  return text;
}

function stripNamePrefix(text: string, name: string): string {
  const prefix = new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:\\s*`, "i");
  let out = text.trim();
  while (prefix.test(out)) out = out.replace(prefix, "").trim();
  return out;
}

function capTurn(text: string): string {
  return text.length <= MAX_AI_HISTORY_CHARS ? text : `${text.slice(0, MAX_AI_HISTORY_CHARS - 1).trimEnd()}…`;
}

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
  ) {}

  async execute(input: GenerateReplyInput): Promise<Result<GenerateReplyOutput, string>> {
    const active = await this.repo.listActiveInSession(input.guildId, input.sessionKey);
    if (active.length === 0) {
      return ok({ responded: false, reason: "no-active-character" });
    }

    if (!input.authorIsAi) {
      await this.history.push(input.sessionKey, {
        speakerName: input.authorName,
        isAi: false,
        content: input.content,
        timestamp: Date.now(),
      });
    }

    const target = await this.pickTarget(input, active);
    if (!target) {
      return ok({ responded: false, reason: "not-triggered" });
    }

    const history = await this.history.list(input.sessionKey);
    if (!this.guard.canRespond(history, input.authorIsAi)) {
      console.warn(`[GenerateReply] anti-loop menahan balasan di ${input.sessionKey}`);
      return ok({ responded: false, reason: "anti-loop" });
    }
    const promptHistory = input.authorIsAi ? history : history.slice(0, -1);

    const queryVector = (await this.embeddings.embed([input.content]))[0] ?? [];
    const loreChunks = queryVector.length
      ? await this.loreRepo.searchTopK(input.guildId, target.id, queryVector, RAG_TOP_K)
      : [];

    const assembled = this.assembler.assemble({
      characterName: target.name,
      profile: target.profile.toJSON(),
      loreChunks,
      history: promptHistory,
      userMessage: input.content,
    });

    const messages = [
      { role: "system" as const, content: assembled.systemPrompt },
      ...assembled.historyTurns.map((turn: ChatTurn) => ({
        role: turn.isAi ? ("assistant" as const) : ("user" as const),
        content: `${turn.speakerName}: ${turn.content}`,
      })),
      { role: "user" as const, content: `${input.authorName}: ${input.content}\n(Balas ringkas sesuai konteks: santai = 1-2 kalimat; momen berat = boleh lebih.)` },
    ];

    let reply: string;
    try {
      const raw = await this.queue.run(() => this.llm.complete(messages, TOKEN_BUDGET.maxCompletion, replyEnvelopeSchema));
      reply = extractReply(raw);
    } catch (error) {
      console.error("[GenerateReply] LLM gagal:", error);
      return ok({ responded: false, reason: "llm-error" });
    }
    reply = reply.trim();
    if (!reply) {
      console.error("[GenerateReply] LLM balasan kosong setelah pembersihan.");
      return ok({ responded: false, reason: "llm-error" });
    }
    reply = stripNamePrefix(reply, target.name);

    const webhookMessageId = await this.webhooks.send(input.channelId, {
      username: target.name,
      avatarUrl: target.avatarUrl,
      content: reply,
    });
    await this.history.push(input.sessionKey, {
      speakerName: target.name,
      isAi: true,
      content: capTurn(reply),
      timestamp: Date.now(),
    });
    await this.attribution.set({
      webhookMessageId,
      guildId: input.guildId,
      channelId: input.channelId,
      sessionKey: input.sessionKey,
      authorId: null,
      characterId: target.id,
      characterName: target.name,
      isAi: true,
      model: this.llm.model,
    });
    if (input.content.length >= 40 && queryVector.length) {
      await this.repo.addLore(target.id, [
        {
          chunkText: `[Memori percakapan] ${input.authorName} berkata: ${input.content}`,
          sourceUrl: "episodic-memori",
          embedding: queryVector,
        },
      ]);
    }
    await this.events.publish("AiCharacterRepliedEvent", {
      guildId: input.guildId,
      channelId: input.channelId,
      threadId: input.threadId,
      sessionKey: input.sessionKey,
      messageId: webhookMessageId,
      aiCharacterId: target.id,
      characterName: target.name,
      model: this.llm.model,
      content: reply,
    });

    return ok({
      responded: true,
      reply: { aiCharacterId: target.id, characterName: target.name, model: this.llm.model, content: reply },
    });
  }

  private async pickTarget(
    input: GenerateReplyInput,
    active: Awaited<ReturnType<IAiCharacterRepository["listActiveInSession"]>>,
  ): Promise<(typeof active)[number] | null> {
    if (input.referencedMessageId) {
      const ref = await this.attribution.get(input.referencedMessageId);
      const refMatch = ref?.isAi ? active.find((c) => c.id === ref.characterId) : undefined;
      if (refMatch) return refMatch;
    }
    const lower = input.content.toLowerCase();
    const mentioned = active.find((c) => lower.includes(c.name.toLowerCase()));
    if (mentioned) return mentioned;

    return this.findActiveModeCharacter(input.guildId, input.sessionKey, active);
  }

  private async findActiveModeCharacter(
    guildId: string,
    sessionKey: string,
    active: Awaited<ReturnType<IAiCharacterRepository["listActiveInSession"]>>,
  ): Promise<(typeof active)[number] | null> {
    for (const character of active) {
      const binding = await this.repo.findBinding(guildId, sessionKey, character.id);
      if (binding?.mode === "ACTIVE") return character;
    }
    return null;
  }
}
