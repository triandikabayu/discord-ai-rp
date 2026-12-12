try {
  process.loadEnvFile();
} catch {
  // .env optional when env vars come from the shell
}

export const config = {
  discordToken: required("DISCORD_TOKEN"),
  discordGuildId: optional("DISCORD_GUILD_ID"),
  databaseUrl: optional("DATABASE_URL") ?? "postgres://postgres:postgres@localhost:5432/dc_ai_bot",
  redisUrl: optional("REDIS_URL") ?? "redis://localhost:6379",
  llmBaseUrl: optional("LLM_BASE_URL") ?? "http://localhost:11434/v1",
  llmModel: optional("LLM_MODEL") ?? "gemma-4-12b-q4_k_m",
  llmApiKey: optional("LLM_API_KEY"),
  embedModel: optional("EMBED_MODEL") ?? "nomic-embed-text",
  embedDimensions: Number(optional("EMBED_DIMENSIONS") ?? 768),
};

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var: ${name}`);
  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value : undefined;
}
