import { MessageFlags } from "discord.js";
import { EmbedBuilder, type ModalSubmitInteraction } from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";

export const handleEditRpMessageSubmit = async (interaction: ModalSubmitInteraction, ctx: AppContext): Promise<void> => {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const [, , webhookMessageId, channelId] = interaction.customId.split(":");
  const content = interaction.fields.getTextInputValue("proxy:content");
  if (!webhookMessageId || !channelId) return;
  const attribution = await ctx.attribution.get(webhookMessageId);
  if (!attribution || (attribution.authorId && attribution.authorId !== interaction.user.id)) {
    await interaction.editReply({
      embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Kamu bukan pemilik pesan ini.")],
    });
    return;
  }
  try {
    await ctx.webhooks.edit(channelId, webhookMessageId, content);
  } catch {
    await interaction.editReply({
      embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Gagal mengedit pesan webhook.")],
    });
    return;
  }
  await interaction.editReply({
    embeds: [new EmbedBuilder().setColor(EMBED_COLORS.success).setDescription("Pesan RP diedit.")],
  });
};
