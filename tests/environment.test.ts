import { afterEach, describe, expect, it, vi } from "vitest";
import { databaseUrl, redisUrl, numeric } from "../src/bot/environment.ts";

describe("Service configuration", () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it("builds credentials from components and preserves reserved characters", () => {
    const password = "test@:/#?%$";
    for (const [name, value] of Object.entries({
      DATABASE_URL: "", REDIS_URL: "", POSTGRES_USER: "user", POSTGRES_DB: "test",
      POSTGRES_PASSWORD: password, REDIS_PASSWORD: password, POSTGRES_PORT: "12345", REDIS_PORT: "12346",
    })) vi.stubEnv(name, value);
    const postgres = new URL(databaseUrl());
    const redis = new URL(redisUrl());
    expect([postgres.port, redis.port]).toEqual(["12345", "12346"]);
    expect(decodeURIComponent(postgres.password)).toBe(password);
    expect(decodeURIComponent(redis.password)).toBe(password);
  });

  it("honors explicit external URLs and fails closed on missing local passwords", () => {
    for (const [name, value] of Object.entries({
      DATABASE_URL: "postgres://example.invalid/db", REDIS_URL: "redis://example.invalid",
      POSTGRES_PASSWORD: "", REDIS_PASSWORD: "",
    })) vi.stubEnv(name, value);
    expect(databaseUrl()).toBe("postgres://example.invalid/db");
    expect(redisUrl()).toBe("redis://example.invalid");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("REDIS_URL", "");
    expect(databaseUrl).toThrow("POSTGRES_PASSWORD");
    expect(redisUrl).toThrow("REDIS_PASSWORD");
  });

  it("rejects dimensions incompatible with the vector schema", () => {
    vi.stubEnv("EMBED_DIMENSIONS", "384");
    expect(() => numeric("EMBED_DIMENSIONS", 768, 768, 768)).toThrow("EMBED_DIMENSIONS");
  });
});
