import { NextRequest, NextResponse } from "next/server";
import {
  extractEpisodeAndSeries,
  parseRumbleInput,
  resolveRumbleMetadata,
} from "@/lib/rumble";

export async function POST(req: NextRequest) {
  try {
    const { input } = (await req.json()) as { input?: string };
    const parsed = parseRumbleInput(input || "");
    if (!parsed) {
      return NextResponse.json(
        { error: "Link hoặc mã nhúng <iframe> Rumble không hợp lệ." },
        { status: 400 }
      );
    }

    const meta = await resolveRumbleMetadata(parsed);

    if (!meta.embedUrl) {
      return NextResponse.json(
        {
          error:
            "Không tự động lấy được Embed ID từ link này (video có thể đang ở chế độ Unlisted/Private hoặc Rumble chặn bot). Hãy mở Rumble Studio → bấm Embed → copy nguyên thẻ <iframe> dán vào đây!",
        },
        { status: 422 }
      );
    }

    const { seriesTitle, episodeNumber } = extractEpisodeAndSeries(meta.title);

    return NextResponse.json({
      video: {
        ...meta,
        suggestedSeriesTitle: seriesTitle,
        suggestedEpisodeNumber: episodeNumber,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tra cứu Rumble" },
      { status: 500 }
    );
  }
}
