import type { Client } from "discord.js";
import type { EventBus } from "../../../../../shared-kernel/event-bus.ts";
import type { GenerateCharacterReplyHandler } from "../../../application/commands/generate-character-reply.handler.ts";
import type { SessionTasks } from "../../../application/commands/session-tasks.ts";
import type { GenerateReplyInput } from "../../../application/dtos.ts";

export class AiReplySubscriber {
  constructor(
    private readonly handler: GenerateCharacterReplyHandler,
    private readonly client: Client,
    private readonly tasks: SessionTasks,
  ) {}

  register(bus: EventBus): void {
    bus.on("ProxiedMessageSentEvent", event => this.tasks.run(event.sessionKey, () =>
      this.respond({ ...event, authorName: event.characterName, authorIsAi: false })));
    bus.on("HumanMessageSentEvent", event => this.tasks.run(event.sessionKey, () =>
      this.respond({ ...event, authorIsAi: false })));
    // Nested replies already execute within the originating session task.
    bus.on("AiCharacterRepliedEvent", event => this.respond({
      ...event, authorId: event.aiCharacterId, characterId: event.aiCharacterId,
      authorName: event.characterName, authorIsAi: true,
    }));
  }

  private async respond(input: GenerateReplyInput): Promise<void> {
    let timer: ReturnType<typeof setInterval> | undefined;
    const type = async () => {
      const channel = await this.client.channels.fetch(input.threadId ?? input.channelId);
      if (channel && "sendTyping" in channel) await channel.sendTyping();
    };
    const tick = () => { void type().catch(() => undefined); };
    try {
      await this.handler.execute({ ...input, onStart: () => {
        tick();
        timer = setInterval(tick, 7000);
      } });
    } finally {
      clearInterval(timer);
    }
  }
}
