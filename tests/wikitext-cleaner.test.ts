import { describe, expect, it } from "vitest";
import { cleanWikitext } from "../src/modules/ai-persona/infrastructure/scrapers/lore-fetcher.adapter.ts";

describe("cleanWikitext", () => {
  it("keeps quoted dialogue from {{Quote}} templates", () => {
    const input = `{{Quote\n|color = White\n|If you have a reason for living, then you have to kill me.\n|C.C.\n}}`;
    expect(cleanWikitext(input)).toContain('"If you have a reason for living, then you have to kill me."');
  });

  it("converts wiki links to plain text", () => {
    expect(cleanWikitext("[[Lelouch vi Britannia|Lelouch]] is an enemy.")).toContain("Lelouch is an enemy.");
    expect(cleanWikitext("[[Geass]]")).toContain("Geass");
  });

  it("strips templates, refs, and markup", () => {
    const input = `'''C.C.''' is immortal.<ref>Episode 1</ref>{{Character V2|name=C.C.}}`;
    const out = cleanWikitext(input);
    expect(out).not.toContain("{{");
    expect(out).not.toContain("<ref");
    expect(out).not.toContain("'''");
    expect(out).toContain("C.C. is immortal.");
  });

  it("drops table and signature-only lines", () => {
    const input = "| name = C.C.\n----\nReal lore line";
    expect(cleanWikitext(input)).toContain("Real lore line");
    expect(cleanWikitext(input)).not.toContain("name =");
  });
});
