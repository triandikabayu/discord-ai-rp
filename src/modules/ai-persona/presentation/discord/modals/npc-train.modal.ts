import { MessageFlags } from "discord.js";
import { EmbedBuilder, type ModalSubmitInteraction } from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";

export const handleNpcTrainSubmit = async (interaction: ModalSubmitInteraction, ctx: AppContext): Promise<void> => {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const aiCharacterId = interaction.customId.split(":")[2] ?? "";
  const lore = interaction.fields.getTextInputValue("ai_persona:lore");
  const result = await ctx.train.execute(interaction.guildId!, aiCharacterId, lore);
  if (!result.ok) {
    await interaction.editReply({ embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(result.error)] });
    return;
  }
  await interaction.editReply({
    embeds: [
      new EmbedBuilder()
        .setColor(EMBED_COLORS.success)
        .setDescription(`Lore tersimpan: ${result.value.addedChunks} chunk baru dipelajari.`),
    ],
  });
};
