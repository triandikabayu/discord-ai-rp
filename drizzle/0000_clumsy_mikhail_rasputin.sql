CREATE EXTENSION IF NOT EXISTS vector;

CREATE SCHEMA "ai_persona";
--> statement-breakpoint
CREATE SCHEMA "persona";
--> statement-breakpoint
CREATE SCHEMA "guild_config";
--> statement-breakpoint
CREATE SCHEMA "proxy";
--> statement-breakpoint
CREATE TABLE "ai_persona"."ai_characters" (
	"id" uuid PRIMARY KEY NOT NULL,
	"guild_id" varchar(32) NOT NULL,
	"name" varchar(80) NOT NULL,
	"avatar_url" text,
	"source_url" text,
	"behavior_profile" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_persona"."lore_embeddings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"guild_id" varchar(32) NOT NULL,
	"ai_character_id" uuid NOT NULL,
	"chunk_text" text NOT NULL,
	"source_url" text,
	"embedding" vector(768) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_persona"."session_bindings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"guild_id" varchar(32) NOT NULL,
	"session_key" varchar(100) NOT NULL,
	"ai_character_id" uuid NOT NULL,
	"mode" varchar(10) DEFAULT 'PASSIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "persona"."character_personas" (
	"id" uuid PRIMARY KEY NOT NULL,
	"guild_id" varchar(32) NOT NULL,
	"owner_id" varchar(32) NOT NULL,
	"display_name" varchar(80) NOT NULL,
	"avatar_url" text,
	"bio" text DEFAULT '' NOT NULL,
	"proxy_tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guild_config"."settings" (
	"guild_id" varchar(32) PRIMARY KEY NOT NULL,
	"rp_channel_blacklist" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ooc_prefixes" jsonb DEFAULT '["//","(("]'::jsonb NOT NULL,
	"max_active_npcs" integer DEFAULT 3 NOT NULL,
	"moderator_role_id" varchar(32),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "proxy"."proxied_message_records" (
	"id" uuid PRIMARY KEY NOT NULL,
	"guild_id" varchar(32) NOT NULL,
	"channel_id" varchar(32) NOT NULL,
	"session_key" varchar(100) NOT NULL,
	"webhook_message_id" varchar(32) NOT NULL,
	"original_message_id" varchar(32),
	"author_id" varchar(32) NOT NULL,
	"character_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ai_characters_guild_name_idx" ON "ai_persona"."ai_characters" USING btree ("guild_id","name");--> statement-breakpoint
CREATE INDEX "lore_embeddings_character_idx" ON "ai_persona"."lore_embeddings" USING btree ("ai_character_id");--> statement-breakpoint
CREATE INDEX "lore_embeddings_hnsw_idx" ON "ai_persona"."lore_embeddings" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "session_bindings_session_idx" ON "ai_persona"."session_bindings" USING btree ("session_key");--> statement-breakpoint
CREATE INDEX "character_personas_owner_idx" ON "persona"."character_personas" USING btree ("guild_id","owner_id");--> statement-breakpoint
CREATE INDEX "proxied_message_records_webhook_msg_idx" ON "proxy"."proxied_message_records" USING btree ("webhook_message_id");