import { MessageFlags, type ButtonInteraction } from "discord.js";
import type { AppContext } from "../../../../bot/context.ts";
import { canManageScene } from "../../../../bot/scene-permissions.ts";
import { sessionNpcListEmbed, trainModal } from "./presenters/ai-persona.presenter.ts";

export async function handleNpcButton(interaction: ButtonInteraction, ctx: AppContext) {
  const [, action, characterId] = interaction.customId.split(":");
  if (!characterId) return;
  const guildId = interaction.guildId ?? interaction.user.id;
  const room = interaction.channel?.isThread() ? interaction.channel.parentId + ":" + interaction.channelId : interaction.channelId;
  const sessionKey = guildId + ":" + room;
  if (action === "dialogue") {
    if (!await canManageScene(interaction, ctx)) {
      await interaction.reply({ content: "Latihan NPC khusus moderator.", flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.showModal(trainModal(characterId, "dialog NPC", "dialogue"));
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  if (action === "list") {
    const views = await ctx.listActive.execute(guildId, sessionKey);
    await interaction.editReply({ embeds: [sessionNpcListEmbed(views)] });
    return;
  }
  const scope = { guildId, sessionKey, characterId, playerId: interaction.user.id };
  const content = await ctx.tasks.run(sessionKey, () => ctx.manageMemory.execute(scope));
  await interaction.editReply({ content: content.slice(0, 2000), allowedMentions: { parse: [] } });
}
