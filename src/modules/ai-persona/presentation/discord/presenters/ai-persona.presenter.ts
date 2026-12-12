import { EmbedBuilder } from "discord.js";
import type { BehaviorProfileInspection } from "../../../application/queries/inspect-behavior-profile.handler.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";
import type { SessionCharacterView } from "../../../application/dtos.ts";

export const behaviorSheetEmbed = (profile: BehaviorProfileInspection) =>
  new EmbedBuilder()
    .setColor(EMBED_COLORS.aiPersona)
    .setTitle(`Behavior Sheet: ${profile.name}`)
    .setThumbnail(profile.avatarUrl)
    .addFields(
      { name: "Core Identity", value: profile.coreIdentity.slice(0, 1024) },
      { name: "Speech Style", value: profile.speechStyle.slice(0, 1024) },
      { name: "Action Mannerisms", value: profile.actionMannerisms.slice(0, 1024) },
      {
        name: "Contoh Dialog",
        value: profile.fewShotExamples
          .slice(0, 3)
          .map((ex) => `- [${ex.context}] ${ex.dialogue}`)
          .join("\n") || "-",
      },
      { name: "Batasan Karakter", value: profile.inCharacterBoundaries.slice(0, 1024) },
      {
        name: "Lore",
        value: `${profile.loreChunkCount} chunks tersimpan${profile.sourceUrl ? `\nSumber: ${profile.sourceUrl}` : ""}`,
      },
    );

export const sessionNpcListEmbed = (views: SessionCharacterView[]) =>
  new EmbedBuilder()
    .setColor(EMBED_COLORS.scene)
    .setTitle("Karakter AI Aktif di Sesi Ini")
    .setDescription(
      views.length === 0
        ? "Tidak ada NPC AI aktif. Pakai `/npc summon`."
        : views.map((v) => `**${v.name}** (${v.mode}) — ${v.loreChunkCount} lore chunks`).join("\n"),
    );
