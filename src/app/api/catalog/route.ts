import { NextRequest, NextResponse } from "next/server";
import { formatViews, readCatalog, slugify, writeCatalog } from "@/lib/catalog";
import { fetchRumbleViews, parseRumbleInput, resolveRumbleMetadata } from "@/lib/rumble";
import { Episode, SectionType, Series } from "@/types/video";

function checkAdminAuth(req: NextRequest): boolean {
  const expected = process.env.ADMIN_PASSWORD || "admin123";
  return req.headers.get("x-admin-password") === expected;
}

function getLatestEpLabel(episodes: Episode[]): string | undefined {
  if (!episodes.length) return undefined;
  const maxEp = episodes.reduce((acc, cur) =>
    cur.episodeNumber > acc.episodeNumber ? cur : acc
  );
  return `Tập ${maxEp.episodeNumber}`;
}

async function normalizeRumbleEpisodeInput(
  rawInput: string,
  existingWatchUrl?: string,
  existingRumbleId?: string
): Promise<{
  embedUrl: string;
  watchUrl?: string;
  rumbleId: string;
  durationSec?: number;
  views?: number;
}> {
  const trimmed = rawInput.trim();
  const parsed = parseRumbleInput(trimmed);
  if (!parsed) {
    return {
      embedUrl: trimmed,
      watchUrl: existingWatchUrl,
      rumbleId: existingRumbleId || "rumble",
    };
  }
  if (parsed.isDirectEmbed && parsed.embedUrl) {
    return {
      embedUrl: parsed.embedUrl,
      watchUrl: existingWatchUrl,
      rumbleId: parsed.rumbleId || existingRumbleId || "rumble",
    };
  }
  const meta = await resolveRumbleMetadata(parsed);
  if (!meta.embedUrl) {
    throw new Error(
      "Không tự động lấy được Embed URL từ link Rumble này. Hãy copy mã <iframe> hoặc link /embed/... từ Rumble Studio."
    );
  }
  return {
    embedUrl: meta.embedUrl,
    watchUrl: meta.watchUrl || existingWatchUrl || parsed.watchUrl,
    rumbleId: meta.id || parsed.rumbleId || existingRumbleId || "rumble",
    durationSec: meta.durationSec || undefined,
    views: meta.views || undefined,
  };
}

export async function GET() {
  try {
    const catalog = await readCatalog();
    return NextResponse.json({ series: catalog });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đọc danh sách phim" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!checkAdminAuth(req)) {
      return NextResponse.json({ error: "Sai mật khẩu quản trị" }, { status: 401 });
    }

    const body = await req.json();
    const {
      mode,
      seriesId,
      newSeriesTitle,
      category = "Huyền Huyễn",
      posterUrl,
      bannerUrl,
      description,
      rating = 4.9,
      views = 0,
      section = "latest",
      status = "Đang chiếu",
      episodeNumber = 1,
      episodeTitle,
      rumbleId,
      embedUrl,
      watchUrl,
      durationSec,
    } = body as {
      mode?: "create_series" | "add_episode";
      seriesId?: string;
      newSeriesTitle?: string;
      category?: string;
      posterUrl?: string;
      bannerUrl?: string;
      description?: string;
      rating?: number;
      views?: number;
      section?: SectionType;
      status?: string;
      episodeNumber?: number;
      episodeTitle?: string;
      rumbleId?: string;
      embedUrl?: string;
      watchUrl?: string;
      durationSec?: number;
    };

    const catalog = await readCatalog();
    const now = new Date().toISOString();

    if (mode === "create_series") {
      const title = (newSeriesTitle || "").trim();
      if (!title) {
        return NextResponse.json({ error: "Vui lòng nhập tên phim" }, { status: 400 });
      }
      const baseSlug = slugify(title) || `series-${Date.now()}`;
      const slug = catalog.some((s) => s.slug === baseSlug)
        ? `${baseSlug}-${Date.now().toString().slice(-4)}`
        : baseSlug;
      const safeViews = Math.max(0, Math.floor(Number(views) || 0));

      const created: Series = {
        id: `ser-${Date.now()}`,
        slug,
        title,
        category,
        rating: Number(rating) || 4.9,
        views: safeViews,
        viewsLabel: formatViews(safeViews),
        timeLabel: "Mới hôm nay",
        posterUrl:
          posterUrl?.trim() ||
          "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&h=900&fit=crop",
        bannerUrl: bannerUrl?.trim() || posterUrl?.trim(),
        section,
        status: status?.trim() || "Đang chiếu",
        description: description?.trim(),
        episodes: [],
        updatedAt: now,
      };
      catalog.unshift(created);
      await writeCatalog(catalog);
      return NextResponse.json({ ok: true, series: catalog });
    }

    if (!embedUrl?.trim()) {
      return NextResponse.json({ error: "Thiếu Link video hoặc Rumble Embed URL" }, { status: 400 });
    }

    const normalized = await normalizeRumbleEpisodeInput(
      embedUrl.trim(),
      watchUrl,
      rumbleId
    );

    let resolvedEpViews = Math.max(
      0,
      Math.floor(Number(views) || Number(normalized.views) || 0)
    );
    if (resolvedEpViews === 0) {
      const fetched = await fetchRumbleViews(normalized.watchUrl || normalized.embedUrl);
      if (typeof fetched === "number" && Number.isFinite(fetched) && fetched > 0) {
        resolvedEpViews = fetched;
      }
    }

    const newEpisode: Episode = {
      id: `ep-${Date.now()}`,
      episodeNumber: Number(episodeNumber) || 1,
      title: episodeTitle?.trim() || `Tập ${Number(episodeNumber) || 1}`,
      rumbleId: normalized.rumbleId || rumbleId || "rumble",
      embedUrl: normalized.embedUrl,
      watchUrl: normalized.watchUrl || watchUrl,
      durationSec: durationSec || normalized.durationSec,
      views: resolvedEpViews,
      addedAt: now,
    };

    if (seriesId) {
      const idx = catalog.findIndex((s) => s.id === seriesId);
      if (idx === -1) {
        return NextResponse.json({ error: "Không tìm thấy phim" }, { status: 404 });
      }
      catalog[idx].episodes.push(newEpisode);
      catalog[idx].episodes.sort((a, b) => a.episodeNumber - b.episodeNumber);
      catalog[idx].latestEpisodeLabel = getLatestEpLabel(catalog[idx].episodes);
      catalog[idx].timeLabel = "Vừa cập nhật";
      catalog[idx].updatedAt = now;
      const sumEpViews = catalog[idx].episodes.reduce(
        (acc, ep) => acc + Math.max(0, Number(ep.views) || 0),
        0
      );
      if (sumEpViews > 0) {
        catalog[idx].views = Math.max(sumEpViews, catalog[idx].views || 0);
        catalog[idx].viewsLabel = formatViews(catalog[idx].views);
      }
      if (section) {
        catalog[idx].section = section;
      }
      const [updatedItem] = catalog.splice(idx, 1);
      catalog.unshift(updatedItem);
    } else {
      const title = newSeriesTitle?.trim() || newEpisode.title;
      const baseSlug = slugify(title) || `series-${Date.now()}`;
      const slug = catalog.some((s) => s.slug === baseSlug)
        ? `${baseSlug}-${Date.now().toString().slice(-4)}`
        : baseSlug;

      const newSeries: Series = {
        id: `ser-${Date.now()}`,
        slug,
        title,
        category,
        rating: Number(rating) || 4.9,
        views: resolvedEpViews,
        viewsLabel: formatViews(resolvedEpViews),
        timeLabel: "Mới hôm nay",
        posterUrl:
          posterUrl?.trim() ||
          "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&h=900&fit=crop",
        bannerUrl: bannerUrl?.trim() || posterUrl?.trim(),
        section,
        status: status?.trim() || "Đang chiếu",
        latestEpisodeLabel: `Tập ${newEpisode.episodeNumber}`,
        description: description?.trim(),
        episodes: [newEpisode],
        updatedAt: now,
      };
      catalog.unshift(newSeries);
    }

    await writeCatalog(catalog);
    return NextResponse.json({ ok: true, series: catalog });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu dữ liệu phim" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    if (!checkAdminAuth(req)) {
      return NextResponse.json({ error: "Sai mật khẩu quản trị" }, { status: 401 });
    }

    const body = await req.json();
    const { action } = body as { action?: "update_series" | "update_episode" | "reorder_episodes" };
    const catalog = await readCatalog();
    const now = new Date().toISOString();

    if (action === "update_series") {
      const {
        seriesId,
        title,
        category,
        section,
        status,
        posterUrl,
        bannerUrl,
        description,
        rating,
        views,
        latestEpisodeLabel,
      } = body as {
        seriesId: string;
        title?: string;
        category?: string;
        section?: SectionType;
        status?: string;
        posterUrl?: string;
        bannerUrl?: string;
        description?: string;
        rating?: number;
        views?: number;
        latestEpisodeLabel?: string;
      };

      const idx = catalog.findIndex((s) => s.id === seriesId);
      if (idx === -1) {
        return NextResponse.json({ error: "Không tìm thấy phim" }, { status: 404 });
      }

      const cur = catalog[idx];
      const nextViews =
        typeof views === "number" && Number.isFinite(views)
          ? Math.max(0, Math.floor(views))
          : cur.views;

      catalog[idx] = {
        ...cur,
        title: title?.trim() || cur.title,
        category: category || cur.category,
        section: section || cur.section,
        status: status?.trim() || cur.status || "Đang chiếu",
        posterUrl: posterUrl?.trim() || cur.posterUrl,
        bannerUrl: bannerUrl?.trim() || (posterUrl?.trim() && cur.bannerUrl === cur.posterUrl ? posterUrl.trim() : cur.bannerUrl),
        description: description !== undefined ? description : cur.description,
        rating: typeof rating === "number" ? rating : cur.rating,
        views: nextViews,
        viewsLabel: formatViews(nextViews),
        latestEpisodeLabel:
          latestEpisodeLabel !== undefined ? latestEpisodeLabel : cur.latestEpisodeLabel,
        updatedAt: now,
      };

      await writeCatalog(catalog);
      return NextResponse.json({ ok: true, series: catalog });
    }

    if (action === "reorder_episodes") {
      const { seriesId, episodeIds } = body as {
        seriesId: string;
        episodeIds: string[];
      };
      const idx = catalog.findIndex((s) => s.id === seriesId);
      if (idx === -1) {
        return NextResponse.json({ error: "Không tìm thấy phim" }, { status: 404 });
      }
      if (!Array.isArray(episodeIds) || episodeIds.length === 0) {
        return NextResponse.json({ error: "Danh sách tập không hợp lệ" }, { status: 400 });
      }
      const epMap = new Map(catalog[idx].episodes.map((ep) => [ep.id, ep]));
      const reordered: Episode[] = [];
      for (const id of episodeIds) {
        const found = epMap.get(id);
        if (found) {
          reordered.push(found);
          epMap.delete(id);
        }
      }
      for (const rest of epMap.values()) {
        reordered.push(rest);
      }
      catalog[idx].episodes = reordered;
      catalog[idx].latestEpisodeLabel = getLatestEpLabel(reordered);
      catalog[idx].updatedAt = now;
      await writeCatalog(catalog);
      return NextResponse.json({ ok: true, series: catalog });
    }

    if (action === "update_episode") {
      const { seriesId, episodeId, episodeNumber, title, embedUrl, watchUrl } = body as {
        seriesId: string;
        episodeId: string;
        episodeNumber?: number;
        title?: string;
        embedUrl?: string;
        watchUrl?: string;
      };

      const idx = catalog.findIndex((s) => s.id === seriesId);
      if (idx === -1) {
        return NextResponse.json({ error: "Không tìm thấy phim" }, { status: 404 });
      }

      const epIdx = catalog[idx].episodes.findIndex((e) => e.id === episodeId);
      if (epIdx === -1) {
        return NextResponse.json({ error: "Không tìm thấy tập phim" }, { status: 404 });
      }

      const curEp = catalog[idx].episodes[epIdx];
      let nextEmbedUrl = curEp.embedUrl;
      let nextWatchUrl = watchUrl !== undefined ? watchUrl : curEp.watchUrl;
      let nextRumbleId = curEp.rumbleId;
      let nextEpViews = curEp.views;

      if (embedUrl?.trim()) {
        const normalized = await normalizeRumbleEpisodeInput(
          embedUrl.trim(),
          nextWatchUrl,
          curEp.rumbleId
        );
        nextEmbedUrl = normalized.embedUrl;
        nextWatchUrl = normalized.watchUrl || nextWatchUrl;
        nextRumbleId = normalized.rumbleId || nextRumbleId;
        if (normalized.views && normalized.views > (nextEpViews || 0)) {
          nextEpViews = normalized.views;
        }
      }

      catalog[idx].episodes[epIdx] = {
        ...curEp,
        episodeNumber:
          typeof episodeNumber === "number" && episodeNumber > 0
            ? episodeNumber
            : curEp.episodeNumber,
        title: title?.trim() || curEp.title,
        rumbleId: nextRumbleId,
        embedUrl: nextEmbedUrl,
        watchUrl: nextWatchUrl,
        views: nextEpViews,
      };

      catalog[idx].episodes.sort((a, b) => a.episodeNumber - b.episodeNumber);
      catalog[idx].latestEpisodeLabel = getLatestEpLabel(catalog[idx].episodes);
      catalog[idx].updatedAt = now;

      await writeCatalog(catalog);
      return NextResponse.json({ ok: true, series: catalog });
    }

    return NextResponse.json({ error: "Hành động không hợp lệ" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật dữ liệu" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    if (!checkAdminAuth(req)) {
      return NextResponse.json({ error: "Sai mật khẩu quản trị" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const seriesId = searchParams.get("seriesId");
    const episodeId = searchParams.get("episodeId");

    if (!seriesId) {
      return NextResponse.json({ error: "Thiếu seriesId" }, { status: 400 });
    }

    let catalog = await readCatalog();
    if (episodeId) {
      catalog = catalog.map((s) => {
        if (s.id !== seriesId) return s;
        const eps = s.episodes.filter((e) => e.id !== episodeId);
        return {
          ...s,
          episodes: eps,
          latestEpisodeLabel: getLatestEpLabel(eps),
        };
      });
    } else {
      catalog = catalog.filter((s) => s.id !== seriesId);
    }

    await writeCatalog(catalog);
    return NextResponse.json({ ok: true, series: catalog });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa dữ liệu" },
      { status: 500 }
    );
  }
}
