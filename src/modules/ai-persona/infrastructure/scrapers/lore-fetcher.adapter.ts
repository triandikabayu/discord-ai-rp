import * as cheerio from "cheerio";
import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import type { ILoreFetcherPort, FetchedLore } from "../../application/ports/lore-fetcher.port.ts";

const FANDOM_HOSTS = ["fandom.com", "wiki.gg", "fextralife.com"];

const isFandomLike = (host: string): boolean => FANDOM_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
const isWikipedia = (host: string): boolean => host === "wikipedia.org" || host.endsWith(".wikipedia.org");

const UA = "Mozilla/5.0 (compatible; dc-ai-bot/0.1; roleplay character learning)";

export function cleanWikitext(wikitext: string): string {
  return wikitext
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\{\{Quote[\s\S]*?\}\}/g, (m) => {
      const parts = m.split("|").map((p) => p.trim());
      const candidates = parts.filter((p) => p && !p.includes("="));
      const quote = candidates.sort((a, b) => b.length - a.length)[0];
      return quote ? `"${quote}"` : "";
    })
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\{\{[\s\S]*?\}\}/g, "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, "$1")
    .replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, "$1")
    .replace(/'{2,5}/g, "")
    .replace(/^=+\s*(.*?)\s*=+$/gm, "\n$1\n")
    .replace(/<--.*?-->/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .filter((line) => !/^\s*(:|\*|\||!|-{4})/.test(line) || /^\*"/.test(line.trim()))
    .join("\n")
    .trim();
}

type FetchFn = (url: string) => Promise<Response>;

const tryJson = async (fetchFn: FetchFn, url: string): Promise<unknown | null> => {
  const res = await fetchFn(url);
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) return null;
  return (await res.json()) as unknown;
};

async function fetchMediaWiki(requestedName: string, url: string): Promise<FetchedLore> {
  const parsedUrl = new URL(url);
  const wikiPathTitle = parsedUrl.pathname.match(/^\/wiki\/(.+)$/)?.[1];
  const title = wikiPathTitle ? decodeURIComponent(wikiPathTitle) : requestedName;
  const origin = parsedUrl.origin;
  const apiBases = isWikipedia(origin) ? [`${origin}/w/api.php`] : [`${origin}/api.php`, `${origin}/w/api.php`];
  const fetchFn = (u: string) => fetch(u, { headers: { "User-Agent": UA } });

  for (const base of apiBases) {
    const extracts = await tryJson(
      fetchFn,
      `${base}?action=query&prop=extracts&explaintext=1&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(title)}`,
    );
    if (extracts) {
      const pages = (extracts as { query?: { pages?: { extract?: string }[] } }).query?.pages ?? [];
      const text = pages[0]?.extract ?? "";
      if (text.trim()) return { biographyText: text, quotes: [], sourceUrl: url };
    }

    const parsed = await tryJson(
      fetchFn,
      `${base}?action=parse&page=${encodeURIComponent(title)}&prop=wikitext&format=json&formatversion=2`,
    );
    if (parsed) {
      const wikitext = (parsed as { parse?: { wikitext?: string } }).parse?.wikitext ?? "";
      const cleaned = cleanWikitext(wikitext);
      if (cleaned.length > 200) return { biographyText: cleaned, quotes: [], sourceUrl: url };
    }
  }

  throw new Error(`Tidak bisa mengambil lore dari ${url}`);
}

async function fetchReadability(url: string): Promise<FetchedLore> {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
  const html = await res.text();
  const dom = new JSDOM(html, { url });
  const article = new Readability(dom.window.document).parse();
  const text = article?.textContent?.replace(/\n{3,}/g, "\n\n").trim() ?? "";
  return { biographyText: text, quotes: [], sourceUrl: url };
}

export class LoreFetcherAdapter implements ILoreFetcherPort {
  async fetchCharacterLore(name: string, url?: string): Promise<FetchedLore> {
    if (url) {
      const parsedUrl = new URL(url);
      if (isFandomLike(parsedUrl.host) || isWikipedia(parsedUrl.host) || parsedUrl.pathname.startsWith("/wiki/")) {
        return fetchMediaWiki(name, url);
      }
      return fetchReadability(url);
    }
    return { biographyText: "", quotes: [], sourceUrl: null };
  }
}
