import { randomUUID } from "node:crypto";
import { err, ok, type Result } from "../../../../shared-kernel/result.ts";
import type { EventBus } from "../../../../shared-kernel/event-bus.ts";
import type { IInferenceQueuePort } from "../ports/inference-queue.port.ts";
import type { IAttributionPort, IWebhookDispatcherPort } from "../../../../shared-kernel/ports.ts";
import { BehaviorProfile, behaviorProfileJsonSchema } from "../../domain/value-objects/behavior-profile.ts";
import { AiCharacterPersona } from "../../domain/entities/ai-character-persona.ts";
import { MAX_AI_PER_SESSION } from "../../domain/entities/ai-character-persona.ts";
import type { IAiCharacterRepository } from "../../domain/repositories/ai-character.repository.ts";
import type { ILoreFetcherPort } from "../ports/lore-fetcher.port.ts";
import type { ILlmCompletionPort } from "../ports/llm-completion.port.ts";
import type { IEmbeddingGeneratorPort } from "../ports/embedding-generator.port.ts";
import type { ISessionHistoryPort } from "../ports/session-history.port.ts";
import type { SummonCharacterInput, SummonCharacterOutput } from "../dtos.ts";

const CHUNK_SIZE = 1200;

export function chunkText(text: string, size: number = CHUNK_SIZE): string[] {
  const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  if (!Number.isInteger(size) || size <= 0) throw new RangeError("Invalid chunk size");
  const sections = paragraphs.flatMap(p => Array.from(
    { length: Math.ceil(p.length / size) }, (_, i) => p.slice(i * size, (i + 1) * size),
  ));
  for (const paragraph of sections) {
    if (current.length + paragraph.length + 2 > size && current) {
      chunks.push(current.trim());
      current = "";
    }
    current += (current ? "\n\n" : "") + paragraph;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

const DISTILLATION_PROMPT = `You are a character behavior analyst. From the source material below, extract a structured behavior profile for roleplay purposes. Respond with ONLY a JSON object, no markdown fences, matching exactly this shape:
{"coreIdentity": string (max 150 words, background + motivation + base traits),
"worldviewAndRelationships": string (how they see the world, allies, enemies, strangers),
"speechStyle": string (pronouns and forms of address, sentence rhythm, humor, formality, dialect, vocabulary, punctuation, how emotion changes their speech),
"voice": {"vocabulary": string, "pronounStyle": string, "humorStyle": string, "sentenceRhythm": string, "emotionalExpression": string, "socialBehavior": string, "conflictResponse": string, "forbiddenPatterns": string} (one short phrase each),
"actionMannerisms": string (how their physical actions are narrated, e.g. "*leans against the stone wall while flipping a silver coin*"),
"fewShotExamples": [{"context": string, "dialogue": string}] (5 to 8 real dialogue anchors from the material),
"inCharacterBoundaries": string (what this character would never do or say, how they handle conflict and disagreement)}`;

function repairJson(text: string): string {
  return text
    .replace(/[\u201c\u201d\u201e]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/,(\s*[}\]])/g, "$1")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ");
}

function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1]! : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  const raw = start >= 0 && end > start ? candidate.slice(start, end + 1) : candidate;
  try {
    JSON.parse(raw);
    return raw;
  } catch {
    return repairJson(raw);
  }
}

function extractEnvelope(text: string, key: string): string {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (typeof parsed[key] === "string" && (parsed[key] as string).trim()) return (parsed[key] as string).trim();
  } catch {
    // bukan JSON → kosongkan, fallback ke teks default
  }
  return "";
}

export class SummonAndLearnCharacterHandler {
  constructor(
    private readonly repo: IAiCharacterRepository,
    private readonly fetcher: ILoreFetcherPort,
    private readonly llm: ILlmCompletionPort,
    private readonly embeddings: IEmbeddingGeneratorPort,
    private readonly history: ISessionHistoryPort,
    private readonly webhooks: IWebhookDispatcherPort,
    private readonly events: EventBus,
    private readonly queue: IInferenceQueuePort,
    private readonly attribution: IAttributionPort,
  ) {}

  async execute(input: SummonCharacterInput): Promise<Result<SummonCharacterOutput, string>> {
    const active = await this.repo.listActiveInSession(input.guildId, input.sessionKey);
    const existing = await this.repo.findByName(input.guildId, input.name);
    if (existing) {
      const alreadyBound = active.some((c) => c.id === existing.id);
      if (!alreadyBound) {
        if (active.length >= MAX_AI_PER_SESSION) {
          return err(`Maksimal ${MAX_AI_PER_SESSION} karakter AI aktif per sesi.`);
        }
        await this.repo.bindSession(input.guildId, input.sessionKey, existing.id, "PASSIVE");
      }
      const greeting = await this.greet(input.sessionKey, existing.name, existing.profile.toJSON());
      await this.sendGreeting(input, existing.id, existing.name, existing.avatarUrl, greeting);
      return ok({
        aiCharacterId: existing.id,
        name: existing.name,
        avatarUrl: existing.avatarUrl,
        loreChunkCount: existing.loreChunkCount,
        greeting,
        learnedFrom: existing.sourceUrl ? "wiki" : "llm-baseline",
      });
    }

    if (active.length >= MAX_AI_PER_SESSION) return err(`Maksimal ${MAX_AI_PER_SESSION} karakter AI aktif per sesi.`);
    const lore = await this.fetcher.fetchCharacterLore(input.name, input.wikiUrl);

    const rawProfile = await this.queue.run(() => this.llm.complete(
      [
        { role: "system", content: DISTILLATION_PROMPT },
        { role: "user", content: `Character name: ${input.name}\n\nSource material:\n${lore.biographyText.slice(0, 24000)}\n\nQuotes:\n${lore.quotes.join("\n").slice(0, 4000)}` },
      ],
      2400,
      behaviorProfileJsonSchema, 0.25,
    ));
    const profile = BehaviorProfile.fromRawJson(extractJson(rawProfile));
    if (!profile.ok) {
      return err(`Gagal mengekstrak BehaviorProfile: ${profile.error}`);
    }

    const chunks = [
      ...chunkText(lore.biographyText),
      ...lore.quotes.filter((q) => q.trim()).map((q) => `[Quote] ${q.trim()}`),
    ];
    if (chunks.length === 0) chunks.push(`${input.name}: (no lore text retrieved, baseline LLM knowledge only)`);

    const vectors = await this.embeddings.embed(chunks);
    if (vectors.length !== chunks.length) {
      return err(`Embedding tidak lengkap: ${vectors.length}/${chunks.length} chunk. Cek model embedding di LM Studio.`);
    }
    const loreChunks = chunks.map((chunkText, i) => ({
      chunkText,
      sourceUrl: lore.sourceUrl,
      embedding: vectors[i] ?? [],
    }));

    const character = AiCharacterPersona.create({
      id: randomUUID(),
      guildId: input.guildId,
      name: input.name,
      avatarUrl: input.avatarUrl ?? null,
      sourceUrl: lore.sourceUrl,
      profile: profile.value,
      loreChunkCount: loreChunks.length,
      version: 1,
    });
    if (!character.ok) return err(character.error);

    await this.repo.saveWithLore(character.value, loreChunks);
    await this.repo.bindSession(input.guildId, input.sessionKey, character.value.id, "PASSIVE");

    const greeting = await this.greet(input.sessionKey, character.value.name, profile.value.toJSON());
    await this.sendGreeting(input, character.value.id, character.value.name, character.value.avatarUrl, greeting);

    return ok({
      aiCharacterId: character.value.id,
      name: character.value.name,
      avatarUrl: character.value.avatarUrl,
      loreChunkCount: loreChunks.length,
      greeting,
      learnedFrom: lore.sourceUrl ? "wiki" : "llm-baseline",
    });
  }

  private async greet(session: string, name: string, profileJson: unknown): Promise<string> {
    try {
      const scene = await this.history.scene(session);
      const raw = await this.queue.run(() => this.llm.complete(
        [
          {
            role: "system",
            content: `You are ${name}. Stay in character. ${JSON.stringify(profileJson).slice(0, 4000)}\nSambut scene roleplay ini sesuai gaya bicara karakter (terjemahkan gayanya ke bahasa yang dipakai di scene). Satu kalimat pembuka in-character. Aksi *singkat* opsional. Tanpa menyebut AI. Tanpa penjelasan atau proses berpikir.`,
          },
          { role: "user", content: `Masuki adegan berikut. Latar: ${scene || "belum ditentukan"}` },
        ],
        200,
        { type: "object", properties: { greeting: { type: "string" } }, required: ["greeting"], additionalProperties: false },
      ));
      const greeting = extractEnvelope(raw, "greeting");
      return greeting || `*${name} muncul di tengah keramaian scene.* ...Hm? Ada apa-apa di sini, ternyata.`;
    } catch {
      return `*${name} muncul di tengah keramaian scene.* ...Hm? Ada apa-apa di sini, ternyata.`;
    }
  }

  private async sendGreeting(
    input: SummonCharacterInput,
    aiCharacterId: string,
    name: string,
    avatarUrl: string | null,
    greeting: string,
  ): Promise<void> {
    const webhookMessageId = await this.webhooks.send(input.threadId ?? input.channelId, {
      username: name,
      avatarUrl,
      content: greeting,
    });
    await this.attribution.set({
      webhookMessageId, guildId: input.guildId, sessionKey: input.sessionKey, channelId: input.channelId,
      authorId: null, characterId: aiCharacterId, characterName: name, isAi: true, model: this.llm.model,
    });
    await this.history.push(input.sessionKey, {
      speakerId: aiCharacterId, messageId: webhookMessageId,
      speakerName: name,
      isAi: true,
      content: greeting,
      timestamp: Date.now(),
    });
    await this.events.publish("AiCharacterRepliedEvent", {
      guildId: input.guildId,
      channelId: input.channelId,
      threadId: input.threadId,
      sessionKey: input.sessionKey,
      messageId: webhookMessageId,
      aiCharacterId,
      characterName: name,
      model: this.llm.model,
      content: greeting,
    });
  }
}
