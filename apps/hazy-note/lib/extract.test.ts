import { describe, expect, it } from "vitest";
import { assertSafeExternalUrl, isSafeExternalUrl } from "./extract";

describe("isSafeExternalUrl", () => {
  it("blocks localhost, private, loopback, and metadata URLs", () => {
    const blocked = [
      "http://127.0.0.1",
      "http://127.0.0.1:8787/v1/items",
      "http://localhost:3000",
      "http://sub.localhost/test",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.1",
      "http://172.16.0.1",
      "http://192.168.1.1",
      "http://[::1]",
      "http://[::ffff:127.0.0.1]",
      "http://[fe80::1]",
      "http://[fd00::1]",
      "http://user:pass@example.com",
      "http://metadata.google.internal",
      "http://service.internal/api",
      "ftp://example.com/file",
    ];

    for (const raw of blocked) {
      expect(isSafeExternalUrl(new URL(raw)), raw).toBe(false);
      expect(() => assertSafeExternalUrl(raw), raw).toThrow();
    }
  });

  it("allows public http and https URLs", () => {
    const allowed = [
      "https://example.com/article",
      "http://93.184.216.34/page",
      "https://sub.domain.co.jp/path?a=1",
    ];

    for (const raw of allowed) {
      expect(isSafeExternalUrl(new URL(raw)), raw).toBe(true);
      expect(assertSafeExternalUrl(raw).toString(), raw).toBe(raw);
    }
  });
});
