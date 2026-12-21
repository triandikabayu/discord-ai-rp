import { uniqueIndex, index, integer, jsonb, pgSchema, text, timestamp, uuid, varchar, vector } from "drizzle-orm/pg-core";

export const aiPersonaSchema = pgSchema("ai_persona");

export const aiCharacters = aiPersonaSchema.table(
  "ai_characters",
  {
    id: uuid("id").primaryKey(),
    guildId: varchar("guild_id", { length: 32 }).notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    avatarUrl: text("avatar_url"),
    sourceUrl: text("source_url"),
    behaviorProfile: jsonb("behavior_profile").$type<import("../../../domain/value-objects/behavior-profile.ts").BehaviorProfileProps>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
  },
  (t) => [index("ai_characters_guild_name_idx").on(t.guildId, t.name)],
);

export const sessionBindings = aiPersonaSchema.table(
  "session_bindings",
  {
    id: uuid("id").primaryKey(),
    guildId: varchar("guild_id", { length: 32 }).notNull(),
    sessionKey: varchar("session_key", { length: 100 }).notNull(),
    aiCharacterId: uuid("ai_character_id").notNull(),
    mode: varchar("mode", { length: 10 }).notNull().default("PASSIVE"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("session_bindings_session_idx").on(t.sessionKey)],
);

export const loreEmbeddings = aiPersonaSchema.table(
  "lore_embeddings",
  {
    id: uuid("id").primaryKey(),
    guildId: varchar("guild_id", { length: 32 }).notNull(),
    aiCharacterId: uuid("ai_character_id").notNull(),
    chunkText: text("chunk_text").notNull(),
    sourceUrl: text("source_url"),
    // ponytail: dimension baked at migration time (768 = nomic-embed-text); switch model -> new migration
    embedding: vector("embedding", { dimensions: 768 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("lore_embeddings_character_idx").on(t.aiCharacterId),
    index("lore_embeddings_hnsw_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
  ],
);

export type AiCharacterRow = typeof aiCharacters.$inferSelect;
export type AiCharacterInsert = typeof aiCharacters.$inferInsert;
export type SessionBindingRow = typeof sessionBindings.$inferSelect;
export type SessionBindingInsert = typeof sessionBindings.$inferInsert;
export type LoreEmbeddingRow = typeof loreEmbeddings.$inferSelect;
export type LoreEmbeddingInsert = typeof loreEmbeddings.$inferInsert;

const memoryScope = () => ({
  id: uuid("id").primaryKey().defaultRandom(),
  guildId: varchar("guild_id", { length: 32 }).notNull(),
  sessionKey: varchar("session_key", { length: 100 }).notNull(),
  characterId: uuid("ai_character_id").notNull(),
  playerId: varchar("player_id", { length: 64 }).notNull(),
});

export const relationships = aiPersonaSchema.table("relationships", {
  ...memoryScope(),
  state: jsonb("state").$type<import("../../../domain/services/character-memory.ts").Relationship>().notNull(),
}, t => [uniqueIndex("relationship_scope").on(t.guildId, t.sessionKey, t.characterId, t.playerId)]);

export const memories = aiPersonaSchema.table("memories", {
  ...memoryScope(),
  topic: text("topic").notNull(),
  content: text("content").notNull(),
  embedding: vector("embedding", { dimensions: 768 }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("memory_topic").on(t.guildId, t.sessionKey, t.characterId, t.playerId, t.topic),
]);
