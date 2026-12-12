import { err, ok, type Result } from "./result.ts";

const SNOWFLAKE = /^\d{17,20}$/;

export class GuildId {
  private constructor(readonly value: string) {}

  static create(raw: string): Result<GuildId, string> {
    if (!SNOWFLAKE.test(raw)) return err(`Invalid guild id: ${raw}`);
    return ok(new GuildId(raw));
  }
}

export class ChannelId {
  private constructor(readonly value: string) {}

  static create(raw: string): Result<ChannelId, string> {
    if (!SNOWFLAKE.test(raw)) return err(`Invalid channel id: ${raw}`);
    return ok(new ChannelId(raw));
  }
}

export class DiscordUserId {
  private constructor(readonly value: string) {}

  static create(raw: string): Result<DiscordUserId, string> {
    if (!SNOWFLAKE.test(raw)) return err(`Invalid user id: ${raw}`);
    return ok(new DiscordUserId(raw));
  }
}

export class SessionKey {
  private constructor(
    readonly guildId: string,
    readonly channelId: string,
    readonly threadId: string | undefined,
  ) {}

  static create(
    guildId: string,
    channelId: string,
    threadId?: string,
  ): Result<SessionKey, string> {
    if (!SNOWFLAKE.test(guildId)) return err(`Invalid guild id: ${guildId}`);
    if (!SNOWFLAKE.test(channelId)) return err(`Invalid channel id: ${channelId}`);
    if (threadId !== undefined && !SNOWFLAKE.test(threadId)) {
      return err(`Invalid thread id: ${threadId}`);
    }
    return ok(new SessionKey(guildId, channelId, threadId));
  }

  static parse(raw: string): Result<SessionKey, string> {
    const parts = raw.split(":");
    if (parts.length < 2 || parts.length > 3) {
      return err(`Invalid session key: ${raw}`);
    }
    const [guildId, channelId, threadId] = parts;
    return SessionKey.create(guildId!, channelId!, threadId || undefined);
  }

  toString(): string {
    return this.threadId
      ? `${this.guildId}:${this.channelId}:${this.threadId}`
      : `${this.guildId}:${this.channelId}`;
  }

  equals(other: SessionKey): boolean {
    return this.toString() === other.toString();
  }
}
