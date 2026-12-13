import { MessageFlags } from "discord.js";
import { ActionRowBuilder, EmbedBuilder, MessageContextMenuCommandInteraction, ModalBuilder, TextInputBuilder, TextInputStyle } from "discord.js";
import { ApplicationCommandType, ContextMenuCommandBuilder } from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";

export const editRpMessageMenu = {
  data: new ContextMenuCommandBuilder().setName("Edit RP Message").setType(ApplicationCommandType.Message),
  async execute(interaction: MessageContextMenuCommandInteraction, ctx: AppContext): Promise<void> {
    const attribution = await ctx.attribution.get(interaction.targetId);
    if (!attribution) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Pesan ini bukan pesan proxy RP.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    if (attribution.authorId && attribution.authorId !== interaction.user.id) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Kamu bukan pemilik pesan ini.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const target = await interaction.channel?.messages.fetch(interaction.targetId).catch(() => null);
    const modal = new ModalBuilder()
      .setCustomId(`proxy:edit_msg_submit:${interaction.targetId}:${interaction.channelId}`)
      .setTitle("Edit Pesan RP")
      .addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(
          new TextInputBuilder()
            .setCustomId("proxy:content")
            .setLabel("Isi pesan")
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setValue(target?.content.slice(0, 4000) ?? ""),
        ),
      );
    await interaction.showModal(modal);
  },
};

export const deleteRpMessageMenu = {
  data: new ContextMenuCommandBuilder().setName("Delete RP Message").setType(ApplicationCommandType.Message),
  async execute(interaction: MessageContextMenuCommandInteraction, ctx: AppContext): Promise<void> {
    const attribution = await ctx.attribution.get(interaction.targetId);
    if (!attribution) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Pesan ini bukan pesan proxy RP.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const settings = await ctx.guildConfig.get(interaction.guildId!);
    const isModerator =
      interaction.memberPermissions?.has("ManageMessages") ||
      (settings.moderatorRoleId && interaction.guild?.members.cache.get(interaction.user.id)?.roles.cache.has(settings.moderatorRoleId));
    const isOwner = attribution.authorId === interaction.user.id;
    if (!isOwner && !isModerator) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Kamu bukan pemilik pesan ini dan tidak punya izin moderator.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await ctx.webhooks.delete(interaction.channelId, interaction.targetId);
    await ctx.attribution.delete(interaction.targetId);
    await interaction.reply({
      embeds: [new EmbedBuilder().setColor(EMBED_COLORS.success).setDescription("Pesan RP dihapus.")],
      flags: MessageFlags.Ephemeral,
    });
  },
};

export const whoPostedMenu = {
  data: new ContextMenuCommandBuilder().setName("Who Posted This?").setType(ApplicationCommandType.Message),
  async execute(interaction: MessageContextMenuCommandInteraction, ctx: AppContext): Promise<void> {
    const attribution = await ctx.attribution.get(interaction.targetId);
    if (!attribution) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Pesan ini bukan pesan proxy RP.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const description = attribution.isAi
      ? `Pesan ini dikirim oleh **AI Persona: ${attribution.characterName}** (model: \`${attribution.model ?? "unknown"}\`).`
      : `Pesan ini dikirim oleh <@${attribution.authorId}> sebagai **${attribution.characterName}**.`;
    await interaction.reply({
      embeds: [new EmbedBuilder().setColor(EMBED_COLORS.scene).setDescription(description)],
      flags: MessageFlags.Ephemeral,
    });
  },
};
