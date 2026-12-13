import { MessageFlags } from "discord.js";
import { EmbedBuilder, type ModalSubmitInteraction } from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { ProxyTag } from "../../../domain/value-objects/proxy-tag.ts";
import { EMBED_COLORS } from "../presenters/persona.presenter.ts";

export const handleCharCreateSubmit = async (interaction: ModalSubmitInteraction, ctx: AppContext): Promise<void> => {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const tagInput = interaction.fields.getTextInputValue("persona:tag");
  const tag = ProxyTag.fromUserInput(tagInput);
  if (!tag.ok) {
    await interaction.editReply({ embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(tag.error)] });
    return;
  }
  const result = await ctx.personas.createCharacter({
    // ponytail: DM scope = user id
    guildId: interaction.guildId ?? interaction.user.id,
    ownerId: interaction.user.id,
    displayName: interaction.fields.getTextInputValue("persona:name"),
    avatarUrl: interaction.fields.getTextInputValue("persona:avatar") || undefined,
    bio: interaction.fields.getTextInputValue("persona:bio") || "",
    proxyTag: { prefix: tag.value.prefix, suffix: tag.value.suffix },
  });
  if (!result.ok) {
    await interaction.editReply({ embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(result.error)] });
    return;
  }
  await interaction.editReply({
    embeds: [new EmbedBuilder().setColor(EMBED_COLORS.success).setDescription(`Karakter tersimpan. Coba kirim pesan dengan tag \`${tagInput}\`.`)],
  });
};

export const handleCharEditSubmit = async (interaction: ModalSubmitInteraction, ctx: AppContext): Promise<void> => {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const characterId = interaction.customId.split(":")[2] ?? "";
  const tagInput = interaction.fields.getTextInputValue("persona:tag");
  const tag = ProxyTag.fromUserInput(tagInput);
  if (!tag.ok) {
    await interaction.editReply({ embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(tag.error)] });
    return;
  }
  const avatar = interaction.fields.getTextInputValue("persona:avatar");
  const result = await ctx.personas.updateCharacter({
    // ponytail: DM scope = user id
    guildId: interaction.guildId ?? interaction.user.id,
    ownerId: interaction.user.id,
    characterId,
    displayName: interaction.fields.getTextInputValue("persona:name"),
    avatarUrl: avatar === "" ? null : avatar,
    bio: interaction.fields.getTextInputValue("persona:bio") || "",
    proxyTag: { prefix: tag.value.prefix, suffix: tag.value.suffix },
  });
  if (!result.ok) {
    await interaction.editReply({ embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(result.error)] });
    return;
  }
  await interaction.editReply({
    embeds: [new EmbedBuilder().setColor(EMBED_COLORS.success).setDescription("Karakter diperbarui.")],
  });
};
