import { logError } from "./log-error.ts";
import { config } from "./config.ts";
import { buildContext, createClient } from "./context.ts";
import { commandRegistry, registerInteractions } from "./events/interaction-create.ts";
import { registerMessageCreate } from "./events/message-create.ts";

async function main(): Promise<void> {
  const client = createClient();
  const ctx = buildContext(client);

  client.once("ready", async (ready) => {
    const body = commandRegistry.map((c) => c.data.toJSON());
    if (config.discordGuildId) {
      const guild = await ready.guilds.fetch(config.discordGuildId).catch(() => null);
      if (guild) {
        await guild.commands.set(body);
        console.log(`Commands terdaftar instan ke guild ${guild.name} (${body.length} commands).`);
      } else {
        console.warn(`DISCORD_GUILD_ID ${config.discordGuildId} tidak ditemukan; jatuh ke registrasi global.`);
        await ready.application.commands.set(body);
      }
    } else {
      await ready.application.commands.set(body);
      console.log(`Bot online sebagai ${ready.user.tag} (${body.length} commands global, propagasi bisa beberapa menit).`);
    }
  });

  registerInteractions(client, ctx);
  registerMessageCreate(client, ctx);

  await client.login(config.discordToken);
}

main().catch((error) => {
  logError("Bot gagal start:", error);
  process.exit(1);
});
