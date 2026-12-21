import { canManageScene } from "../../../../../bot/scene-permissions.ts";
import { MessageFlags } from "discord.js";
import {
  EmbedBuilder,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { behaviorSheetEmbed, sessionNpcListEmbed, profileActions, trainModal } from "../presenters/ai-persona.presenter.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";

const errorEmbed = (message: string) => new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(message);

export const npcCommand = {
  data: new SlashCommandBuilder()
    .setName("npc")
    .setDescription("Kelola karakter AI (NPC)")
    .addSubcommand(sc => sc.setName("list").setDescription("Lihat NPC di sesi ini"))
    .addSubcommand(sc => sc.setName("debug").setDescription("Periksa model dan antrean inferensi"))
    .addSubcommand(sc => sc.setName("regenerate").setDescription("Buat ulang jawaban terakhir NPC"))
    .addSubcommand(sc => sc.setName("memory").setDescription("Lihat sepuluh ingatan terbaru NPC tentangmu di sesi ini")
      .addStringOption(o => o.setName("nama").setDescription("NPC").setRequired(true))
      .addStringOption(o => o.setName("karakter").setDescription("Nama karakter milikmu, kosong untuk diri sendiri")))
    .addSubcommand(sc => sc.setName("forget").setDescription("Hapus satu ingatan NPC tentangmu di sesi ini")
      .addStringOption(o => o.setName("nama").setDescription("NPC").setRequired(true))
      .addStringOption(o => o.setName("id").setDescription("ID dari /npc memory").setRequired(true))
      .addStringOption(o => o.setName("karakter").setDescription("Nama karakter milikmu, kosong untuk diri sendiri")))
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
        .setDescription("Latih pengetahuan atau gaya bicara NPC")
        .addStringOption((o) => o.setName("nama").setDescription("Nama karakter AI").setRequired(true))
        .addStringOption(o => o.setName("jenis").setDescription("Jenis latihan").addChoices(
          { name: "Tambah lore", value: "lore" }, { name: "Tambah contoh dialog", value: "dialogue" },
          { name: "Ganti gaya bicara", value: "personality" }, { name: "Ganti batasan karakter", value: "correction" },
        )),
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
              { name: "active (bergiliran menanggapi percakapan)", value: "ACTIVE" },
            ),
        ),
    ),

  async execute(interaction: ChatInputCommandInteraction, ctx: AppContext): Promise<void> {
    const sub = interaction.options.getSubcommand(true);
    const guildId = interaction.guildId ?? interaction.user.id;
    const threadId = interaction.channel?.isThread() ? interaction.channelId : undefined;
    const channelId = interaction.channel?.isThread() ? interaction.channel.parentId! : interaction.channelId;
    const sessionKey = threadId ? `${guildId}:${channelId}:${threadId}` : `${guildId}:${channelId}`;

    if (["debug", "regenerate", "train"].includes(sub) && !await canManageScene(interaction, ctx)) {
      await interaction.reply({ content: "Perintah ini khusus moderator.", flags: MessageFlags.Ephemeral });
      return;
    }
    if (sub === "debug") {
      const { model, embedding, pending } = ctx.diagnostics();
      await interaction.reply({ content: `Model: ${model} · Embedding: ${embedding} · Tugas aktif dan menunggu: ${pending}`, flags: MessageFlags.Ephemeral });
      return;
    }
    if (sub === "regenerate") {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const result = await ctx.tasks.run(sessionKey, () => ctx.generateReply.regenerate(guildId, sessionKey, interaction.channelId));
      await interaction.editReply({ content: result.ok ? result.value : result.error });
      return;
    }
    if (sub === "memory" || sub === "forget") {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const npc = await ctx.findAiCharacter(guildId, interaction.options.getString("nama", true));
      const name = interaction.options.getString("karakter");
      const persona = name ? await ctx.personas.findByName(guildId, interaction.user.id, name) : null;
      if (!npc || (name && !persona)) {
        await interaction.editReply("NPC atau karakter milikmu tidak ditemukan.");
        return;
      }
      const scope = { guildId, sessionKey, characterId: npc.id, playerId: persona?.characterId ?? interaction.user.id };
      const id = sub === "forget" ? interaction.options.getString("id", true) : undefined;
      const content = await ctx.tasks.run(sessionKey, () => ctx.manageMemory.execute(scope, id));
      await interaction.editReply({ content: content.slice(0, 2000), allowedMentions: { parse: [] } });
      return;
    }
    if (sub === "summon") {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const result = await ctx.tasks.run(sessionKey, () => ctx.summonAndLearn.execute({
        guildId,
        sessionKey,
        channelId,
        threadId,
        name: interaction.options.getString("nama", true),
        wikiUrl: interaction.options.getString("wiki_url") ?? undefined,
        avatarUrl: interaction.options.getString("avatar_url") ?? undefined,
      }));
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
              `${result.value.name} dipanggil ke sesi ini (sumber: ${result.value.learnedFrom === "wiki" ? "wiki" : "pengetahuan dasar LLM"}, ${result.value.loreChunkCount} potongan lore).`,
            ),
          embed,
        ],
        components: [profileActions(result.value.aiCharacterId)],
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
      const kind = interaction.options.getString("jenis") ?? "lore";
      const modal = trainModal(character.id, character.name, kind);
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
      await interaction.editReply({ embeds: [behaviorSheetEmbed(profile)], components: [profileActions(profile.aiCharacterId)] });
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
      if (!await ctx.setMode.execute(guildId, sessionKey, character.id, mode)) {
        await interaction.reply({ content: "Panggil NPC dengan /npc summon terlebih dahulu.", flags: MessageFlags.Ephemeral });
        return;
      }
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(EMBED_COLORS.scene)
            .setDescription(
              mode === "ACTIVE"
                ? `${character.name} sekarang ikut menanggapi percakapan di sesi ini.`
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
