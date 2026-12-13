import { MessageFlags } from "discord.js";
import {
  ActionRowBuilder,
  EmbedBuilder,
  ModalBuilder,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ChatInputCommandInteraction,
} from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { behaviorSheetEmbed, sessionNpcListEmbed } from "../presenters/ai-persona.presenter.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";

const errorEmbed = (message: string) => new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(message);

export const npcCommand = {
  data: new SlashCommandBuilder()
    .setName("npc")
    .setDescription("Kelola karakter AI (NPC)")
    .addSubcommand((sc) =>
      sc
        .setName("summon")
        .setDescription("Panggil karakter AI ke sesi ini (belajar dari wiki jika ada)")
        .addStringOption((o) => o.setName("nama").setDescription("Nama karakter").setRequired(true))
        .addStringOption((o) => o.setName("wiki_url").setDescription("URL halaman wiki/lore karakter").setRequired(false))
        .addStringOption((o) => o.setName("avatar_url").setDescription("URL avatar https").setRequired(false)),
    )
    .addSubcommand((sc) =>
      sc
        .setName("train")
        .setDescription("Tambah lore / contoh dialog ke karakter AI")
        .addStringOption((o) => o.setName("nama").setDescription("Nama karakter AI").setRequired(true)),
    )
    .addSubcommand((sc) =>
      sc.setName("profile").setDescription("Lihat Behavior Sheet karakter AI")
        .addStringOption((o) => o.setName("nama").setDescription("Nama karakter AI").setRequired(true)),
    )
    .addSubcommand((sc) =>
      sc.setName("dismiss").setDescription("Keluarkan karakter AI dari sesi ini")
        .addStringOption((o) => o.setName("nama").setDescription("Nama karakter (kosong = semua)").setRequired(false)),
    )
    .addSubcommand((sc) =>
      sc
        .setName("mode")
        .setDescription("Set cara karakter AI merespons di sesi ini")
        .addStringOption((o) => o.setName("nama").setDescription("Nama karakter AI").setRequired(true))
        .addStringOption((o) =>
          o
            .setName("mode")
            .setDescription("Mode respons")
            .setRequired(true)
            .addChoices(
              { name: "passive (respons jika di-mention / di-reply)", value: "PASSIVE" },
              { name: "active (respons semua pesan di channel ini)", value: "ACTIVE" },
            ),
        ),
    ),

  async execute(interaction: ChatInputCommandInteraction, ctx: AppContext): Promise<void> {
    const sub = interaction.options.getSubcommand(true);
    // ponytail: DM scope = user id
    const guildId = interaction.guildId ?? interaction.user.id;
    const threadId = interaction.channel?.isThread() ? interaction.channelId : undefined;
    const channelId = interaction.channel?.isThread() ? interaction.channel.parentId! : interaction.channelId;
    const sessionKey = threadId ? `${guildId}:${channelId}:${threadId}` : `${guildId}:${channelId}`;

    if (sub === "summon") {
      await interaction.deferReply();
      const result = await ctx.summonAndLearn.execute({
        guildId,
        sessionKey,
        channelId,
        threadId,
        name: interaction.options.getString("nama", true),
        wikiUrl: interaction.options.getString("wiki_url") ?? undefined,
        avatarUrl: interaction.options.getString("avatar_url") ?? undefined,
      });
      if (!result.ok) {
        await interaction.editReply({ embeds: [errorEmbed(result.error)] });
        return;
      }
      const profile = await ctx.inspectProfile.execute(guildId, result.value.name);
      const embed = profile
        ? behaviorSheetEmbed(profile)
        : new EmbedBuilder().setColor(EMBED_COLORS.aiPersona).setDescription(`${result.value.name} siap!`);
      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(EMBED_COLORS.success)
            .setDescription(
              `${result.value.name} dipanggil ke sesi ini (sumber: ${result.value.learnedFrom === "wiki" ? "wiki" : "pengetahuan dasar LLM"}, ${result.value.loreChunkCount} lore chunks).`,
            ),
          embed,
        ],
      });
      return;
    }

    if (sub === "train") {
      const name = interaction.options.getString("nama", true);
      const character = await ctx.findAiCharacter(guildId, name);
      if (!character) {
        await interaction.reply({ embeds: [errorEmbed(`Karakter AI "${name}" tidak ditemukan.`)], flags: MessageFlags.Ephemeral });
        return;
      }
      const modal = new ModalBuilder()
        .setCustomId(`ai_persona:train_submit:${character.id}`)
        .setTitle(`Train: ${character.name.slice(0, 40)}`)
        .addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder()
              .setCustomId("ai_persona:lore")
              .setLabel("Lore / contoh dialog tambahan")
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(true),
          ),
        );
      await interaction.showModal(modal);
      return;
    }

    if (sub === "profile") {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const profile = await ctx.inspectProfile.execute(guildId, interaction.options.getString("nama", true));
      if (!profile) {
        await interaction.editReply({ embeds: [errorEmbed("Karakter AI tidak ditemukan.")] });
        return;
      }
      await interaction.editReply({ embeds: [behaviorSheetEmbed(profile)] });
      return;
    }

    if (sub === "dismiss") {
      const name = interaction.options.getString("nama");
      let targetId: string | undefined;
      if (name) {
        const character = await ctx.findAiCharacter(guildId, name);
        if (!character) {
          await interaction.reply({ embeds: [errorEmbed(`Karakter AI "${name}" tidak ditemukan.`)], flags: MessageFlags.Ephemeral });
          return;
        }
        targetId = character.id;
      }
      await ctx.dismiss.execute(guildId, sessionKey, targetId);
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.scene).setDescription("Karakter AI dikeluarkan dari sesi ini. Data pembelajarannya tetap tersimpan.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === "mode") {
      const name = interaction.options.getString("nama", true);
      const mode = interaction.options.getString("mode", true) as "PASSIVE" | "ACTIVE";
      const character = await ctx.findAiCharacter(guildId, name);
      if (!character) {
        await interaction.reply({ embeds: [errorEmbed(`Karakter AI "${name}" tidak ditemukan.`)], flags: MessageFlags.Ephemeral });
        return;
      }
      await ctx.aiRepo.bindSession(guildId, sessionKey, character.id, mode);
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(EMBED_COLORS.scene)
            .setDescription(
              mode === "ACTIVE"
                ? `${character.name} sekarang merespons semua pesan di sesi ini.`
                : `${character.name} sekarang hanya merespons jika di-mention atau di-reply.`,
            ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const views = await ctx.listActive.execute(guildId, sessionKey);
    await interaction.reply({ embeds: [sessionNpcListEmbed(views)], flags: MessageFlags.Ephemeral });
  },
};
