import type { Redis } from "ioredis";
import type { ISessionHistoryPort } from "../../../application/ports/session-history.port.ts";
import type { ChatTurn } from "../../../domain/services/persona-prompt-assembler.service.ts";

const WINDOW = 20;
const TTL_SECONDS = 24 * 60 * 60;

const key = (sessionKey: string): string => `session:history:${sessionKey}`;

export class RedisSessionHistoryRepository implements ISessionHistoryPort {
  constructor(private readonly redis: Redis) {}

  async scene(session: string): Promise<string> {
    return await this.redis.get("scene:" + session) ?? "";
  }

  async setScene(session: string, description: string): Promise<void> {
    const tx = this.redis.multi().del(key(session));
    if (description) tx.set("scene:" + session, description);
    else tx.del("scene:" + session);
    await tx.exec();
  }

  async replaceLast(session: string, turn: ChatTurn): Promise<void> {
    await this.redis.lset(key(session), -1, JSON.stringify(turn));
  }

  async push(sessionKey: string, turn: ChatTurn): Promise<void> {
    const k = key(sessionKey);
    await this.redis
      .multi()
      .rpush(k, JSON.stringify(turn))
      .ltrim(k, -WINDOW, -1)
      .expire(k, TTL_SECONDS)
      .exec();
  }

  async list(sessionKey: string): Promise<ChatTurn[]> {
    const raw = await this.redis.lrange(key(sessionKey), 0, -1);
    const turns: ChatTurn[] = [];
    for (const item of raw) {
      try {
        turns.push(JSON.parse(item) as ChatTurn);
      } catch {
        continue;
      }
    }
    return turns;
  }
}
