import { databaseUrl, redisUrl, required, optional, numeric } from "./environment.ts";

export const config = {
  discordToken: required("DISCORD_TOKEN"),
  discordGuildId: optional("DISCORD_GUILD_ID"),
  databaseUrl: databaseUrl(),
  redisUrl: redisUrl(),
  llmTimeout: numeric("LLM_TIMEOUT_MS", 120000, 1, 600000),
  embedTimeout: numeric("EMBED_TIMEOUT_MS", 15000, 1, 600000),
  embedApiKey: optional("EMBED_API_KEY") ?? optional("LLM_API_KEY"),
  ragMinScore: numeric("RAG_MIN_SCORE", 0.45, -1, 1, false),
  llmBaseUrl: optional("LLM_BASE_URL") ?? "http://localhost:11434/v1",
  llmModel: optional("LLM_MODEL") ?? "gemma-4-12b-q4_k_m",
  llmApiKey: optional("LLM_API_KEY"),
  embedModel: optional("EMBED_MODEL") ?? "nomic-embed-text",
  embedDimensions: numeric("EMBED_DIMENSIONS", 768, 768, 768),
};
