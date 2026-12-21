import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventBus } from "../src/shared-kernel/event-bus.ts";
import { ok } from "../src/shared-kernel/result.ts";
import type { IAutoProxyStatePort, IAttributionPort, IMessageRemovalPort, IWebhookDispatcherPort, AutoProxyState } from "../src/shared-kernel/ports.ts";
import { SendProxiedMessageHandler } from "../src/modules/proxy-messaging/application/commands/send-proxied-message.handler.ts";
import type { ICharacterPersonaPublicApi } from "../src/modules/character-persona/public-api.ts";

const GUILD = "1111111111111111111";
const CHANNEL = "2222222222222222222";
const AUTHOR = "3333333333333333333";

const candidates = [
  {
    characterId: "char-1",
    displayName: "Aya",
    avatarUrl: null,
    tag: { prefix: "aya: ", suffix: null },
  },
  {
    characterId: "char-2",
    displayName: "Rin",
    avatarUrl: null,
    tag: { prefix: "[", suffix: "]" },
  },
];

const personas = {
  listTagCandidates: vi.fn(async () => candidates),
  getSummary: vi.fn(async (_g: string, id: string) => candidates.find((c) => c.characterId === id) ?? null),
} as unknown as ICharacterPersonaPublicApi;

class MemoryAutoProxy implements IAutoProxyStatePort {
  store = new Map<string, AutoProxyState | null>();
  async get(sessionKey: string, userId: string): Promise<AutoProxyState | null> {
    return this.store.get(`${sessionKey}:${userId}`) ?? null;
  }
  async set(sessionKey: string, userId: string, state: AutoProxyState): Promise<void> {
    this.store.set(`${sessionKey}:${userId}`, state);
  }
}

const webhooks: IWebhookDispatcherPort = {
  send: vi.fn(async (_c: string, p: { username: string; content: string }) => {
    return `wh-${p.content.slice(0, 5)}`;
  }),
  edit: vi.fn(async () => undefined),
  delete: vi.fn(async () => undefined),
};

const attribution: IAttributionPort = {
  set: vi.fn(async () => undefined),
  get: vi.fn(async () => null),
  delete: vi.fn(async () => undefined),
};

const removal: IMessageRemovalPort = { delete: vi.fn(async () => undefined) };

const makeHandler = (bus: EventBus) => new SendProxiedMessageHandler(personas, new MemoryAutoProxy(), webhooks, attribution, removal, bus);

const input = (content: string) => ({
  guildId: GUILD,
  channelId: CHANNEL,
  sessionKey: `${GUILD}:${CHANNEL}`,
  messageId: "msg-1",
  authorId: AUTHOR,
  content,
});

describe("SendProxiedMessageHandler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("proxies a tag-matched message: webhook, removal, attribution, event", async () => {
    const bus = new EventBus();
    const events: string[] = [];
    bus.on("ProxiedMessageSentEvent", () => { events.push("proxied"); });
    const handler = makeHandler(bus);

    const result = await handler.execute(input("aya: *melambai* halo"));

    expect(result).toEqual(ok("proxied"));
    expect(webhooks.send).toHaveBeenCalledWith(CHANNEL, { username: "Aya", avatarUrl: null, content: "*melambai* halo" });
    expect(removal.delete).toHaveBeenCalledWith(CHANNEL, "msg-1");
    expect(attribution.set).toHaveBeenCalled();
    expect(events).toEqual(["proxied"]);
  });

  it("sends and deletes inside the thread and retains the reply reference", async () => {
    const bus = new EventBus();
    const listener = vi.fn();
    bus.on("ProxiedMessageSentEvent", listener);
    await makeHandler(bus).execute({ ...input("aya: Hai"), threadId: "thread", referencedMessageId: "ref" });
    expect(webhooks.send).toHaveBeenCalledWith("thread", expect.anything());
    expect(removal.delete).toHaveBeenCalledWith("thread", "msg-1");
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ referencedMessageId: "ref" }));
  });

  it("passes through OOC messages without proxying", async () => {
    const handler = makeHandler(new EventBus());
    const result = await handler.execute(input("// ini bukan rp"));
    expect(result).toEqual(ok("passthrough"));
    expect(webhooks.send).not.toHaveBeenCalled();
  });

  it("passes through plain messages without tag or autoproxy", async () => {
    const handler = makeHandler(new EventBus());
    const result = await handler.execute(input("obrolan biasa"));
    expect(result).toEqual(ok("passthrough"));
    expect(webhooks.send).not.toHaveBeenCalled();
  });

  it("LATCH follows the last used character after first tag match", async () => {
    const autoproxy = new MemoryAutoProxy();
    await autoproxy.set(`${GUILD}:${CHANNEL}`, AUTHOR, { mode: "LATCH", activeCharacterId: null });
    const handler = new SendProxiedMessageHandler(personas, autoproxy, webhooks, attribution, removal, new EventBus());

    await handler.execute(input("[pesan pertama]"));
    const latched = await autoproxy.get(`${GUILD}:${CHANNEL}`, AUTHOR);
    expect(latched?.mode).toBe("LATCH");
    expect(latched?.activeCharacterId).toBe("char-2");

    const followUp = await handler.execute(input("tanpa tag, lanjut karakter"));
    expect(followUp).toEqual(ok("proxied"));
    expect(webhooks.send).toHaveBeenLastCalledWith(CHANNEL, { username: "Rin", avatarUrl: null, content: "tanpa tag, lanjut karakter" });
  });

  it("STICKY locks proxying to the bound character", async () => {
    const autoproxy = new MemoryAutoProxy();
    await autoproxy.set(`${GUILD}:${CHANNEL}`, AUTHOR, { mode: "STICKY", activeCharacterId: "char-1" });
    const handler = new SendProxiedMessageHandler(personas, autoproxy, webhooks, attribution, removal, new EventBus());

    const result = await handler.execute(input("teks tanpa tag"));
    expect(result).toEqual(ok("proxied"));
    expect(webhooks.send).toHaveBeenCalledWith(CHANNEL, { username: "Aya", avatarUrl: null, content: "teks tanpa tag" });
  });

  it("STICKY strips the character's own tag", async () => {
    const autoproxy = new MemoryAutoProxy();
    await autoproxy.set(`${GUILD}:${CHANNEL}`, AUTHOR, { mode: "STICKY", activeCharacterId: "char-1" });
    const handler = new SendProxiedMessageHandler(personas, autoproxy, webhooks, attribution, removal, new EventBus());

    await handler.execute(input("aya: teks dengan tag"));
    expect(webhooks.send).toHaveBeenLastCalledWith(CHANNEL, { username: "Aya", avatarUrl: null, content: "teks dengan tag" });
  });
});
