import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } from "discord.js";
import type { BehaviorProfileInspection } from "../../../application/queries/inspect-behavior-profile.handler.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";
import type { SessionCharacterView } from "../../../application/dtos.ts";

export const behaviorSheetEmbed = (profile: BehaviorProfileInspection) =>
  new EmbedBuilder()
    .setColor(EMBED_COLORS.aiPersona)
    .setTitle(`${profile.name}`)
    .setThumbnail(profile.avatarUrl)
    .addFields(
      { name: "Identitas", value: profile.coreIdentity.slice(0, 800) },
      { name: "Gaya bicara", value: profile.speechStyle.slice(0, 800) },
      { name: "Gerak khas", value: profile.actionMannerisms.slice(0, 800) },
      {
        name: "Contoh Dialog",
        value: profile.fewShotExamples
          .slice(0, 3)
          .map((ex) => `- [${ex.context}] ${ex.dialogue}`)
          .join("\n").slice(0, 900) || "-",
      },
      { name: "Batasan Karakter", value: profile.inCharacterBoundaries.slice(0, 800) },
      {
        name: "Lore",
        value: `${profile.loreChunkCount} potongan tersimpan${profile.sourceUrl ? `\nSumber: ${profile.sourceUrl.slice(0, 500)}` : ""}`,
      },
    );

export const sessionNpcListEmbed = (views: SessionCharacterView[]) =>
  new EmbedBuilder()
    .setColor(EMBED_COLORS.scene)
    .setTitle("Karakter AI Aktif di Sesi Ini")
    .setDescription(
      views.length === 0
        ? "Tidak ada NPC AI aktif. Pakai `/npc summon`."
        : views.map((v) => `**${v.name}** (${v.mode === "ACTIVE" ? "aktif" : "pasif"}) — ${v.loreChunkCount} potongan lore`).join("\n"),
    );

export function profileActions(id: string) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("ai_persona:memory:" + id).setLabel("Ingatan tentangku").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("ai_persona:dialogue:" + id).setLabel("Latih dialog").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("ai_persona:list:" + id).setLabel("NPC di sini").setStyle(ButtonStyle.Secondary),
  );
}

export function trainModal(id: string, name: string, kind: string) {
  const labels: Record<string, string> = {
    dialogue: "Situasi | Dialog karakter",
    personality: "Gaya bicara baru",
    correction: "Batasan karakter baru",
  };
  const field = new TextInputBuilder()
    .setCustomId("ai_persona:lore")
    .setLabel(labels[kind] ?? "Lore tambahan")
    .setMaxLength(kind === "lore" ? 4000 : 800)
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true);
  return new ModalBuilder()
    .setCustomId(`ai_persona:train_submit:${id}:${kind}`)
    .setTitle(`Latih ${name.slice(0, 38)}`)
    .addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(field));
}
