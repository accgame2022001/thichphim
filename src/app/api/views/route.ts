import { NextRequest, NextResponse } from "next/server";
import { formatViews, readCatalog, writeCatalog } from "@/lib/catalog";
import { fetchRumbleViews } from "@/lib/rumble";

export async function POST(req: NextRequest) {
  try {
    const { slug, watchUrl } = (await req.json()) as {
      slug?: string;
      watchUrl?: string;
    };
    if (!slug) {
      return NextResponse.json({ error: "Thiếu slug phim" }, { status: 400 });
    }

    const catalog = await readCatalog();
    const idx = catalog.findIndex((s) => s.slug === slug);
    if (idx === -1) {
      return NextResponse.json({ error: "Không tìm thấy phim" }, { status: 404 });
    }

    const targetUrl =
      watchUrl ||
      catalog[idx].episodes.find((e) => e.watchUrl)?.watchUrl ||
      catalog[idx].episodes.find((e) => e.embedUrl)?.embedUrl ||
      "";

    let nextViews = catalog[idx].views || 0;
    if (targetUrl) {
      const rumbleViews = await fetchRumbleViews(targetUrl);
      if (typeof rumbleViews === "number" && Number.isFinite(rumbleViews)) {
        nextViews = rumbleViews;
      }
    } else {
      nextViews += 1;
    }

    catalog[idx].views = nextViews;
    catalog[idx].viewsLabel = formatViews(nextViews);
    await writeCatalog(catalog);

    return NextResponse.json({
      views: nextViews,
      viewsLabel: catalog[idx].viewsLabel,
    });
  } catch {
    return NextResponse.json({ error: "Lỗi cập nhật lượt xem" }, { status: 500 });
  }
}
