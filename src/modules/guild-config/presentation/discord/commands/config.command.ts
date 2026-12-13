import { MessageFlags } from "discord.js";
import { EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder, type ChatInputCommandInteraction } from "discord.js";
import type { AppContext } from "../../../../../bot/context.ts";
import { EMBED_COLORS } from "../../../../character-persona/presentation/discord/presenters/persona.presenter.ts";
import { ok, type Result } from "../../../../../shared-kernel/result.ts";

const listEmbed = (title: string, channelIds: string[], isEmpty: string) =>
  new EmbedBuilder()
    .setColor(EMBED_COLORS.scene)
    .setTitle(title)
    .setDescription(channelIds.length === 0 ? isEmpty : channelIds.map((id) => `<#${id}> (\`${id}\`)`).join("\n"));

async function isModerator(interaction: ChatInputCommandInteraction, ctx: AppContext): Promise<boolean> {
  if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) return true;
  const settings = await ctx.guildConfig.get(interaction.guildId!);
  return Boolean(settings.moderatorRoleId && interaction.guild?.members.cache.get(interaction.user.id)?.roles.cache.has(settings.moderatorRoleId));
}

type Target = "whitelist" | "blacklist";

const currentList = async (ctx: AppContext, guildId: string, target: Target): Promise<string[]> => {
  const settings = await ctx.guildConfig.get(guildId);
  return target === "whitelist" ? settings.rpChannelWhitelist : settings.rpChannelBlacklist;
};

const saveList = (ctx: AppContext, guildId: string, target: Target, ids: string[]): Promise<Result<void, string>> =>
  target === "whitelist" ? ctx.guildConfig.setChannelWhitelist(guildId, ids) : ctx.guildConfig.setChannelBlacklist(guildId, ids);

export const configCommand = {
  data: new SlashCommandBuilder()
    .setName("config")
    .setDescription("Konfigurasi channel bot (moderator)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand((sc) =>
      sc
        .setName("channel")
        .setDescription("Atur whitelist/blacklist channel RP")
        .addStringOption((o) =>
          o
            .setName("daftar")
            .setDescription("Daftar yang diatur")
            .setRequired(true)
            .addChoices(
              { name: "whitelist (hanya channel ini yang diproses)", value: "whitelist" },
              { name: "blacklist (channel ini diabaikan)", value: "blacklist" },
            ),
        )
        .addStringOption((o) =>
          o
            .setName("aksi")
            .setDescription("Aksi")
            .setRequired(true)
            .addChoices(
              { name: "add", value: "add" },
              { name: "remove", value: "remove" },
              { name: "clear", value: "clear" },
              { name: "list", value: "list" },
            ),
        )
        .addChannelOption((o) =>
          o.setName("channel").setDescription("Channel target (wajib untuk add/remove)").setRequired(false),
        ),
    )
    .addSubcommand((sc) =>
      sc
        .setName("modrole")
        .setDescription("Set role moderator bot")
        .addRoleOption((o) => o.setName("role").setDescription("Kosongkan untuk hapus").setRequired(false)),
    )
    .setDMPermission(false),

  async execute(interaction: ChatInputCommandInteraction, ctx: AppContext): Promise<void> {
    const guildId = interaction.guildId!;
    if (!guildId) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Command ini hanya bisa dipakai di server.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    if (!(await isModerator(interaction, ctx))) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Command ini khusus moderator.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const sub = interaction.options.getSubcommand(true);
    if (sub === "modrole") {
      const role = interaction.options.getRole("role");
      const result = await ctx.guildConfig.setModeratorRole(guildId, role?.id ?? null);
      if (!result.ok) {
        await interaction.reply({ embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(result.error)], flags: MessageFlags.Ephemeral });
        return;
      }
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.success).setDescription(role ? `Role moderator: <@&${role.id}>.` : "Role moderator dihapus.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const target = interaction.options.getString("daftar", true) as Target;
    const action = interaction.options.getString("aksi", true);
    const title = target === "whitelist" ? "Whitelist Channel" : "Blacklist Channel";

    if (action === "list") {
      const list = await currentList(ctx, guildId, target);
      await interaction.reply({
        embeds: [listEmbed(title, list, "Kosong. " + (target === "whitelist" ? "Semua channel diproses." : "Tidak ada channel yang diabaikan."))],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const channel = interaction.options.getChannel("channel");
    if (action === "clear") {
      await saveList(ctx, guildId, target, []);
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.success).setDescription(`${title} dikosongkan.`)],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (!channel) {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription("Sebutkan channel untuk aksi add/remove.")],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const list = await currentList(ctx, guildId, target);
    if (action === "add") {
      if (list.includes(channel.id)) {
        await interaction.reply({
          embeds: [new EmbedBuilder().setColor(EMBED_COLORS.error).setDescription(`<#${channel.id}> sudah ada di ${title}.`)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      await saveList(ctx, guildId, target, [...list, channel.id]);
    } else {
      await saveList(ctx, guildId, target, list.filter((id) => id !== channel.id));
    }

    const updated = await currentList(ctx, guildId, target);
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(EMBED_COLORS.success)
          .setDescription(`${action === "add" ? "Ditambahkan ke" : "Dihapus dari"} ${title}: <#${channel.id}>.`),
        listEmbed(title, updated, "Kosong."),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
