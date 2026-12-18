import { describe, expect, it } from "vitest";
import { accessFlags, countryOf, deviceInfo, hashPeriod, maskEmail, networkHash, networkOf, type AccessRow } from "@/lib/access-core";

describe("networkOf", () => {
  it("shortens IPv4 to /24", () => {
    expect(networkOf("196.4.81.214")).toBe("196.4.81.0/24");
    expect(networkOf("::ffff:10.1.2.3")).toBe("10.1.2.0/24");
  });
  it("shortens IPv6 to /48, expanding ::", () => {
    expect(networkOf("2001:db8:abcd:12::1")).toBe("2001:db8:abcd::/48");
    expect(networkOf("2001:db8::1")).toBe("2001:db8:0::/48");
  });
  it("refuses things that are not addresses", () => {
    expect(networkOf("unknown")).toBeNull();
    expect(networkOf("300.1.1.1")).toBeNull();
  });
});

describe("networkHash", () => {
  const secret = crypto.randomUUID();
  const day = new Date("2027-03-01T10:00:00Z");
  it("groups the same network and never contains the address", () => {
    const a = networkHash("196.4.81.10", secret, day);
    expect(a).toBe(networkHash("196.4.81.250", secret, day));
    expect(a).not.toBe(networkHash("196.4.82.10", secret, day));
    expect(a).not.toContain("196");
  });
  it("changes when the 30-day period changes", () => {
    const later = new Date(day.getTime() + 31 * 86_400_000);
    expect(hashPeriod(later)).not.toBe(hashPeriod(day));
    expect(networkHash("196.4.81.10", secret, later)).not.toBe(networkHash("196.4.81.10", secret, day));
  });
  it("is null when there is no address", () => {
    expect(networkHash("unknown", secret, day)).toBeNull();
  });
});

describe("deviceInfo", () => {
  it("keeps only device type and browser family", () => {
    expect(deviceInfo("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36")).toEqual({
      deviceClass: "phone",
      browserFamily: "Chrome on Android",
    });
    expect(
      deviceInfo("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"),
    ).toEqual({ deviceClass: "phone", browserFamily: "Safari on iOS" });
    expect(deviceInfo("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0")).toEqual({
      deviceClass: "desktop",
      browserFamily: "Edge on Windows",
    });
    expect(deviceInfo(undefined)).toEqual({ deviceClass: "unknown", browserFamily: "Other" });
  });
});

describe("countryOf and maskEmail", () => {
  it("accepts two-letter codes only", () => {
    expect(countryOf("zw")).toBe("ZW");
    expect(countryOf("XX")).toBeNull();
    expect(countryOf("T1")).toBeNull();
  });
  it("masks all but the first letter", () => {
    expect(maskEmail("jane@example.org")).toBe("j•••@example.org");
  });
});

describe("accessFlags", () => {
  const at = (h: number) => new Date(Date.UTC(2027, 2, 1, h));
  const open = (h: number, net: string, country = "ZW"): AccessRow => ({ at: at(h), event: "OPENED", networkHash: net, country });
  it("flags three networks in one day", () => {
    expect(accessFlags([open(8, "a"), open(9, "b"), open(10, "c")], at(12))).toContain("Opened from 3 or more networks in a day");
    expect(accessFlags([open(8, "a"), open(9, "b")], at(12))).not.toContain("Opened from 3 or more networks in a day");
  });
  it("flags a new country on the latest open", () => {
    expect(accessFlags([open(8, "a", "ZW"), open(9, "a", "ZA")], at(12))).toContain("New country: ZA");
    expect(accessFlags([open(8, "a", "ZW"), open(9, "a", "ZW")], at(12))).toEqual([]);
  });
  it("flags repeated wrong codes and unused codes", () => {
    const wrong = Array.from({ length: 5 }, (_, i): AccessRow => ({ at: at(i), event: "CODE_WRONG", networkHash: "a", country: "ZW" }));
    expect(accessFlags(wrong, at(12))).toContain("Repeated wrong codes this week");
    const sent = Array.from({ length: 3 }, (_, i): AccessRow => ({ at: at(i), event: "CODE_SENT", networkHash: "a", country: "ZW" }));
    expect(accessFlags(sent, at(12))).toContain("Codes requested but never used");
  });
});
