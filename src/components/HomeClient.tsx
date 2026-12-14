"use client";

import {
  ChevronLeft,
  ChevronRight,
  Eye,
  MessageSquare,
  Play,
  Smartphone,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CategoryItem, Series } from "@/types/video";
import Navbar, { ThichPhimLogo } from "./Navbar";

const FALLBACK_POSTER =
  "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&h=900&fit=crop";

const POPULAR_TAGS = [
  "Tiên nghịch",
  "Đấu phá thương khung",
  "Huyền huyễn",
  "Tiên hiệp",
  "Kiếm Hiệp",
];

const RECENT_COMMENTS = [
  {
    id: "c1",
    author: "꧁❄Đô Tuyết❄꧂",
    time: "2 ngày",
    quote: "Hay quá, Vương Lâm bá đạo thật sự!",
    seriesTitle: "Tiên Nghịch",
    seriesSlug: "tien-nghich",
    episode: "Tập 170",
  },
  {
    id: "c2",
    author: "꧁ HL Hoang ꧂🌑",
    time: "2 ngày",
    quote: "Hắc Hoàng đúng cây hài 😂😂😂",
    seriesTitle: "Già Thiên",
    seriesSlug: "gia-thien",
    episode: "Tập 193",
  },
  {
    id: "c3",
    author: "Tu sĩ 8648",
    time: "3 ngày",
    quote: "Đoạn Tần Mục phá trận đỉnh cao luôn.",
    seriesTitle: "Mục Thần Ký",
    seriesSlug: "muc-than-ky",
    episode: "Tập 112",
  },
  {
    id: "c4",
    author: "vzrchk9nmw",
    time: "3 ngày",
    quote: "Hàn Lập lại chuẩn bị chạy trốn nữa rồi.",
    seriesTitle: "Phàm Nhân Tu Tiên: Mộ Lan Chi Chiến",
    seriesSlug: "pham-nhan-tu-tien",
    episode: "Tập 203",
  },
  {
    id: "c5",
    author: "Yên Kim 3425",
    time: "4 ngày",
    quote: "Hình ảnh 3D mượt, xem trên Thích phim rất ổn.",
    seriesTitle: "Nhất Niệm Vĩnh Hằng (Phần 4)",
    seriesSlug: "nhat-niem-vinh-hang-phan-4",
    episode: "Tập 23",
  },
  {
    id: "c6",
    author: "Dylan Kha",
    time: "4 ngày",
    quote: "Hóng tập mới mỗi tuần!",
    seriesTitle: "Đạo Yêu Hành",
    seriesSlug: "dao-yeu-hanh",
    episode: "Tập 38",
  },
];

function getThumbnailBadge(item: Series): { label: string; isFull: boolean } | null {
  const count = item.episodes?.length || 0;
  if (item.status === "Hoàn thành") {
    if (count <= 1) {
      return { label: "FULL", isFull: true };
    }
    return { label: `FULL • ${count} TẬP`, isFull: true };
  }
  if (item.latestEpisodeLabel) {
    return { label: item.latestEpisodeLabel, isFull: false };
  }
  if (count > 0) {
    const lastEp = item.episodes[count - 1];
    return { label: `Tập ${lastEp.episodeNumber}`, isFull: false };
  }
  return null;
}

function formatViewCount(views: number): string {
  const safe = Math.max(0, Math.floor(Number(views) || 0));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, "")}M lượt xem`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, "")}k lượt xem`;
  return `${String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} lượt xem`;
}

function MovieGridSection({
  id,
  title,
  items,
  columns = 5,
}: {
  id?: string;
  title: string;
  items: Series[];
  columns?: 4 | 5;
}) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [title, items.length]);

  if (!items.length) return null;

  const pageSize = columns === 5 ? 10 : 8;
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleItems = items.slice((safePage - 1) * pageSize, safePage * pageSize);
  const gridCols =
    columns === 5
      ? "grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
      : "grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4";

  return (
    <section id={id} className="scroll-mt-20 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-l-4 border-rose-500 pl-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-white sm:text-xl">{title}</h2>
          <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-gray-400">
            {items.length} phim
          </span>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center gap-1 text-xs">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-[#151a22] px-2 text-gray-300 ring-1 ring-white/10 transition hover:bg-white/10 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Trước</span>
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                className={`h-7 min-w-[28px] rounded-lg px-2 font-semibold transition ${
                  p === safePage
                    ? "bg-rose-500 text-white"
                    : "bg-[#151a22] text-gray-300 ring-1 ring-white/10 hover:bg-white/10"
                }`}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-[#151a22] px-2 text-gray-300 ring-1 ring-white/10 transition hover:bg-white/10 disabled:opacity-40"
            >
              <span className="hidden sm:inline">Sau</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className={`grid ${gridCols}`}>
        {visibleItems.map((item) => (
          <Link
            key={item.id}
            href={`/watch/${item.slug}`}
            className="group overflow-hidden rounded-xl bg-[#151a22] ring-1 ring-white/5 transition hover:-translate-y-1 hover:ring-rose-400/40"
          >
            <div className="relative aspect-[2/3] w-full overflow-hidden">
              <img
                src={item.posterUrl || FALLBACK_POSTER}
                alt={item.title}
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/95 via-black/40 to-transparent" />

              {item.timeLabel && (
                <span className="absolute left-2 top-2 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-medium text-gray-200 backdrop-blur-sm">
                  {item.timeLabel}
                </span>
              )}

              {(() => {
                const badge = getThumbnailBadge(item);
                if (!badge) return null;
                return (
                  <span
                    className={`absolute bottom-2 right-2 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase text-black shadow ${
                      badge.isFull ? "bg-emerald-400" : "bg-amber-500"
                    }`}
                  >
                    {badge.label}
                  </span>
                );
              })()}

              <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg">
                  <Play className="h-5 w-5 fill-current pl-0.5" />
                </div>
              </div>
            </div>
            <div className="p-2.5">
              <h3 className="line-clamp-2 text-sm font-semibold text-gray-100 group-hover:text-amber-400">
                {item.title}
              </h3>
              <div className="mt-1 flex items-center justify-between gap-1 text-[11px] text-gray-400">
                <span className="flex items-center gap-1 truncate">
                  <Eye className="h-3 w-3 shrink-0" />
                  <span className="truncate">{formatViewCount(item.views)}</span>
                </span>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    item.status === "Hoàn thành"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : item.status === "Sắp chiếu"
                      ? "bg-amber-500/15 text-amber-300"
                      : item.status === "Tạm dừng"
                      ? "bg-white/10 text-gray-400"
                      : "bg-cyan-500/15 text-cyan-300"
                  }`}
                >
                  {item.status || "Đang chiếu"}
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function HomeClient({
  initialSeries,
  categories,
}: {
  initialSeries: Series[];
  categories: CategoryItem[];
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [heroIdx, setHeroIdx] = useState(0);
  const [rankTab, setRankTab] = useState<"views" | "votes">("views");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q) setSearchQuery(q);
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return initialSeries;
    return initialSeries.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }, [initialSeries, searchQuery]);

  const featuredList = useMemo(() => {
    const list = initialSeries.filter((s) => s.section === "featured");
    return list.length ? list : initialSeries.slice(0, 6);
  }, [initialSeries]);

  const activeHero = featuredList[heroIdx % Math.max(featuredList.length, 1)];

  const latestItems = useMemo(() => {
    return [...initialSeries]
      .filter((s) => s.section === "latest" || s.timeLabel === "Vừa cập nhật")
      .sort(
        (a, b) =>
          new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
      );
  }, [initialSeries]);
  const recommendedItems = useMemo(
    () => initialSeries.filter((s) => s.section === "recommended"),
    [initialSeries]
  );

  const weeklyRankings = useMemo(() => {
    const sorted = [...initialSeries];
    if (rankTab === "votes") {
      sorted.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else {
      sorted.sort((a, b) => (b.views || 0) - (a.views || 0));
    }
    return sorted.slice(0, 10);
  }, [initialSeries, rankTab]);

  return (
    <div className="min-h-screen bg-[#0b0e13]">
      <Navbar searchQuery={searchQuery} onSearchChange={setSearchQuery} />

      {searchQuery.trim() ? (
        <main className="mx-auto max-w-7xl px-4 py-8">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm text-gray-400">
              Tìm thấy <span className="font-bold text-amber-400">{filtered.length}</span> bộ phim phù hợp
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                window.history.replaceState(null, "", "/");
              }}
              className="rounded-full bg-white/10 px-3 py-1 text-xs text-gray-200 hover:bg-white/20"
            >
              Xóa tìm kiếm
            </button>
          </div>
          <MovieGridSection
            title={`Kết quả tìm kiếm cho "${searchQuery}"`}
            items={filtered}
          />
        </main>
      ) : (
        <>
          {/* Hero Showcase */}
          {activeHero && (
            <section className="relative overflow-hidden border-b border-white/10 bg-[#11161f]">
              <div className="absolute inset-0">
                <img
                  src={activeHero.bannerUrl || activeHero.posterUrl || FALLBACK_POSTER}
                  alt={activeHero.title}
                  className="h-full w-full object-cover opacity-35 blur-[2px]"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0b0e13] via-[#0b0e13]/85 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b0e13] via-transparent to-[#0b0e13]/40" />
              </div>

              <div className="relative mx-auto max-w-7xl px-4 py-8 sm:py-12">
                <div className="grid items-center gap-6 md:grid-cols-12">
                  <div className="space-y-3.5 md:col-span-7">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-rose-500/20 px-3 py-1 font-semibold text-rose-400 ring-1 ring-rose-400/30">
                        Nổi bật hôm nay
                      </span>
                      <button type="button" onClick={() => setSearchQuery(activeHero.category)} className="rounded-full bg-white/10 px-3 py-1 text-gray-200 transition hover:bg-rose-500 hover:text-white">
                        {activeHero.category}
                      </button>
                      {activeHero.rating && (
                        <span className="flex items-center gap-1 text-amber-300">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          Điểm {activeHero.rating.toFixed(1)}/5
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-gray-300">
                        <Eye className="h-3.5 w-3.5 text-gray-400" />
                        {formatViewCount(activeHero.views)}
                      </span>
                      {(() => {
                        const heroBadge = getThumbnailBadge(activeHero);
                        if (!heroBadge) return null;
                        return (
                          <span className="font-semibold text-emerald-400">
                            {heroBadge.label}
                          </span>
                        );
                      })()}
                      <span className="rounded-full border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-0.5 font-medium text-cyan-300">
                        {activeHero.status || "Đang chiếu"}
                      </span>
                    </div>

                    <h1 className="text-2xl font-extrabold text-white sm:text-4xl">
                      {activeHero.title}
                    </h1>

                    {activeHero.description && (
                      <p className="line-clamp-3 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-gray-300">
                        {activeHero.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <Link
                        href={`/watch/${activeHero.slug}`}
                        className="inline-flex items-center gap-2 rounded-full bg-rose-500 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-rose-500/25 transition hover:bg-rose-400"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>Xem ngay</span>
                      </Link>
                      <Link
                        href={`/watch/${activeHero.slug}`}
                        className="inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                      >
                        Thông tin phim
                      </Link>
                    </div>
                  </div>

                  <div className="md:col-span-5">
                    <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-2">
                      {featuredList.map((f, idx) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setHeroIdx(idx)}
                          className={`group w-24 shrink-0 text-left transition ${
                            idx === heroIdx ? "scale-105" : "opacity-65 hover:opacity-100"
                          }`}
                        >
                          <div
                            className={`relative aspect-[2/3] overflow-hidden rounded-xl ${
                              idx === heroIdx
                                ? "ring-2 ring-rose-400 shadow-lg shadow-rose-500/20"
                                : ""
                            }`}
                          >
                            <img
                              src={f.posterUrl || FALLBACK_POSTER}
                              alt={f.title}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <p
                            className={`mt-1.5 line-clamp-1 text-[11px] font-medium ${
                              idx === heroIdx ? "text-rose-400" : "text-gray-300"
                            }`}
                          >
                            {f.title}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Main Content + Sidebar */}
          <main className="mx-auto max-w-7xl space-y-10 px-4 py-8">
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="space-y-10 lg:col-span-8">
                <MovieGridSection
                  id="moi-cap-nhat"
                  title="Mới Cập Nhật"
                  items={latestItems.length ? latestItems : initialSeries}
                  columns={4}
                />
                <MovieGridSection
                  id="de-xuat"
                  title="Đề Xuất"
                  items={recommendedItems.length ? recommendedItems : initialSeries}
                  columns={4}
                />
              </div>

              {/* Sidebar: Xếp Hạng Tuần */}
              <aside className="lg:col-span-4">
                <div className="sticky top-20 rounded-2xl border border-white/10 bg-[#131820] p-4">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-base font-bold text-white">Xếp Hạng Tuần</h2>
                    <div className="flex rounded-lg bg-[#0b0e13] p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setRankTab("views")}
                        className={`rounded-md px-2.5 py-1 font-medium transition ${
                          rankTab === "views"
                            ? "bg-rose-500 text-white"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        Lượt xem
                      </button>
                      <button
                        type="button"
                        onClick={() => setRankTab("votes")}
                        className={`rounded-md px-2.5 py-1 font-medium transition ${
                          rankTab === "votes"
                            ? "bg-rose-500 text-white"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        Bình chọn
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {weeklyRankings.map((item, idx) => (
                      <Link
                        key={item.id}
                        href={`/watch/${item.slug}`}
                        className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-white/5"
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-extrabold ${
                            idx === 0
                              ? "bg-amber-400 text-black"
                              : idx === 1
                              ? "bg-gray-300 text-black"
                              : idx === 2
                              ? "bg-amber-700 text-white"
                              : "bg-white/10 text-gray-300"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <img
                          src={item.posterUrl || FALLBACK_POSTER}
                          alt={item.title}
                          className="h-12 w-9 shrink-0 rounded object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-100">
                            {item.title}
                          </p>
                          <p className="text-xs text-gray-400">
                            {rankTab === "views"
                              ? formatViewCount(item.views)
                              : `Điểm ${(item.rating || 4.8).toFixed(1)}/5`}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </aside>
            </div>

            {/* Các mục theo Danh mục động từ Admin */}
            {categories.map((cat) => {
              const catItems = initialSeries.filter(
                (s) =>
                  s.category.toLowerCase() === cat.name.toLowerCase() ||
                  s.section === cat.slug
              );
              return (
                <MovieGridSection
                  key={cat.id}
                  id={cat.slug}
                  title={cat.name}
                  items={catItems}
                />
              );
            })}

            {/* Luận Đạo Gần Đây */}
            <section
              id="luan-dao"
              className="rounded-2xl border border-white/10 bg-[#131820] p-5"
            >
              <div className="mb-4 flex items-center justify-between border-l-4 border-rose-500 pl-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Luận Đạo Gần Đây</h2>
                  <p className="text-xs text-gray-400">Bình luận mới từ cộng đồng</p>
                </div>
                <MessageSquare className="h-5 w-5 text-rose-400" />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {RECENT_COMMENTS.map((c) => (
                  <Link
                    key={c.id}
                    href={`/watch/${c.seriesSlug}`}
                    className="rounded-xl bg-[#0b0e13] p-3.5 ring-1 ring-white/5 transition hover:ring-rose-400/30"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-amber-400">{c.author}</span>
                      <span className="text-gray-500">• {c.time}</span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm text-gray-200">“{c.quote}”</p>
                    <p className="mt-2 truncate text-[11px] text-gray-400">
                      tại <span className="text-gray-200">{c.seriesTitle}</span> · {c.episode}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          </main>
        </>
      )}

      {/* Footer Thích phim */}
      <footer className="border-t border-white/10 bg-[#080a0e] py-10 text-xs text-gray-400">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 md:grid-cols-3">
          <div className="space-y-3">
            <ThichPhimLogo />
            <p className="leading-relaxed text-gray-400">
              Nơi thưởng thức những bộ phim hoạt hình 3D tiên hiệp, huyền huyễn, kiếm hiệp hay nhất và cập nhật liên tục tại Thích phim.
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="text-sm font-bold text-white">Tìm kiếm nhiều</p>
            <div className="flex flex-wrap gap-1.5">
              {POPULAR_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setSearchQuery(tag);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="rounded-full bg-white/5 px-3 py-1 text-xs text-gray-300 transition hover:bg-rose-500 hover:text-white"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-sm font-bold text-white">Tải ứng dụng</p>
            <p className="text-gray-400">Xem phim mọi lúc trên iOS và Android.</p>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#131820] px-3 py-1.5 text-gray-200">
                <Smartphone className="h-3.5 w-3.5 text-rose-400" />
                Google Play
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#131820] px-3 py-1.5 text-gray-200">
                <Smartphone className="h-3.5 w-3.5 text-rose-400" />
                App Store
              </span>
            </div>
          </div>
        </div>

        <div className="mx-auto mt-8 max-w-7xl border-t border-white/5 px-4 pt-6 text-center text-[11px] text-gray-500">
          © 2026 Thích phim • Trình phát tích hợp Rumble Studio.
        </div>
      </footer>
    </div>
  );
}
