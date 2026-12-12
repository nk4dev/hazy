import { ValidationError } from "@/lib/api/errors";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
]);

const BLOCKED_HOSTNAME_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa"];
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const DEFAULT_MAX_REDIRECTS = 5;

function isPrivateOrReservedIpv4(octets: [number, number, number, number]): boolean {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function parseIpv4Octets(host: string): [number, number, number, number] | null {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  const parts = host.split(".").map(Number);
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return [parts[0], parts[1], parts[2], parts[3]];
}

function isPrivateOrReservedIpv6(host: string): boolean {
  const normalized = host.toLowerCase();
  if (
    normalized === "::" ||
    normalized === "::1" ||
    normalized === "0:0:0:0:0:0:0:0" ||
    normalized === "0:0:0:0:0:0:0:1"
  ) {
    return true;
  }

  // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
  if (
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb") ||
    normalized.startsWith("ff")
  ) {
    return true;
  }

  // IPv4-mapped IPv6: ::ffff:127.0.0.1 or URL-normalized ::ffff:7f00:1
  if (normalized.startsWith("::ffff:")) {
    const rest = normalized.slice("::ffff:".length);
    const dotted = parseIpv4Octets(rest);
    if (dotted) return isPrivateOrReservedIpv4(dotted);
    const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(rest);
    if (hexMatch) {
      const hi = Number.parseInt(hexMatch[1], 16);
      const lo = Number.parseInt(hexMatch[2], 16);
      return isPrivateOrReservedIpv4([(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]);
    }
    return true;
  }

  return false;
}

/**
 * Returns true if `url` uses http(s), has no embedded credentials, and does not
 * target localhost, internal suffixes, or private/reserved IPv4/IPv6 ranges.
 */
export function isSafeExternalUrl(url: URL): boolean {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username || url.password) return false;

  const host = url.hostname
    .toLowerCase()
    .replace(/\.+$/, "")
    .replace(/^\[|\]$/g, "");
  if (!host) return false;

  if (BLOCKED_HOSTNAMES.has(host)) return false;
  if (BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => host.endsWith(suffix))) return false;
  if (/^\d+$/.test(host)) return false;

  const ipv4 = parseIpv4Octets(host);
  if (ipv4) return !isPrivateOrReservedIpv4(ipv4);

  if (host.includes(":")) return !isPrivateOrReservedIpv6(host);

  return true;
}

export function assertSafeExternalUrl(rawUrl: string | URL): URL {
  let parsed: URL;
  try {
    parsed = rawUrl instanceof URL ? rawUrl : new URL(rawUrl);
  } catch {
    throw new ValidationError("That doesn't look like a valid URL.");
  }
  if (!isSafeExternalUrl(parsed)) {
    throw new ValidationError("This URL is not allowed.");
  }
  return parsed;
}

/**
 * Fetches `rawUrl` while manually following HTTP redirects and validating every
 * hop against `assertSafeExternalUrl` to prevent SSRF via open redirects.
 */
export async function fetchSafeExternal(
  rawUrl: string,
  init: Omit<RequestInit, "redirect"> & { maxRedirects?: number } = {}
): Promise<{ response: Response; finalUrl: string }> {
  const { maxRedirects = DEFAULT_MAX_REDIRECTS, ...fetchInit } = init;
  let currentUrl = assertSafeExternalUrl(rawUrl).toString();

  for (let hop = 0; hop <= maxRedirects; hop++) {
    assertSafeExternalUrl(currentUrl);
    const response = await fetch(currentUrl, { ...fetchInit, redirect: "manual" });

    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get("location");
      if (!location) {
        return { response, finalUrl: currentUrl };
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    return { response, finalUrl: currentUrl };
  }

  throw new Error("Too many redirects.");
}
