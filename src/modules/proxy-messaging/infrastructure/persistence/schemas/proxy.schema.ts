import { index, integer, pgSchema, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const proxySchema = pgSchema("proxy");

export const proxiedMessageRecords = proxySchema.table(
  "proxied_message_records",
  {
    id: uuid("id").primaryKey(),
    guildId: varchar("guild_id", { length: 32 }).notNull(),
    channelId: varchar("channel_id", { length: 32 }).notNull(),
    sessionKey: varchar("session_key", { length: 100 }).notNull(),
    webhookMessageId: varchar("webhook_message_id", { length: 32 }).notNull(),
    originalMessageId: varchar("original_message_id", { length: 32 }),
    authorId: varchar("author_id", { length: 32 }).notNull(),
    characterId: uuid("character_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
  },
  (t) => [index("proxied_message_records_webhook_msg_idx").on(t.webhookMessageId)],
);

export type ProxiedMessageRecordRow = typeof proxiedMessageRecords.$inferSelect;
export type ProxiedMessageRecordInsert = typeof proxiedMessageRecords.$inferInsert;
