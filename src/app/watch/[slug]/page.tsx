import { notFound } from "next/navigation";
import WatchClient from "@/components/WatchClient";
import { readCatalog } from "@/lib/catalog";
import { parseRumbleInput, resolveRumbleMetadata } from "@/lib/rumble";

export const dynamic = "force-dynamic";

export default async function WatchPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const catalog = await readCatalog();
  const series = catalog.find((s) => s.slug === slug);

  if (!series) {
    notFound();
  }

  const resolvedEpisodes = await Promise.all(
    series.episodes.map(async (ep) => {
      if (ep.embedUrl && ep.embedUrl.includes("rumble.com/") && !ep.embedUrl.includes("/embed/")) {
        const parsed = parseRumbleInput(ep.embedUrl);
        if (parsed && !parsed.isDirectEmbed) {
          try {
            const meta = await resolveRumbleMetadata(parsed);
            if (meta.embedUrl) {
              return {
                ...ep,
                embedUrl: meta.embedUrl,
                watchUrl: ep.watchUrl || meta.watchUrl || ep.embedUrl,
                rumbleId: meta.id || ep.rumbleId,
              };
            }
          } catch {
            // fallback to existing
          }
        }
      }
      return ep;
    })
  );

  const resolvedSeries = { ...series, episodes: resolvedEpisodes };
  const related = catalog.filter((s) => s.id !== series.id).slice(0, 8);
  const rankings = [...catalog]
    .sort((a, b) => (b.views || 0) - (a.views || 0))
    .slice(0, 10);
  return <WatchClient series={resolvedSeries} related={related} rankings={rankings} />;
}
