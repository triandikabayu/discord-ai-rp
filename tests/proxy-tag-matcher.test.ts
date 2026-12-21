import { unwrap } from "./unwrap.ts";
import { describe, expect, it } from "vitest";
import { ProxyTag } from "../src/modules/character-persona/domain/value-objects/proxy-tag.ts";
import { isOoc, ProxyTagMatcherService } from "../src/modules/proxy-messaging/domain/services/proxy-tag-matcher.service.ts";

describe("ProxyTag", () => {
  it("matches prefix-only tag", () => {
    const tag = unwrap(ProxyTag.create({ prefix: "aya: ", suffix: null }));
    expect(tag.matches("aya: halo semuanya")).toBe(true);
    expect(tag.matches("aya:halo")).toBe(false);
    expect(tag.stripTags("aya: halo semuanya")).toBe("halo semuanya");
  });

  it("matches suffix-only tag", () => {
    const tag = unwrap(ProxyTag.create({ prefix: null, suffix: " )" }));
    expect(tag.matches("halo )")).toBe(true);
    expect(tag.matches("halo")).toBe(false);
  });

  it("matches wrapped tag and requires non-empty payload", () => {
    const tag = unwrap(ProxyTag.create({ prefix: "[", suffix: "]" }));
    expect(tag.matches("[teks]")).toBe(true);
    expect(tag.matches("[]")).toBe(false);
  });

  it("rejects pattern without prefix and suffix", () => {
    expect(ProxyTag.create({ prefix: null, suffix: null }).ok).toBe(false);
  });

  it("parses user input with 'text' placeholder", () => {
    const tag = unwrap(ProxyTag.fromUserInput("[text]"));
    expect(tag.prefix).toBe("[");
    expect(tag.suffix).toBe("]");
    const prefixOnly = unwrap(ProxyTag.fromUserInput("aya: text"));
    expect(prefixOnly.prefix).toBe("aya: ");
    expect(prefixOnly.suffix).toBeNull();
  });

  it("is case-insensitive", () => {
    const tag = unwrap(ProxyTag.create({ prefix: "AYA:", suffix: null }));
    expect(tag.matches("aya: halo")).toBe(true);
  });
});

describe("ProxyTagMatcherService", () => {
  const matcher = new ProxyTagMatcherService();
  const tag = (prefix: string | null, suffix: string | null, id: string) => ({
    characterId: id,
    tag: unwrap(ProxyTag.create({ prefix, suffix })),
  });

  it("picks the most specific (longest) tag on collision", () => {
    const short = tag("a:", null, "short");
    const long = tag("aya: ", null, "long");
    const matched = matcher.match("aya: halo", [short, long]);
    expect(matched?.characterId).toBe("long");
  });

  it("prefers wrapped tag over loose prefix", () => {
    const loose = tag(">", null, "loose");
    const wrapped = tag("> ", null, "wrapped");
    const matched = matcher.match("> hai", [loose, wrapped]);
    expect(matched?.characterId).toBe("wrapped");
  });

  it("returns null when nothing matches", () => {
    expect(matcher.match("pesant biasa", [tag("aya:", null, "x")])).toBeNull();
  });

  it("does not match when only one side of wrapped tag fits", () => {
    expect(matcher.match("[pesan tanpa penutup", [tag("[", "]", "x")])).toBeNull();
  });
});

describe("OOC detection", () => {
  it("bypasses // prefix and ((...)) wrapper", () => {
    expect(isOoc("// ini ooc")).toBe(true);
    expect(isOoc("(( ini juga ooc ))")).toBe(true);
  });

  it("does not bypass normal rp messages", () => {
    expect(isOoc("aya: *melirang* hai")).toBe(false);
  });

  it("supports custom ooc prefixes from guild config", () => {
    expect(isOoc("## ooc", ["##"])).toBe(true);
  });

  it("treats empty content as ooc", () => {
    expect(isOoc("   ")).toBe(true);
  });
});
