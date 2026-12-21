import { logError } from "./log-error.ts";
import { DrizzleMemoryRepository } from "../modules/ai-persona/infrastructure/persistence/repositories/drizzle-memory.repository.ts";
import { SessionTasks } from "../modules/ai-persona/application/commands/session-tasks.ts";
import { ManageSceneHandler } from "../modules/ai-persona/application/commands/manage-scene.handler.ts";
import { SetModeHandler } from "../modules/ai-persona/application/commands/set-mode.handler.ts";
import { ManageMemoryHandler } from "../modules/ai-persona/application/commands/manage-memory.handler.ts";
import { Client, GatewayIntentBits, Partials } from "discord.js";
import { Redis } from "ioredis";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { config } from "./config.ts";
import { EventBus } from "../shared-kernel/event-bus.ts";
import { CharacterPersonaPublicApi } from "../modules/character-persona/public-api.impl.ts";
import { DrizzleCharacterPersonaRepository } from "../modules/character-persona/infrastructure/persistence/repositories/drizzle-character-persona.repository.ts";
import { GuildConfigPublicApi } from "../modules/guild-config/infrastructure/guild-config.api.ts";
import { WebhookPoolAdapter } from "../modules/proxy-messaging/infrastructure/webhook-pool.adapter.ts";
import { DiscordMessageRemovalPort } from "../modules/proxy-messaging/infrastructure/discord-message-removal.port.ts";
import { RedisAutoProxyStatePort, RedisAttributionPort } from "../modules/proxy-messaging/infrastructure/redis-state.adapters.ts";
import { SendProxiedMessageHandler } from "../modules/proxy-messaging/application/commands/send-proxied-message.handler.ts";
import { DrizzleAiCharacterRepository } from "../modules/ai-persona/infrastructure/persistence/repositories/drizzle-ai-character.repository.ts";
import { DrizzleLoreEmbeddingRepository } from "../modules/ai-persona/infrastructure/persistence/repositories/drizzle-lore-embedding.repository.ts";
import { RedisSessionHistoryRepository } from "../modules/ai-persona/infrastructure/persistence/repositories/redis-session-history.repository.ts";
import { LocalOpenAiCompatibleAdapter } from "../modules/ai-persona/infrastructure/llm/local-openai-compatible.adapter.ts";
import { LocalEmbeddingAdapter } from "../modules/ai-persona/infrastructure/llm/local-embedding.adapter.ts";
import { InMemoryInferenceQueue } from "../modules/ai-persona/infrastructure/llm/in-memory-inference-queue.ts";
import { LoreFetcherAdapter } from "../modules/ai-persona/infrastructure/scrapers/lore-fetcher.adapter.ts";
import { SummonAndLearnCharacterHandler } from "../modules/ai-persona/application/commands/summon-and-learn.handler.ts";
import { GenerateCharacterReplyHandler } from "../modules/ai-persona/application/commands/generate-character-reply.handler.ts";
import { DismissCharacterHandler, ListActiveSessionCharactersHandler } from "../modules/ai-persona/application/commands/dismiss-and-list.handlers.ts";
import { TrainCharacterHandler } from "../modules/ai-persona/application/commands/train-character.handler.ts";
import { InspectBehaviorProfileHandler } from "../modules/ai-persona/application/queries/inspect-behavior-profile.handler.ts";
import { AiReplySubscriber } from "../modules/ai-persona/presentation/discord/subscribers/ai-reply.subscriber.ts";
import type { IAiCharacterRepository } from "../modules/ai-persona/domain/repositories/ai-character.repository.ts";
import type { AiCharacterPersona } from "../modules/ai-persona/domain/entities/ai-character-persona.ts";
import type { IAutoProxyStatePort, IAttributionPort, IWebhookDispatcherPort } from "../shared-kernel/ports.ts";
import type { IGuildConfigPublicApi } from "../modules/guild-config/public-api.ts";
import type { ICharacterPersonaPublicApi } from "../modules/character-persona/public-api.ts";
import type { EventBus as EventBusType } from "../shared-kernel/event-bus.ts";

export function createClient(): Client {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.DirectMessages,
      GatewayIntentBits.MessageContent,
    ],
    partials: [Partials.Channel],
  });
}

export function buildContext(client: Client) {
  const pool = new Pool({ connectionString: config.databaseUrl });
  const db = drizzle(pool);
  const redis = new Redis(config.redisUrl, {
    lazyConnect: false,
    maxRetriesPerRequest: 2,
  });
  redis.on("error", (error) => {
    logError("[redis]", error);
  });
  const events: EventBusType = new EventBus();

  const personas: ICharacterPersonaPublicApi = new CharacterPersonaPublicApi(
    new DrizzleCharacterPersonaRepository(db),
  );
  const guildConfig: IGuildConfigPublicApi = new GuildConfigPublicApi(db);
  const autoproxy: IAutoProxyStatePort = new RedisAutoProxyStatePort(redis);
  const webhooks: IWebhookDispatcherPort = new WebhookPoolAdapter(client, redis);
  const attribution: IAttributionPort = new RedisAttributionPort(redis);

  const aiRepo: IAiCharacterRepository = new DrizzleAiCharacterRepository(db);
  const loreRepo = new DrizzleLoreEmbeddingRepository(db);
  const history = new RedisSessionHistoryRepository(redis);
  const llm = new LocalOpenAiCompatibleAdapter(config.llmBaseUrl, config.llmModel, config.llmApiKey, config.llmTimeout);
  const embeddings = new LocalEmbeddingAdapter(config.llmBaseUrl, config.embedModel, config.embedDimensions, config.embedApiKey, config.embedTimeout);
  const memory = new DrizzleMemoryRepository(db);
  const tasks = new SessionTasks();
  const queue = new InMemoryInferenceQueue();

  const sendProxied = new SendProxiedMessageHandler(personas, autoproxy, webhooks, attribution, new DiscordMessageRemovalPort(client), events);
  const summonAndLearn = new SummonAndLearnCharacterHandler(aiRepo, new LoreFetcherAdapter(), llm, embeddings, history, webhooks, events, queue, attribution);
  const generateReply = new GenerateCharacterReplyHandler(aiRepo, loreRepo, llm, embeddings, history, queue, webhooks, attribution, events, memory, config.ragMinScore);
  const dismiss = new DismissCharacterHandler(aiRepo);
  const listActive = new ListActiveSessionCharactersHandler(aiRepo);
  const inspectProfile = new InspectBehaviorProfileHandler(aiRepo);
  const train = new TrainCharacterHandler(aiRepo, embeddings);

  new AiReplySubscriber(generateReply, client, tasks).register(events);

  return {
    client,
    events,
    personas,
    guildConfig,
    autoproxy,
    webhooks,
    attribution,
    sendProxied,
    summonAndLearn,
    generateReply,
    dismiss,
    listActive,
    inspectProfile,
    train,
    tasks,
    setMode: new SetModeHandler(aiRepo),
    manageMemory: new ManageMemoryHandler(memory),
    scene: new ManageSceneHandler(history, queue, llm),
    diagnostics: () => ({ model: llm.model, embedding: embeddings.model, pending: queue.pending }),
    findAiCharacter: (guildId: string, name: string): Promise<AiCharacterPersona | null> => aiRepo.findByName(guildId, name),
    close: async (): Promise<void> => {
      redis.disconnect();
      await pool.end();
    },
  };
}

export type AppContext = ReturnType<typeof buildContext>;
