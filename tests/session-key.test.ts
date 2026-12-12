import { describe, expect, it } from "vitest";
import { SessionKey } from "../src/shared-kernel/value-objects.ts";

describe("SessionKey", () => {
  it("normalizes plain channel sessions", () => {
    const key = SessionKey.create("1111111111111111111", "2222222222222222222").value;
    expect(key.toString()).toBe("1111111111111111111:2222222222222222222");
  });

  it("normalizes thread sessions with parent channel", () => {
    const key = SessionKey.create("1111111111111111111", "2222222222222222222", "3333333333333333333").value;
    expect(key.toString()).toBe("1111111111111111111:2222222222222222222:3333333333333333333");
  });

  it("round-trips through parse", () => {
    const key = SessionKey.create("1111111111111111111", "2222222222222222222", "3333333333333333333").value;
    const parsed = SessionKey.parse(key.toString()).value;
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
    const a = SessionKey.create("1111111111111111111", "2222222222222222222").value;
    const b = SessionKey.create("1111111111111111111", "2222222222222222222").value;
    expect(a.equals(b)).toBe(true);
  });
});
