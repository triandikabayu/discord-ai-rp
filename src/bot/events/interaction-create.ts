import { handleNpcButton } from "../../modules/ai-persona/presentation/discord/npc-button.ts";
import { logError } from "../log-error.ts";
import { MessageFlags } from "discord.js";
import { EmbedBuilder, type ApplicationCommandDataResolvable, type Client, type Interaction, type ModalSubmitInteraction } from "discord.js";
import type { AppContext } from "../context.ts";
import { charCommand } from "../../modules/character-persona/presentation/discord/commands/char.command.ts";
import { proxyCommand } from "../../modules/proxy-messaging/presentation/discord/commands/proxy.command.ts";
import { npcCommand } from "../../modules/ai-persona/presentation/discord/commands/npc.command.ts";
import { sceneCommand } from "../../modules/scene-session/presentation/discord/commands/scene.command.ts";
import { configCommand } from "../../modules/guild-config/presentation/discord/commands/config.command.ts";
import { deleteRpMessageMenu, editRpMessageMenu, whoPostedMenu } from "../../modules/proxy-messaging/presentation/discord/context-menus/rp-message.context-menus.ts";
import { handleCharCreateSubmit, handleCharEditSubmit } from "../../modules/character-persona/presentation/discord/modals/char.modals.ts";
import { handleEditRpMessageSubmit } from "../../modules/proxy-messaging/presentation/discord/modals/edit-rp-message.modal.ts";
import { handleNpcTrainSubmit } from "../../modules/ai-persona/presentation/discord/modals/npc-train.modal.ts";
import { EMBED_COLORS } from "../../modules/character-persona/presentation/discord/presenters/persona.presenter.ts";

type CommandModule = { data: { toJSON(): ApplicationCommandDataResolvable; name: string }; execute(interaction: never, ctx: AppContext): Promise<void> };

export const commandRegistry: CommandModule[] = [charCommand, proxyCommand, npcCommand, sceneCommand, configCommand, editRpMessageMenu, deleteRpMessageMenu, whoPostedMenu] as CommandModule[];

export function registerInteractions(client: Client, ctx: AppContext): void {
  client.on("interactionCreate", async (interaction: Interaction) => {
    try {
      if (interaction.isChatInputCommand() || interaction.isMessageContextMenuCommand()) {
        const command = commandRegistry.find((c) => c.data.name === interaction.commandName);
        if (!command) return;
        await command.execute(interaction as never, ctx);
        return;
      }
      if (interaction.isButton() && interaction.customId.startsWith("ai_persona:")) {
        await handleNpcButton(interaction, ctx);
        return;
      }
      if (interaction.isModalSubmit()) {
        await routeModalSubmit(interaction as ModalSubmitInteraction, ctx);
        return;
      }
    } catch (error) {
      logError("[interactionCreate]", error);
      const embed = new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Terjadi kesalahan tak terduga.");
      if (interaction.isRepliable()) {
        const payload = { embeds: [embed], flags: MessageFlags.Ephemeral as const };
        if (interaction.deferred && !interaction.replied) await interaction.editReply({ embeds: [embed] }).catch(() => undefined);
        else if (interaction.replied) await interaction.followUp(payload).catch(() => undefined);
        else await interaction.reply(payload).catch(() => undefined);
      }
    }
  });
}

async function routeModalSubmit(interaction: ModalSubmitInteraction, ctx: AppContext): Promise<void> {
  if (interaction.customId === "persona:create_submit") {
    await handleCharCreateSubmit(interaction, ctx);
    return;
  }
  if (interaction.customId.startsWith("persona:edit_submit:")) {
    await handleCharEditSubmit(interaction, ctx);
    return;
  }
  if (interaction.customId.startsWith("proxy:edit_msg_submit:")) {
    await handleEditRpMessageSubmit(interaction, ctx);
    return;
  }
  if (interaction.customId.startsWith("ai_persona:train_submit:")) {
    await handleNpcTrainSubmit(interaction, ctx);
  }
}
