import HomeClient from "@/components/HomeClient";
import { readCatalog, readCategories } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [series, categories] = await Promise.all([readCatalog(), readCategories()]);
  return <HomeClient initialSeries={series} categories={categories} />;
}
