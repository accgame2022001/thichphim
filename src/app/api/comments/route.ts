import { NextRequest, NextResponse } from "next/server";
import { readComments, writeComments } from "@/lib/catalog";
import { CommentRecord } from "@/types/video";

export async function GET(req: NextRequest) {
  try {
    const slug = req.nextUrl.searchParams.get("slug")?.trim() || "";
    const all = await readComments();
    const sorted = [...all].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const filtered = slug ? sorted.filter((c) => c.seriesSlug === slug) : sorted.slice(0, 12);
    return NextResponse.json({ comments: filtered });
  } catch {
    return NextResponse.json({ comments: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      seriesSlug?: string;
      seriesTitle?: string;
      episodeLabel?: string;
      author?: string;
      text?: string;
    };

    const seriesSlug = (body.seriesSlug || "").trim();
    const seriesTitle = (body.seriesTitle || "").trim();
    const text = (body.text || "").trim();
    const author = (body.author || "").trim() || "Đạo hữu ẩn danh";
    const episodeLabel = (body.episodeLabel || "").trim() || "Chung";

    if (!seriesSlug || !text) {
      return NextResponse.json(
        { error: "Thiếu thông tin bình luận" },
        { status: 400 }
      );
    }

    const newComment: CommentRecord = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      seriesSlug,
      seriesTitle: seriesTitle || seriesSlug,
      episodeLabel,
      author: author.slice(0, 60),
      text: text.slice(0, 1000),
      createdAt: new Date().toISOString(),
    };

    const existing = await readComments();
    const nextAll = [newComment, ...existing].slice(0, 300);
    await writeComments(nextAll);

    return NextResponse.json({
      ok: true,
      comment: newComment,
      comments: nextAll.filter((c) => c.seriesSlug === seriesSlug),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi gửi bình luận" },
      { status: 500 }
    );
  }
}
