import HomeClient from "@/components/HomeClient";
import { readCatalog, readCategories, readComments } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [series, categories, comments] = await Promise.all([
    readCatalog(),
    readCategories(),
    readComments(),
  ]);
  const recentComments = [...comments]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 9);
  return (
    <HomeClient
      initialSeries={series}
      categories={categories}
      initialComments={recentComments}
    />
  );
}
