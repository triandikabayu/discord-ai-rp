import { canManageScene } from "../../../../../bot/scene-permissions.ts";
import { MessageFlags } from "discord.js";
import { EmbedBuilder, type ModalSubmitInteraction } from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";

export const handleNpcTrainSubmit = async (interaction: ModalSubmitInteraction, ctx: AppContext): Promise<void> => {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  if (!await canManageScene(interaction, ctx)) {
    await interaction.editReply("Latihan NPC khusus moderator.");
    return;
  }
  const kind = interaction.customId.split(":")[3] ?? "lore";
  const aiCharacterId = interaction.customId.split(":")[2] ?? "";
  const lore = interaction.fields.getTextInputValue("ai_persona:lore");
  const result = await ctx.train.execute(interaction.guildId ?? interaction.user.id, aiCharacterId, lore, kind);
  if (!result.ok) {
    await interaction.editReply({ embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(result.error)] });
    return;
  }
  await interaction.editReply({
    embeds: [
      new EmbedBuilder()
        .setColor(EMBED_COLORS.success)
        .setDescription(kind === "lore" ? `${result.value.addedChunks} potongan lore tersimpan.` : "Profil karakter diperbarui."),
    ],
  });
};
