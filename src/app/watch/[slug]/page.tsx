import { notFound } from "next/navigation";
import WatchClient from "@/components/WatchClient";
import { readCatalog } from "@/lib/catalog";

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

  const related = catalog.filter((s) => s.id !== series.id).slice(0, 8);
  const rankings = [...catalog]
    .sort((a, b) => (b.views || 0) - (a.views || 0))
    .slice(0, 10);
  return <WatchClient series={series} related={related} rankings={rankings} />;
}
