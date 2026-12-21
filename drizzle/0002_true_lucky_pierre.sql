CREATE TABLE "ai_persona"."memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"guild_id" varchar(32) NOT NULL,
	"session_key" varchar(100) NOT NULL,
	"ai_character_id" uuid NOT NULL,
	"player_id" varchar(64) NOT NULL,
	"topic" text NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(768) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_persona"."relationships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"guild_id" varchar(32) NOT NULL,
	"session_key" varchar(100) NOT NULL,
	"ai_character_id" uuid NOT NULL,
	"player_id" varchar(64) NOT NULL,
	"state" jsonb NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "memory_topic" ON "ai_persona"."memories" USING btree ("guild_id","session_key","ai_character_id","player_id","topic");--> statement-breakpoint
CREATE UNIQUE INDEX "relationship_scope" ON "ai_persona"."relationships" USING btree ("guild_id","session_key","ai_character_id","player_id");