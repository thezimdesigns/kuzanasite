import { describe, expect, it } from "vitest";
import { codeMatches, codeProblem, hashCode, hashToken, linkProblem, looksLikeToken, newCode, newToken, visitCookieName } from "@/lib/share-core";

const key = crypto.randomUUID();

describe("tokens", () => {
  it("are 43 url-safe characters, unique, and stored only as a hash", () => {
    const a = newToken();
    const b = newToken();
    expect(a).not.toBe(b);
    expect(looksLikeToken(a)).toBe(true);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a)).not.toContain(a);
  });
  it("rejects malformed tokens before any lookup", () => {
    expect(looksLikeToken("abc")).toBe(false);
    expect(looksLikeToken("x".repeat(43) + "/")).toBe(false);
  });
});

describe("codes", () => {
  it("are six digits", () => {
    for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^\d{6}$/);
  });
  it("match only for the same link and key", () => {
    const stored = hashCode("123456", "link-a", key);
    expect(codeMatches("123456", "link-a", stored, key)).toBe(true);
    expect(codeMatches("123 456", "link-a", stored, key)).toBe(true);
    expect(codeMatches("123457", "link-a", stored, key)).toBe(false);
    expect(codeMatches("123456", "link-b", stored, key)).toBe(false);
    expect(codeMatches("123456", "link-a", stored, crypto.randomUUID())).toBe(false);
    expect(codeMatches("12345", "link-a", stored, key)).toBe(false);
  });
  it("cannot be used twice, after 10 minutes, or after 5 wrong tries", () => {
    const now = new Date("2027-01-01T10:00:00Z");
    const fresh = { expiresAt: new Date(now.getTime() + 60_000), attempts: 0, usedAt: null };
    expect(codeProblem(fresh, now)).toBeNull();
    expect(codeProblem({ ...fresh, usedAt: now }, now)).toBe("used");
    expect(codeProblem({ ...fresh, expiresAt: now }, now)).toBe("expired");
    expect(codeProblem({ ...fresh, attempts: 5 }, now)).toBe("locked");
    expect(codeProblem(null, now)).toBe("none");
  });
});

describe("links", () => {
  const now = new Date("2027-01-01T10:00:00Z");
  it("stop working when revoked or expired", () => {
    expect(linkProblem({ expiresAt: new Date(now.getTime() + 1), revokedAt: null }, now)).toBeNull();
    expect(linkProblem({ expiresAt: new Date(now.getTime() + 1), revokedAt: now }, now)).toBe("revoked");
    expect(linkProblem({ expiresAt: now, revokedAt: null }, now)).toBe("expired");
    expect(linkProblem(null, now)).toBe("missing");
  });
  it("have their own visit cookie", () => {
    expect(visitCookieName("cmabc123def456ghi")).not.toBe(visitCookieName("cmabc123def456ghj"));
  });
});
