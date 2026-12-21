import type { ButtonInteraction, ChatInputCommandInteraction, ModalSubmitInteraction } from "discord.js";
import type { AppContext } from "./context.ts";

export async function canManageScene(interaction: ButtonInteraction | ChatInputCommandInteraction | ModalSubmitInteraction, ctx: AppContext) {
  if (!interaction.guildId || interaction.memberPermissions?.has("ManageMessages")) return true;
  const { moderatorRoleId } = await ctx.guildConfig.get(interaction.guildId);
  return Boolean(moderatorRoleId && interaction.guild?.members.cache.get(interaction.user.id)?.roles.cache.has(moderatorRoleId));
}
