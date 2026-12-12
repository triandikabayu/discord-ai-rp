import { EmbedBuilder } from "discord.js";
import type { CharacterListView } from "../../../application/dtos.ts";

export const EMBED_COLORS = {
  persona: 0x8b5cf6,
  aiPersona: 0xec4899,
  scene: 0x3b82f6,
  success: 0x10b981,
  error: 0x6b7280,
} as const;

export const personaListEmbed = (views: CharacterListView[]) =>
  new EmbedBuilder()
    .setColor(EMBED_COLORS.persona)
    .setTitle("Karakter Pemain")
    .setDescription(
      views.length === 0
        ? "Belum ada karakter. Pakai `/char create` untuk membuat satu."
        : views
            .map(
              (v) =>
                `**${v.displayName}** — tag: \`${v.tag ? `${v.tag.prefix ?? ""}text${v.tag.suffix ?? ""}` : "-"}\``,
            )
            .join("\n"),
    );

export const characterProfileEmbed = (view: CharacterListView) =>
  new EmbedBuilder()
    .setColor(EMBED_COLORS.persona)
    .setTitle(view.displayName)
    .setThumbnail(view.avatarUrl)
    .addFields(
      {
        name: "Proxy Tag",
        value: view.tag ? `\`${view.tag.prefix ?? ""}text${view.tag.suffix ?? ""}\`` : "-",
      },
      { name: "Bio", value: view.bio || "-" },
    );
