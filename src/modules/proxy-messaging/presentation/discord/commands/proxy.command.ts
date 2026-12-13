import { MessageFlags } from "discord.js";
import { ActionRowBuilder, ModalBuilder, SlashCommandBuilder, TextInputBuilder, TextInputStyle, type ChatInputCommandInteraction } from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";
import { EmbedBuilder } from "discord.js";
import type { AutoProxyMode } from "../../../../../shared-kernel/ports.ts";

export const proxyCommand = {
  data: new SlashCommandBuilder()
    .setName("proxy")
    .setDescription("Pengaturan proxy karakter")
    .addSubcommand((sc) =>
      sc
        .setName("autoproxy")
        .setDescription("Set mode auto-proxy di channel/thread ini")
        .addStringOption((o) =>
          o
            .setName("mode")
            .setDescription("Mode auto-proxy")
            .setRequired(true)
            .addChoices(
              { name: "off", value: "OFF" },
              { name: "latch (ikuti karakter terakhir)", value: "LATCH" },
              { name: "sticky (terkunci satu karakter)", value: "STICKY" },
            ),
        )
        .addStringOption((o) => o.setName("karakter").setDescription("Nama karakter (wajib untuk sticky)").setRequired(false)),
    ),

  async execute(interaction: ChatInputCommandInteraction, ctx: AppContext): Promise<void> {
    const mode = interaction.options.getString("mode", true) as AutoProxyMode;
    const characterName = interaction.options.getString("karakter");
    // ponytail: DM scope = user id
    const guildId = interaction.guildId ?? interaction.user.id;
    const userId = interaction.user.id;
    const threadId = interaction.channel?.isThread() ? interaction.channelId : undefined;
    const channelId = interaction.channel?.isThread() ? interaction.channel.parentId! : interaction.channelId;
    const sessionKey = threadId ? `${guildId}:${channelId}:${threadId}` : `${guildId}:${channelId}`;

    let activeCharacterId: string | null = null;
    if (mode !== "OFF") {
      if (characterName) {
        const character = await ctx.personas.findByName(guildId, userId, characterName);
        if (!character) {
          await interaction.reply({
            embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(`Karakter "${characterName}" tidak ditemukan.`)],
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        activeCharacterId = character.characterId;
      } else if (mode === "STICKY") {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Mode sticky butuh nama karakter.")],
          flags: MessageFlags.Ephemeral,
        });
        return;
      } else {
        const current = await ctx.autoproxy.get(sessionKey, userId);
        activeCharacterId = current?.activeCharacterId ?? null;
      }
    }

    await ctx.autoproxy.set(sessionKey, userId, { mode, activeCharacterId });
    const label =
      mode === "OFF"
        ? "Auto-proxy dimatikan."
        : mode === "LATCH"
          ? `Auto-proxy LATCH${activeCharacterId ? ` aktif sebagai karakter terakhir.` : ", menunggu proxy tag pertama."}`
          : "Auto-proxy STICKY terkunci.";
    await interaction.reply({
      embeds: [new EmbedBuilder().setColor(EMBED_COLORS.scene).setDescription(label)],
      flags: MessageFlags.Ephemeral,
    });
  },
};
