import { MessageFlags } from "discord.js";
import { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, type ChatInputCommandInteraction } from "discord.js";
import { SlashCommandBuilder } from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { personaListEmbed, EMBED_COLORS } from "../presenters/persona.presenter.ts";
import { EmbedBuilder } from "discord.js";

export const charCommand = {
  data: new SlashCommandBuilder()
    .setName("char")
    .setDescription("Kelola karakter pemain")
    .addSubcommand((sc) =>
      sc.setName("create").setDescription("Buat karakter pemain baru (buka form)"),
    )
    .addSubcommand((sc) =>
      sc
        .setName("edit")
        .setDescription("Edit karakter milikmu")
        .addStringOption((o) => o.setName("nama").setDescription("Nama karakter").setRequired(true)),
    )
    .addSubcommand((sc) => sc.setName("list").setDescription("Daftar karakter milikmu")),

  async execute(interaction: ChatInputCommandInteraction, ctx: AppContext): Promise<void> {
    const sub = interaction.options.getSubcommand(true);
    // ponytail: DM scope = user id
    const guildId = interaction.guildId ?? interaction.user.id;
    const ownerId = interaction.user.id;

    if (sub === "create") {
      const modal = new ModalBuilder()
        .setCustomId("persona:create_submit")
        .setTitle("Buat Karakter Baru")
        .addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("persona:name").setLabel("Nama karakter").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(80),
          ),
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("persona:avatar").setLabel("Avatar URL (https, opsional)").setStyle(TextInputStyle.Short).setRequired(false),
          ),
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("persona:tag").setLabel("Proxy tag, gunakan kata 'text'").setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder("aya: text  atau  [text]"),
          ),
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("persona:bio").setLabel("Bio / deskripsi singkat").setStyle(TextInputStyle.Paragraph).setRequired(false),
          ),
        );
      await interaction.showModal(modal);
      return;
    }

    if (sub === "edit") {
      const name = interaction.options.getString("nama", true);
      const view = (await ctx.personas.listByOwner(guildId, ownerId)).find(
        (v) => v.displayName.toLowerCase() === name.toLowerCase(),
      );
      if (!view) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(`Karakter "${name}" tidak ditemukan.`)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      const modal = new ModalBuilder()
        .setCustomId(`persona:edit_submit:${view.characterId}`)
        .setTitle(`Edit: ${view.displayName.slice(0, 40)}`)
        .addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("persona:name").setLabel("Nama karakter").setStyle(TextInputStyle.Short).setRequired(true).setValue(view.displayName),
          ),
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("persona:avatar").setLabel("Avatar URL (kosongkan = hapus)").setStyle(TextInputStyle.Short).setRequired(false).setValue(view.avatarUrl ?? ""),
          ),
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("persona:tag").setLabel("Proxy tag, gunakan kata 'text'").setStyle(TextInputStyle.Short).setRequired(true).setValue(view.tag ? `${view.tag.prefix ?? ""}text${view.tag.suffix ?? ""}` : ""),
          ),
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder().setCustomId("persona:bio").setLabel("Bio").setStyle(TextInputStyle.Paragraph).setRequired(false).setValue(view.bio),
          ),
        );
      await interaction.showModal(modal);
      return;
    }

    const views = await ctx.personas.listByOwner(guildId, ownerId);
    await interaction.reply({ embeds: [personaListEmbed(views)], flags: MessageFlags.Ephemeral });
  },
};
