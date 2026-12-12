import { index, integer, jsonb, pgSchema, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const personaSchema = pgSchema("persona");

export const characterPersonas = personaSchema.table(
  "character_personas",
  {
    id: uuid("id").primaryKey(),
    guildId: varchar("guild_id", { length: 32 }).notNull(),
    ownerId: varchar("owner_id", { length: 32 }).notNull(),
    displayName: varchar("display_name", { length: 80 }).notNull(),
    avatarUrl: text("avatar_url"),
    bio: text("bio").notNull().default(""),
    proxyTags: jsonb("proxy_tags")
      .$type<{ prefix: string | null; suffix: string | null }[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
  },
  (t) => [index("character_personas_owner_idx").on(t.guildId, t.ownerId)],
);

// ponytail: PK is uuid v4 (randomUUID); upgrade path: pg18 uuidv7() or uuidv7 pkg when v7 ordering matters
export type CharacterPersonaRow = typeof characterPersonas.$inferSelect;
export type CharacterPersonaInsert = typeof characterPersonas.$inferInsert;
