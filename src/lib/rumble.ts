export interface ParsedRumbleInput {
  rumbleId: string;
  embedUrl?: string;
  watchUrl?: string;
  isDirectEmbed: boolean;
}

export function parseRumbleInput(input: string): ParsedRumbleInput | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const iframeMatch = trimmed.match(/src=["'](https?:\/\/rumble\.com\/embed\/[^"']+)["']/i);
  if (iframeMatch?.[1]) {
    const embedUrl = iframeMatch[1];
    const idMatch = embedUrl.match(/embed\/(?:[a-z0-9]+\.)?([a-zA-Z0-9]+)/i);
    return {
      rumbleId: idMatch?.[1] || "rumble-video",
      embedUrl,
      isDirectEmbed: true,
    };
  }

  const directEmbed = trimmed.match(/https?:\/\/rumble\.com\/embed\/[^\s"'<>]+/i);
  if (directEmbed?.[0]) {
    const embedUrl = directEmbed[0];
    const idMatch = embedUrl.match(/embed\/(?:[a-z0-9]+\.)?([a-zA-Z0-9]+)/i);
    return {
      rumbleId: idMatch?.[1] || "rumble-video",
      embedUrl,
      isDirectEmbed: true,
    };
  }

  const watchMatch = trimmed.match(/(?:https?:\/\/)?(?:www\.)?rumble\.com\/(v[a-zA-Z0-9]+)([^\s"'<>]*)/i);
  if (watchMatch?.[1]) {
    const fullUrl =
      trimmed.match(/https?:\/\/[^\s"'<>]+/i)?.[0] ||
      `https://rumble.com/${watchMatch[1]}${watchMatch[2] || ""}`;
    return {
      rumbleId: watchMatch[1],
      watchUrl: fullUrl,
      isDirectEmbed: false,
    };
  }

  return null;
}

export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

export function extractEpisodeAndSeries(rawTitle: string): {
  seriesTitle: string;
  episodeNumber: number;
} {
  const clean = rawTitle.replace(/\s*[-|]\s*Rumble\s*$/i, "").trim();
  const epMatch = clean.match(/(?:tập|tap|ep|episode)\s*(\d+)/i);
  const episodeNumber = epMatch?.[1] ? Number(epMatch[1]) : 1;
  const seriesTitle = clean
    .replace(/(?:tập|tap|ep|episode)\s*\d+.*$/i, "")
    .replace(/[-–|:\s]+$/, "")
    .trim();
  return {
    seriesTitle: seriesTitle || clean,
    episodeNumber: Number.isFinite(episodeNumber) && episodeNumber > 0 ? episodeNumber : 1,
  };
}

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "text/html,application/json,application/xhtml+xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
};

function parseViewsFromHtml(html: string): number | null {
  const patterns = [
    /"userInteractionCount"\s*:\s*"?([\d,.]+)"?/i,
    /"viewCount"\s*:\s*"?([\d,.]+)"?/i,
    /"view_count"\s*:\s*"?([\d,.]+)"?/i,
    /"views"\s*:\s*"?([\d,.]+)"?/i,
    /data-views=["']([\d,.]+)["']/i,
    />\s*([\d,.]+)\s*(?:Views|views|lượt xem)\s*</i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) {
      const n = Number(m[1].replace(/[,.]/g, ""));
      if (Number.isFinite(n) && n >= 0) return n;
    }
  }
  return null;
}

function extractCanonicalWatchUrl(html: string): string | null {
  const m =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["'](https?:\/\/rumble\.com\/v[a-zA-Z0-9]+[^"']+)["']/i) ||
    html.match(/https?:\\?\/\\?\/rumble\.com\\?\/v[a-zA-Z0-9]+-[^"'\\]+\.html/i);
  if (m?.[1]) return m[1];
  if (m?.[0]) return m[0].replace(/\\\//g, "/");
  return null;
}

export async function fetchRumbleViews(url: string): Promise<number | null> {
  if (!url || !url.includes("rumble.com/")) return null;
  try {
    // Nếu là link /embed/<id>/, thử gọi embedJS trước
    const embedIdMatch = url.match(/\/embed\/(?:[a-z0-9]+\.)?([a-zA-Z0-9]+)/i);
    if (embedIdMatch?.[1]) {
      try {
        const jsRes = await fetch(
          `https://rumble.com/embedJS/u3/?request=video&ver=2&v=${encodeURIComponent(embedIdMatch[1])}`,
          { headers: BROWSER_HEADERS, cache: "no-store" }
        );
        if (jsRes.ok) {
          const jsText = await jsRes.text();
          const fromJs = parseViewsFromHtml(jsText);
          if (fromJs !== null) return fromJs;
          const watchFromJs = extractCanonicalWatchUrl(jsText);
          if (watchFromJs) {
            const wRes = await fetch(watchFromJs, { headers: BROWSER_HEADERS, cache: "no-store" });
            if (wRes.ok) {
              const v = parseViewsFromHtml(await wRes.text());
              if (v !== null) return v;
            }
          }
        }
      } catch {
        // ignore and fallback
      }
    }

    const res = await fetch(url, { headers: BROWSER_HEADERS, cache: "no-store" });
    if (!res.ok) return null;
    const html = await res.text();
    const direct = parseViewsFromHtml(html);
    if (direct !== null) return direct;

    // Nếu url là trang /embed/, tìm link watchUrl gốc rồi đọc lượt xem
    if (url.includes("/embed/")) {
      const watchUrl = extractCanonicalWatchUrl(html);
      if (watchUrl) {
        const wRes = await fetch(watchUrl, { headers: BROWSER_HEADERS, cache: "no-store" });
        if (wRes.ok) {
          const wHtml = await wRes.text();
          return parseViewsFromHtml(wHtml);
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function resolveRumbleMetadata(parsed: ParsedRumbleInput): Promise<{
  id: string;
  title: string;
  thumbnailUrl: string;
  embedUrl: string;
  watchUrl: string;
  durationSec: number;
  views: number;
}> {
  let title = "";
  let thumbnailUrl = "";
  let durationSec = 0;
  let views = 0;
  let embedUrl = parsed.embedUrl || "";
  let watchUrl = parsed.watchUrl || (parsed.isDirectEmbed ? embedUrl : `https://rumble.com/${parsed.rumbleId}`);

  if (parsed.watchUrl) {
    const oembedEndpoints = [
      `https://rumble.com/api/Media/oembed.json?url=${encodeURIComponent(parsed.watchUrl)}`,
      `https://wn0.rumble.com/api/Media/oembed.json?url=${encodeURIComponent(parsed.watchUrl)}`,
    ];
    for (const ep of oembedEndpoints) {
      try {
        const res = await fetch(ep, { headers: BROWSER_HEADERS, cache: "no-store" });
        if (res.ok) {
          const text = await res.text();
          if (text.trim().startsWith("{")) {
            const data = JSON.parse(text);
            if (data.title && !title) title = decodeHtmlEntities(String(data.title));
            if (data.thumbnail_url && !thumbnailUrl) thumbnailUrl = String(data.thumbnail_url);
            if (data.duration && !durationSec) durationSec = Number(data.duration) || 0;
            if (typeof data.html === "string" && !embedUrl) {
              const m = data.html.match(/src=["']([^"']+)["']/i);
              if (m?.[1]) embedUrl = m[1];
            }
            if (title && embedUrl) break;
          }
        }
      } catch {
        // thử endpoint tiếp theo
      }
    }
  }

  const htmlTarget = parsed.watchUrl || embedUrl;
  if ((!title || !embedUrl || !views) && htmlTarget) {
    try {
      const pageRes = await fetch(htmlTarget, { headers: BROWSER_HEADERS, cache: "no-store" });
      if (pageRes.ok) {
        const html = await pageRes.text();

        // Nếu đang đọc trang /embed/, thử tìm watchUrl gốc để lấy chính xác lượt xem
        if (htmlTarget.includes("/embed/")) {
          const canonical = extractCanonicalWatchUrl(html);
          if (canonical) watchUrl = canonical;
        }

        if (!embedUrl) {
          const jsonLdEmbed = html.match(/"embedUrl"\s*:\s*"(https?:\\?\/\\?\/rumble\.com\\?\/embed\\?\/[^"]+)"/i);
          if (jsonLdEmbed?.[1]) {
            embedUrl = jsonLdEmbed[1].replace(/\\\//g, "/");
          } else {
            const anyEmbed = html.match(/https:\/\/rumble\.com\/embed\/[a-zA-Z0-9._-]+(?:\/\?pub=[a-zA-Z0-9]+|\/)?/);
            if (anyEmbed?.[0]) embedUrl = anyEmbed[0];
          }
        }

        const parsedViews = parseViewsFromHtml(html);
        if (parsedViews !== null) {
          views = parsedViews;
        } else if (watchUrl && watchUrl !== htmlTarget && !watchUrl.includes("/embed/")) {
          const v = await fetchRumbleViews(watchUrl);
          if (v !== null) views = v;
        }

        if (!title) {
          const ogTitle =
            html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
            html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
          const jsonTitle = html.match(/"title"\s*:\s*"([^"]{3,160})"/);
          const tagTitle = html.match(/<title>([^<]+)<\/title>/i);
          const raw = ogTitle?.[1] || jsonTitle?.[1] || tagTitle?.[1] || "";
          if (raw && !/rumble\.com/i.test(raw.trim()) && !/video not found/i.test(raw)) {
            title = decodeHtmlEntities(raw.replace(/\s*[-|]\s*Rumble\s*$/i, ""));
          }
        }

        if (!thumbnailUrl) {
          const ogImg =
            html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
            html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
          const playerImg = html.match(/"i"\s*:\s*"(https?:\\?\/\\?\/[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i);
          if (ogImg?.[1]) thumbnailUrl = ogImg[1];
          else if (playerImg?.[1]) thumbnailUrl = playerImg[1].replace(/\\\//g, "/");
        }
      }
    } catch {
      // ignore
    }
  }

  if (!title && watchUrl && !watchUrl.includes("/embed/")) {
    const slugPart = watchUrl
      .replace(/^https?:\/\/[^/]+\/v[a-zA-Z0-9]+-?/i, "")
      .replace(/\.html.*$/i, "")
      .replace(/-/g, " ")
      .trim();
    if (slugPart) title = slugPart;
  }

  if (!title) {
    title = `Video Rumble (${parsed.rumbleId})`;
  }

  return {
    id: parsed.rumbleId,
    title,
    thumbnailUrl,
    embedUrl,
    watchUrl,
    durationSec,
    views,
  };
}
