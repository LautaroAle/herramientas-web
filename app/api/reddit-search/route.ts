import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

/**
 * Reddit's public search endpoint (reddit.com/search.json) needs no API key
 * for read-only access to public posts, but it does require a descriptive
 * User-Agent header or it blocks the request — that's the only reason this
 * goes through our own route instead of being called from the browser
 * directly (the browser can't easily set a custom User-Agent, and routing
 * server-side also lets us cache and rate-limit).
 */
const UPSTREAM_URL = "https://www.reddit.com/search.json";
const USER_AGENT = "web:centro-de-herramientas-gratuitas:v1.0 (by /u/centro_herramientas)";

const querySchema = z.object({
  q: z.string().trim().min(2).max(150)
});

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}
const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, CacheEntry>();

const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 15;
const requestLog = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (requestLog.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  timestamps.push(now);
  requestLog.set(ip, timestamps);
  return timestamps.length > MAX_REQUESTS;
}

export async function GET(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: "Demasiadas búsquedas seguidas. Esperá un minuto e intentá de nuevo." }, { status: 429 });
  }

  const parsed = querySchema.safeParse({ q: request.nextUrl.searchParams.get("q") ?? "" });
  if (!parsed.success) {
    return NextResponse.json({ error: "Escribí al menos 2 caracteres para buscar." }, { status: 400 });
  }
  const { q } = parsed.data;

  const cacheKey = q.toLowerCase();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.data);
  }

  try {
    const url = `${UPSTREAM_URL}?q=${encodeURIComponent(q)}&limit=25&sort=relevance&type=link`;
    const upstream = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(10000)
    });

    if (!upstream.ok) {
      return NextResponse.json({ error: "No se pudo consultar Reddit en este momento. Probá de nuevo en unos segundos." }, { status: 503 });
    }

    const json = await upstream.json();
    const posts = (json?.data?.children ?? []).map((child: { data: Record<string, unknown> }) => ({
      title: child.data.title,
      subreddit: child.data.subreddit_name_prefixed,
      score: child.data.score,
      numComments: child.data.num_comments,
      permalink: `https://reddit.com${child.data.permalink}`,
      selftext: typeof child.data.selftext === "string" ? child.data.selftext.slice(0, 500) : ""
    }));

    const data = { posts };
    cache.set(cacheKey, { data, expiresAt: Date.now() + CACHE_TTL_MS });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "No se pudo consultar Reddit en este momento. Probá de nuevo en unos segundos." }, { status: 503 });
  }
}
