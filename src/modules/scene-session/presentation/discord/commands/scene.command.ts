import { canManageScene } from "../../../../../bot/scene-permissions.ts";
import { MessageFlags } from "discord.js";
import { AttachmentBuilder, SlashCommandBuilder, type ChatInputCommandInteraction } from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { formatTranscript, type TranscriptLine } from "../../../domain/services/transcript-formatter.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";
import { EmbedBuilder } from "discord.js";

export const sceneCommand = {
  data: new SlashCommandBuilder()
    .setName("scene")
    .setDescription("Manajemen scene RP")
    .addSubcommand(sc => sc.setName("start").setDescription("Mulai adegan dan kosongkan percakapan pendek")
      .addStringOption(o => o.setName("latar").setDescription("Tempat, waktu dan situasi").setRequired(true).setMaxLength(1000)))
    .addSubcommand(sc => sc.setName("recap").setDescription("Ringkas percakapan terbaru"))
    .addSubcommand(sc => sc.setName("end").setDescription("Akhiri adegan dan kosongkan percakapan pendek"))
    .addSubcommand((sc) =>
      sc
        .setName("export")
        .setDescription("Ekspor log RP channel/thread ini")
        .addStringOption((o) =>
          o.setName("format").setDescription("Format file").addChoices(
            { name: "markdown", value: "md" },
            { name: "text", value: "txt" },
          ),
        ),
    ),

  async execute(interaction: ChatInputCommandInteraction, ctx: AppContext): Promise<void> {
    const format = (interaction.options.getString("format") ?? "md") as "md" | "txt";
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channel = interaction.channel;
    if (!channel) {
      await interaction.editReply({ content: "Channel tidak ditemukan." });
      return;
    }
    const action = interaction.options.getSubcommand(true);
    if (action === "start" || action === "recap" || action === "end") {
      if (action !== "recap" && !await canManageScene(interaction, ctx)) {
        await interaction.editReply("Hanya moderator yang dapat membuka atau menutup adegan.");
        return;
      }
      const guild = interaction.guildId ?? interaction.user.id;
      const session = channel.isThread() ? `${guild}:${channel.parentId}:${channel.id}` : `${guild}:${channel.id}`;
      const text = await ctx.tasks.run(session, () => ctx.scene.execute(session, action, interaction.options.getString("latar") ?? ""));
      await interaction.editReply({ embeds: [new EmbedBuilder().setColor(EMBED_COLORS.scene)
        .setTitle(action === "recap" ? "Ringkasan adegan" : "Adegan").setDescription(text.slice(0, 4000))] });
      return;
    }
    const channelName = "name" in channel ? channel.name : "dm";

    const messages = await channel.messages.fetch({ limit: 100 }).then((m) => [...m.values()].reverse());
    const lines: TranscriptLine[] = [];
    for (const message of messages) {
      if (message.author.bot && !message.webhookId) continue;
      const attribution = message.webhookId ? await ctx.attribution.get(message.id) : null;
      lines.push({
        timestamp: message.createdTimestamp,
        speakerName: message.author.username,
        isAi: attribution?.isAi ?? false,
        content: message.content,
      });
    }

    const content = formatTranscript(channelName || "DM", lines, format);
    const file = new AttachmentBuilder(Buffer.from(content, "utf8"), {
      name: `transcript-${channelName || "dm"}.${format}`,
    });
    await interaction.editReply({
      embeds: [new EmbedBuilder().setColor(EMBED_COLORS.scene).setDescription(`Transkrip: ${lines.length} pesan.`)],
      files: [file],
    });
  },
};
