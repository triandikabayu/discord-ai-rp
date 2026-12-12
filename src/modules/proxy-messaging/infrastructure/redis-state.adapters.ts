import type { Redis } from "ioredis";
import type {
  AttributionRecord,
  IAttributionPort,
  IAutoProxyStatePort,
  AutoProxyState,
} from "../../../shared-kernel/ports.ts";

const autoproxyKey = (sessionKey: string, userId: string): string => `autoproxy:${sessionKey}:${userId}`;
const attributionKey = (webhookMessageId: string): string => `attribution:${webhookMessageId}`;

export class RedisAutoProxyStatePort implements IAutoProxyStatePort {
  constructor(private readonly redis: Redis) {}

  async get(sessionKey: string, userId: string): Promise<AutoProxyState | null> {
    const raw = await this.redis.get(autoproxyKey(sessionKey, userId));
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AutoProxyState;
    } catch {
      return null;
    }
  }

  async set(sessionKey: string, userId: string, state: AutoProxyState): Promise<void> {
    await this.redis.set(autoproxyKey(sessionKey, userId), JSON.stringify(state));
  }
}

export class RedisAttributionPort implements IAttributionPort {
  constructor(private readonly redis: Redis) {}

  async set(record: AttributionRecord): Promise<void> {
    await this.redis.set(attributionKey(record.webhookMessageId), JSON.stringify(record));
  }

  async get(webhookMessageId: string): Promise<AttributionRecord | null> {
    const raw = await this.redis.get(attributionKey(webhookMessageId));
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AttributionRecord;
    } catch {
      return null;
    }
  }

  async delete(webhookMessageId: string): Promise<void> {
    await this.redis.del(attributionKey(webhookMessageId));
  }
}
