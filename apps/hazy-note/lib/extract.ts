// Dependency-free page extraction. Good enough for a reading queue: fetch the
// HTML, pull the title / description / og-image / favicon, and reduce the body
// to plain text for the summariser. Not a full readability port — it strips
// chrome heuristically and caps length.

export type Extracted = {
  title?: string;
  description?: string;
  ogImage?: string;
  favicon?: string;
  text: string;
  lang?: string;
  readMinutes?: number;
};

const UA = "Mozilla/5.0 (compatible; HazyNoteBot/1.0; +https://github.com/hazy-note)";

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
const MAX_REDIRECTS = 5;

function isPrivateOrReservedIpv4(octets: [number, number, number, number]): boolean {
  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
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
  const parsed = rawUrl instanceof URL ? rawUrl : new URL(rawUrl);
  if (!isSafeExternalUrl(parsed)) {
    throw new Error(`Blocked unsafe URL: ${parsed.hostname}`);
  }
  return parsed;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

function meta(html: string, patterns: RegExp[]): string | undefined {
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return decodeEntities(m[1].trim());
  }
  return undefined;
}

function absolutize(href: string | undefined, base: string): string | undefined {
  if (!href) return undefined;
  try {
    return new URL(href, base).toString();
  } catch {
    return undefined;
  }
}

export function htmlToText(html: string): string {
  let body = html;
  const article = body.match(/<article[\s>][\s\S]*?<\/article>/i);
  const main = body.match(/<main[\s>][\s\S]*?<\/main>/i);
  if (article) body = article[0];
  else if (main) body = main[0];

  return decodeEntities(
    body
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(nav|header|footer|aside|form)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/(p|div|section|h[1-6]|li|br|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

/** Fetch a URL and extract its readable content. Throws on network/HTTP/SSRF error. */
export async function fetchAndExtract(url: string): Promise<Extracted> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  let res: Response | undefined;
  let finalUrl = assertSafeExternalUrl(url).toString();
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      assertSafeExternalUrl(finalUrl);
      const candidate = await fetch(finalUrl, {
        signal: ctrl.signal,
        redirect: "manual",
        headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml" },
      });
      if (REDIRECT_STATUSES.has(candidate.status)) {
        const location = candidate.headers.get("location");
        if (!location) {
          res = candidate;
          break;
        }
        finalUrl = new URL(location, finalUrl).toString();
        continue;
      }
      res = candidate;
      break;
    }
  } finally {
    clearTimeout(timer);
  }
  if (!res) throw new Error(`Too many redirects for ${url}`);
  if (!res.ok) throw new Error(`fetch ${res.status} for ${url}`);

  const ctype = res.headers.get("content-type") ?? "";
  if (!ctype.includes("html") && !ctype.includes("xml")) {
    // PDF, video page behind JS, etc. — nothing to read, just record the type.
    return { text: "", title: undefined };
  }

  const html = (await res.text()).slice(0, 2_000_000);

  const title =
    meta(html, [
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i,
      /<title[^>]*>([\s\S]*?)<\/title>/i,
    ]) || undefined;

  const description = meta(html, [
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
  ]);

  const ogImage = absolutize(
    meta(html, [/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i]),
    finalUrl
  );

  const favicon =
    absolutize(
      html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["']/i)?.[1],
      finalUrl
    ) ?? absolutize("/favicon.ico", finalUrl);

  const lang = html.match(/<html[^>]+lang=["']([a-z]{2})/i)?.[1];

  const text = htmlToText(html).slice(0, 12_000);
  const words = text.split(/\s+/).filter(Boolean).length;
  const readMinutes = words ? Math.max(1, Math.round(words / 450)) : undefined;

  return { title, description, ogImage, favicon, text, lang, readMinutes };
}
