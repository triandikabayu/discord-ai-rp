import { unwrap } from "./unwrap.ts";
import { describe, expect, it } from "vitest";
import { SessionKey } from "../src/shared-kernel/value-objects.ts";

describe("SessionKey", () => {
  it("normalizes plain channel sessions", () => {
    const key = unwrap(SessionKey.create("1111111111111111111", "2222222222222222222"));
    expect(key.toString()).toBe("1111111111111111111:2222222222222222222");
  });

  it("normalizes thread sessions with parent channel", () => {
    const key = unwrap(SessionKey.create("1111111111111111111", "2222222222222222222", "3333333333333333333"));
    expect(key.toString()).toBe("1111111111111111111:2222222222222222222:3333333333333333333");
  });

  it("round-trips through parse", () => {
    const key = unwrap(SessionKey.create("1111111111111111111", "2222222222222222222", "3333333333333333333"));
    const parsed = unwrap(SessionKey.parse(key.toString()));
    expect(parsed.equals(key)).toBe(true);
    expect(parsed.threadId).toBe("3333333333333333333");
  });

  it("rejects non-snowflake ids", () => {
    expect(SessionKey.create("abc", "2222222222222222222").ok).toBe(false);
    expect(SessionKey.create("1111111111111111111", "12").ok).toBe(false);
  });

  it("rejects malformed parse input", () => {
    expect(SessionKey.parse("only-one-part").ok).toBe(false);
    expect(SessionKey.parse("a:b:c:d").ok).toBe(false);
  });

  it("compares equal keys", () => {
    const a = unwrap(SessionKey.create("1111111111111111111", "2222222222222222222"));
    const b = unwrap(SessionKey.create("1111111111111111111", "2222222222222222222"));
    expect(a.equals(b)).toBe(true);
  });
});
