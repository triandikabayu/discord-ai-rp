try {
  process.loadEnvFile();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

export function optional(name: string): string | undefined {
  return process.env[name]?.trim() ? process.env[name] : undefined;
}

export function required(name: string): string {
  const value = optional(name);
  if (!value) throw new Error(`Missing env var: ${name}`);
  return value;
}

export function numeric(name: string, fallback: number, min: number, max: number, integer = true): number {
  const value = Number(optional(name) ?? fallback);
  if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new Error(`Invalid env var: ${name}`);
  }
  return value;
}

export function databaseUrl(): string {
  const override = optional("DATABASE_URL");
  if (override) return override;
  const url = new URL("postgres://127.0.0.1");
  url.hostname = optional("POSTGRES_HOST") ?? "127.0.0.1";
  url.port = String(numeric("POSTGRES_PORT", 15432, 1, 65535));
  url.username = encodeURIComponent(required("POSTGRES_USER"));
  url.password = encodeURIComponent(required("POSTGRES_PASSWORD"));
  url.pathname = encodeURIComponent(required("POSTGRES_DB"));
  return url.href;
}

export function redisUrl(): string {
  const override = optional("REDIS_URL");
  if (override) return override;
  const url = new URL("redis://127.0.0.1");
  url.hostname = optional("REDIS_HOST") ?? "127.0.0.1";
  url.port = String(numeric("REDIS_PORT", 16379, 1, 65535));
  url.password = encodeURIComponent(required("REDIS_PASSWORD"));
  return url.href;
}
