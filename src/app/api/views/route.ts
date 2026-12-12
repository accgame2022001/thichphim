import { NextRequest, NextResponse } from "next/server";
import { formatViews, readCatalog, writeCatalog } from "@/lib/catalog";
import { fetchRumbleViews } from "@/lib/rumble";
import { Series } from "@/types/video";

async function syncSeriesEpisodeViews(series: Series): Promise<{
  series: Series;
  syncedCount: number;
  rumbleTotal: number;
}> {
  let syncedCount = 0;
  const updatedEpisodes = await Promise.all(
    series.episodes.map(async (ep) => {
      const target = ep.watchUrl || ep.embedUrl;
      if (!target) return ep;
      const fetched = await fetchRumbleViews(target);
      if (typeof fetched === "number" && Number.isFinite(fetched)) {
        syncedCount += 1;
        return {
          ...ep,
          views: Math.max(Number(ep.views) || 0, fetched),
        };
      }
      return ep;
    })
  );

  const rumbleTotal = updatedEpisodes.reduce(
    (acc, ep) => acc + Math.max(0, Number(ep.views) || 0),
    0
  );

  const nextViews =
    rumbleTotal > 0 ? Math.max(rumbleTotal, Number(series.views) || 0) : Number(series.views) || 0;

  return {
    series: {
      ...series,
      episodes: updatedEpisodes,
      views: nextViews,
      viewsLabel: formatViews(nextViews),
    },
    syncedCount,
    rumbleTotal,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      slug?: string;
      seriesId?: string;
      syncAll?: boolean;
    };

    const catalog = await readCatalog();

    // Chế độ Admin đồng bộ lượt xem từ Rumble cho toàn bộ hoặc 1 phim
    if (body.syncAll || body.seriesId) {
      let totalSyncedEpisodes = 0;
      const updatedCatalog = await Promise.all(
        catalog.map(async (s) => {
          if (body.seriesId && s.id !== body.seriesId) return s;
          const res = await syncSeriesEpisodeViews(s);
          totalSyncedEpisodes += res.syncedCount;
          return res.series;
        })
      );

      let persisted = true;
      try {
        await writeCatalog(updatedCatalog);
      } catch {
        persisted = false;
      }

      return NextResponse.json({
        ok: true,
        series: updatedCatalog,
        syncedEpisodes: totalSyncedEpisodes,
        persisted,
      });
    }

    // Chế độ người xem mở trang /watch/[slug]
    const { slug } = body;
    if (!slug) {
      return NextResponse.json({ error: "Thiếu slug phim" }, { status: 400 });
    }

    const idx = catalog.findIndex((s) => s.slug === slug);
    if (idx === -1) {
      return NextResponse.json({ error: "Không tìm thấy phim" }, { status: 404 });
    }

    const currentViews = Math.max(0, Number(catalog[idx].views) || 0);
    const synced = await syncSeriesEpisodeViews(catalog[idx]);

    // Nếu tổng view từ Rumble > currentViews thì dùng tổng view Rumble;
    // nếu không (do Rumble bị chặn hoặc vẫn bằng cũ) thì cộng +1 khi người dùng mở xem
    const nextViews =
      synced.rumbleTotal > currentViews
        ? synced.rumbleTotal
        : Math.max(synced.rumbleTotal, currentViews + 1);

    catalog[idx] = {
      ...synced.series,
      views: nextViews,
      viewsLabel: formatViews(nextViews),
    };

    let persisted = true;
    try {
      await writeCatalog(catalog);
    } catch {
      persisted = false;
    }

    return NextResponse.json({
      views: nextViews,
      viewsLabel: catalog[idx].viewsLabel,
      rumbleTotal: synced.rumbleTotal,
      persisted,
    });
  } catch {
    return NextResponse.json({ error: "Lỗi cập nhật lượt xem" }, { status: 500 });
  }
}
