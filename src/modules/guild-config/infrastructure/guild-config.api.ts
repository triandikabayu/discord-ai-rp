import { eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { IGuildConfigPublicApi, GuildSettings } from "../public-api.ts";
import { ok, type Result } from "../../../shared-kernel/result.ts";
import { guildSettings } from "./persistence/schemas/guild-config.schema.ts";

type Db = NodePgDatabase<Record<string, never>>;

const DEFAULTS: Omit<GuildSettings, "guildId"> = {
  rpChannelBlacklist: [],
  rpChannelWhitelist: [],
  oocPrefixes: ["//", "(("],
  maxActiveNpcs: 3,
  moderatorRoleId: null,
};

export class GuildConfigPublicApi implements IGuildConfigPublicApi {
  constructor(private readonly db: Db) {}

  async get(guildId: string): Promise<GuildSettings> {
    const rows = await this.db.select().from(guildSettings).where(eq(guildSettings.guildId, guildId)).limit(1);
    const row = rows[0];
    if (!row) return { guildId, ...DEFAULTS };
    return {
      guildId: row.guildId,
      rpChannelBlacklist: row.rpChannelBlacklist,
      rpChannelWhitelist: row.rpChannelWhitelist,
      oocPrefixes: row.oocPrefixes,
      maxActiveNpcs: row.maxActiveNpcs,
      moderatorRoleId: row.moderatorRoleId,
    };
  }

  async setModeratorRole(guildId: string, roleId: string | null): Promise<Result<void, string>> {
    await this.db
      .insert(guildSettings)
      .values({ guildId, moderatorRoleId: roleId })
      .onConflictDoUpdate({
        target: guildSettings.guildId,
        set: { moderatorRoleId: roleId, updatedAt: sql`now()` },
      });
    return ok(undefined);
  }

  async setChannelBlacklist(guildId: string, channelIds: string[]): Promise<Result<void, string>> {
    await this.db
      .insert(guildSettings)
      .values({ guildId, rpChannelBlacklist: channelIds })
      .onConflictDoUpdate({
        target: guildSettings.guildId,
        set: { rpChannelBlacklist: channelIds, updatedAt: sql`now()` },
      });
    return ok(undefined);
  }

  async setChannelWhitelist(guildId: string, channelIds: string[]): Promise<Result<void, string>> {
    await this.db
      .insert(guildSettings)
      .values({ guildId, rpChannelWhitelist: channelIds })
      .onConflictDoUpdate({
        target: guildSettings.guildId,
        set: { rpChannelWhitelist: channelIds, updatedAt: sql`now()` },
      });
    return ok(undefined);
  }
}
