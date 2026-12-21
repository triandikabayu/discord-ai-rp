import { profileActions, trainModal } from "../src/modules/ai-persona/presentation/discord/presenters/ai-persona.presenter.ts";
import { describe, expect, it, vi } from "vitest";
import { AiCharacterPersona } from "../src/modules/ai-persona/domain/entities/ai-character-persona.ts";
import { BehaviorProfile } from "../src/modules/ai-persona/domain/value-objects/behavior-profile.ts";
import { chooseSpeaker, cleanReply, mentions } from "../src/modules/ai-persona/domain/services/conversation-director.ts";
import { memoryTopic, respondToPlayer } from "../src/modules/ai-persona/domain/services/character-memory.ts";
import { SessionTasks } from "../src/modules/ai-persona/application/commands/session-tasks.ts";
import { chunkText } from "../src/modules/ai-persona/application/commands/summon-and-learn.handler.ts";
import { npcCommand } from "../src/modules/ai-persona/presentation/discord/commands/npc.command.ts";
import { sceneCommand } from "../src/modules/scene-session/presentation/discord/commands/scene.command.ts";
import { InMemoryInferenceQueue } from "../src/modules/ai-persona/infrastructure/llm/in-memory-inference-queue.ts";

function character(name: string, mode: "ACTIVE" | "PASSIVE" = "ACTIVE") {
  const profile = BehaviorProfile.create({
    coreIdentity: name, worldviewAndRelationships: "neutral", speechStyle: "quiet",
    actionMannerisms: "nod", inCharacterBoundaries: "quiet",
    fewShotExamples: Array.from({ length: 5 }, () => ({ context: "hello", dialogue: "hello" })),
  });
  if (!profile.ok) throw Error(profile.error);
  const result = AiCharacterPersona.create({
    id: name, name, mode, profile: profile.value, version: 1,
    guildId: "guild", avatarUrl: null, sourceUrl: null, loreChunkCount: 0,
  });
  if (!result.ok) throw Error(result.error);
  return result.value;
}

describe("Conversation director", () => {
  const aya = character("Aya");
  const rin = character("Rin");

  it("matches complete names including punctuation", () => {
    expect(mentions("Saya pergi.", "Aya")).toBe(false);
    expect(mentions("C.C., mau ikut?", "C.C.")).toBe(true);
    expect(mentions("Nama RIN!", "Rin")).toBe(true);
    expect(mentions("Rin子", "Rin")).toBe(false);
  });

  it("does not answer itself or interrupt a directed reply", () => {
    expect(chooseSpeaker([aya], "Aya", "Aya", undefined, [], false)).toBeUndefined();
    expect(chooseSpeaker([aya, rin], "Halo", "Aya", undefined, [], false)).toBeUndefined();
    expect(chooseSpeaker([aya], "Halo", undefined, undefined, [], true)).toBeUndefined();
    expect(chooseSpeaker([character("Aya", "PASSIVE")], "Saya", undefined, undefined, [], false)).toBeUndefined();
  });

  it("prioritizes direct replies, otherwise rotates active NPCs", () => {
    expect(chooseSpeaker([aya, rin], "Aya", undefined, "Rin", [], false)).toBe(rin);
    const last = { speakerId: "Aya", speakerName: "Aya", content: "ya", isAi: true, timestamp: 1 };
    expect(chooseSpeaker([aya, rin], "Halo", undefined, undefined, [last], false)).toBe(rin);
  });

  it("removes duplicate gestures and rejects malformed structured replies", () => {
    expect(cleanReply('{"reply":"Aya: *melirik* Ya."}', "Aya", "*melirik* Ada apa?")).toBe("Ya.");
    expect(cleanReply('{"reply":', "Aya")).toBe("");
    expect(cleanReply("Aya: Aya:", "Aya")).toBe("");
  });
});

describe("Memory and scene", () => {
  it("does not confuse recall questions with facts", () => {
    expect(memoryTopic("Kamu ingat namaku")).toBeNull();
    expect(memoryTopic("Namaku Arka.")).toBe("name");
    expect(memoryTopic("Besok kita pergi.")).toBeTruthy();
  });

  it("preserves recent emotions and lets them fade without erasing trust", () => {
    const hurt = respondToPlayer(null, "Aku membencimu", 1);
    expect(respondToPlayer(hurt, "Halo", 100).mood).toBe("kecewa");
    expect(respondToPlayer(hurt, "Halo", 3600002)).toMatchObject({ mood: "netral", trust: -2 });
    expect(respondToPlayer(hurt, "Maafkan aku", 105).trust).toBe(-1);
  });

  it("splits long paragraphs within the embedding input budget", () => {
    expect(chunkText("abcdefghijk", 4)).toEqual(["abcd", "efgh", "ijk"]);
  });

  it("builds profile actions and a dialogue modal for the correct character", () => {
    const row = profileActions("npc-id").toJSON();
    expect(row.components).toHaveLength(3);
    expect(row.components[1]).toMatchObject({ custom_id: "ai_persona:dialogue:npc-id" });
    const modal = trainModal("npc-id", "x".repeat(80), "dialogue").toJSON();
    expect(modal.custom_id).toBe("ai_persona:train_submit:npc-id:dialogue");
  });

  it("exposes scene and character controls", () => {
    const commands = npcCommand.data.toJSON().options?.map(o => o.name);
    expect(commands).toEqual(expect.arrayContaining(["list", "memory", "forget", "debug", "regenerate"]));
    expect(sceneCommand.data.toJSON().options?.map(o => o.name)).toEqual(["start", "recap", "end", "export"]);
  });
});

describe("Scheduling", () => {
  it("serializes tasks per room and releases failures", async () => {
    const queue = new SessionTasks();
    const log = vi.fn();
    let release!: () => void;
    const pause = new Promise<void>(resolve => { release = resolve; });
    const first = queue.run("a", async () => { await pause; throw Error("test"); });
    const second = queue.run("a", async () => log("second"));
    await queue.run("b", async () => log("independent"));
    expect(log).toHaveBeenCalledTimes(1);
    release();
    await expect(first).rejects.toThrow("test");
    await second;
    expect(log).toHaveBeenLastCalledWith("second");
  });

  it("does not block the inference queue after a failed generation", async () => {
    const queue = new InMemoryInferenceQueue();
    const failed = queue.run(async () => { throw Error("test"); });
    const next = queue.run(async () => "ok");
    expect(queue.pending).toBe(2);
    await expect(failed).rejects.toThrow();
    expect(await next).toBe("ok");
    expect(queue.pending).toBe(0);
  });
});
