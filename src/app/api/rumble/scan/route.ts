import { NextRequest, NextResponse } from "next/server";
import { decodeHtmlEntities, parseRumbleInput, resolveRumbleMetadata } from "@/lib/rumble";
import { RumbleVideoItem } from "@/types/video";

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
};

function normalizeChannelUrl(raw: string, page: number): string[] {
  const clean = raw.trim().replace(/\/videos\/?(\?.*)?$/i, "");
  const suffix = page > 1 ? `?page=${page}` : "";
  if (/^https?:\/\//i.test(clean)) {
    const base = clean.split("?")[0].replace(/\/+$/, "");
    return [`${base}${suffix}`];
  }
  const handle = clean.replace(/^@/, "").replace(/^\/+/, "");
  return [
    `https://rumble.com/c/${encodeURIComponent(handle)}${suffix}`,
    `https://rumble.com/user/${encodeURIComponent(handle)}${suffix}`,
  ];
}

export async function POST(req: NextRequest) {
  try {
    const { channelUrl, page = 1 } = (await req.json()) as {
      channelUrl?: string;
      page?: number;
    };
    const raw = (channelUrl || "").trim();
    if (!raw) {
      return NextResponse.json(
        { error: "Vui lòng nhập link hoặc tên kênh Rumble (vd: https://rumble.com/c/TenKenh)." },
        { status: 400 }
      );
    }

    const candidates = normalizeChannelUrl(raw, Math.max(1, Number(page) || 1));
    let html = "";
    let lastStatus = 0;

    for (const url of candidates) {
      try {
        const res = await fetch(url, { headers: BROWSER_HEADERS, cache: "no-store" });
        lastStatus = res.status;
        if (res.ok) {
          html = await res.text();
          if (html.length > 500) break;
        }
      } catch {
        // thử URL tiếp theo
      }
    }

    if (!html) {
      return NextResponse.json(
        {
          error: `Không tải được trang kênh Rumble (HTTP ${lastStatus || 403}). Nếu kênh bị Cloudflare chặn, hãy dùng ô "Dán Link hoặc Mã Iframe từ Rumble Studio".`,
        },
        { status: 400 }
      );
    }

    const foundMap = new Map<string, { watchUrl: string; title?: string; thumb?: string }>();

    // 1. Trích xuất từ JSON payload nhúng trong <script> (cấu trúc mới của Rumble 2026)
    const jsonUrlRegex = /"url"\s*:\s*"((?:https?:\\?\/\\?\/rumble\.com)?\\?\/(v[a-zA-Z0-9]+)-[^"]*?\.html)"/g;
    let m: RegExpExecArray | null;
    while ((m = jsonUrlRegex.exec(html)) !== null && foundMap.size < 36) {
      const rawUrl = m[1].replace(/\\\//g, "/");
      const id = m[2];
      const watchUrl = rawUrl.startsWith("http") ? rawUrl : `https://rumble.com${rawUrl}`;
      if (!foundMap.has(id)) {
        foundMap.set(id, { watchUrl });
      }
    }

    // 2. Trích xuất từ thẻ <a href="..."> truyền thống
    const hrefRegex = /href=["']((?:https?:\/\/rumble\.com)?\/(v[a-zA-Z0-9]+)-[^"'?#]+\.html)["']/g;
    while ((m = hrefRegex.exec(html)) !== null && foundMap.size < 36) {
      const rawUrl = m[1];
      const id = m[2];
      const watchUrl = rawUrl.startsWith("http") ? rawUrl : `https://rumble.com${rawUrl}`;
      if (!foundMap.has(id)) {
        foundMap.set(id, { watchUrl });
      }
    }

    if (foundMap.size === 0) {
      return NextResponse.json(
        {
          error:
            "Không tìm thấy video nào trên trang kênh này (có thể Rumble đang bật xác thực Cloudflare). Bạn hãy dán link hoặc <iframe> từ Rumble Studio ở ô bên phải.",
        },
        { status: 404 }
      );
    }

    // Giải quyết metadata theo từng nhóm nhỏ 4 video để tránh bị Rumble giới hạn tốc độ
    const entries = Array.from(foundMap.entries()).slice(0, 24);
    const videos: RumbleVideoItem[] = [];

    for (let i = 0; i < entries.length; i += 4) {
      const chunk = entries.slice(i, i + 4);
      const settled = await Promise.all(
        chunk.map(async ([id, info]) => {
          const parsed = parseRumbleInput(info.watchUrl);
          if (parsed) {
            const meta = await resolveRumbleMetadata(parsed);
            return meta;
          }
          const slugTitle = info.watchUrl
            .replace(/^https?:\/\/[^/]+\/v[a-zA-Z0-9]+-?/i, "")
            .replace(/\.html.*$/i, "")
            .replace(/-/g, " ");
          return {
            id,
            title: decodeHtmlEntities(slugTitle || `Video ${id}`),
            thumbnailUrl: info.thumb || "",
            embedUrl: "",
            watchUrl: info.watchUrl,
            durationSec: 0,
          };
        })
      );
      videos.push(...settled);
    }

    return NextResponse.json({ videos });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi quét kênh Rumble" },
      { status: 500 }
    );
  }
}
