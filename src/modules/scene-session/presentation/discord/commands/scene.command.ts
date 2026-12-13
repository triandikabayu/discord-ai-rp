import { MessageFlags } from "discord.js";
import { AttachmentBuilder, ChannelType, SlashCommandBuilder, type ChatInputCommandInteraction } from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { formatTranscript, type TranscriptLine } from "../../../domain/services/transcript-formatter.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";
import { EmbedBuilder } from "discord.js";

export const sceneCommand = {
  data: new SlashCommandBuilder()
    .setName("scene")
    .setDescription("Manajemen scene RP")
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
    const channelName = "name" in channel ? channel.name : "dm";

    const messages = await channel.messages.fetch({ limit: 100 }).then((m) => [...m.values()].reverse());
    const lines: TranscriptLine[] = [];
    for (const message of messages) {
      if (message.author.bot && !message.webhookId) continue;
      const attribution = message.webhookId ? await ctx.attribution.get(message.webhookId) : null;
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
