import { index, integer, jsonb, pgSchema, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const guildConfigSchema = pgSchema("guild_config");

export const guildSettings = guildConfigSchema.table("settings", {
  guildId: varchar("guild_id", { length: 32 }).primaryKey(),
  rpChannelBlacklist: jsonb("rp_channel_blacklist").$type<string[]>().notNull().default([]),
  rpChannelWhitelist: jsonb("rp_channel_whitelist").$type<string[]>().notNull().default([]),
  oocPrefixes: jsonb("ooc_prefixes").$type<string[]>().notNull().default(["//", "(("]),
  maxActiveNpcs: integer("max_active_npcs").notNull().default(3),
  moderatorRoleId: varchar("moderator_role_id", { length: 32 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type GuildSettingsRow = typeof guildSettings.$inferSelect;
export type GuildSettingsInsert = typeof guildSettings.$inferInsert;
