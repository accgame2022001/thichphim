"use client";

import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  Lightbulb,
  MessageSquare,
  Play,
  Send,
  Share2,
  Star,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Series } from "@/types/video";
import Navbar from "./Navbar";

interface CommentItem {
  id: string;
  author: string;
  text: string;
  time: string;
  episodeLabel: string;
}

function formatViewCount(views: number): string {
  const safe = Math.max(0, Math.floor(views || 0));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, "")}M lượt xem`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, "")}k lượt xem`;
  return `${String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} lượt xem`;
}

export default function WatchClient({
  series,
  related,
  rankings,
}: {
  series: Series;
  related: Series[];
  rankings: Series[];
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const episodes = series.episodes;
  const [activeEp, setActiveEp] = useState(episodes[episodes.length - 1] || episodes[0]);
  const [lightsOff, setLightsOff] = useState(false);
  const [copied, setCopied] = useState(false);
  const [epFilter, setEpFilter] = useState("");
  const [epPage, setEpPage] = useState(1);
  const EPISODES_PER_PAGE = 24;
  const [views, setViews] = useState<number>(series.views || 0);
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [liked, setLiked] = useState(false);
  const viewCountedRef = useRef(false);

  const [comments, setComments] = useState<CommentItem[]>([
    {
      id: "init-1",
      author: "Tu sĩ 8648",
      text: "Đoạn này chuyển cảnh mượt quá, hóng tập kế tiếp!",
      time: "1 giờ trước",
      episodeLabel: activeEp ? `Tập ${activeEp.episodeNumber}` : "Tập 1",
    },
  ]);
  const [authorName, setAuthorName] = useState("Đạo hữu ẩn danh");
  const [commentText, setCommentText] = useState("");

  // Tăng lượt xem thực tế khi người xem mở trang
  useEffect(() => {
    if (viewCountedRef.current) return;
    viewCountedRef.current = true;
    fetch("/api/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: series.slug,
        watchUrl: activeEp?.watchUrl,
        embedUrl: activeEp?.embedUrl,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.views === "number") setViews(d.views);
      })
      .catch(() => {});
  }, [series.slug]);

  useEffect(() => {
    const key = `thichphim_comments_${series.slug}`;
    try {
      const saved = localStorage.getItem(key);
      if (saved) setComments(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, [series.slug]);

  const activeIndex = useMemo(
    () => episodes.findIndex((e) => e.id === activeEp?.id),
    [episodes, activeEp]
  );

  const filteredEpisodes = useMemo(() => {
    const q = epFilter.trim();
    if (!q) return episodes;
    return episodes.filter((ep) => String(ep.episodeNumber).includes(q));
  }, [episodes, epFilter]);

  function handlePrev() {
    if (activeIndex > 0) setActiveEp(episodes[activeIndex - 1]);
  }

  function handleNext() {
    if (activeIndex >= 0 && activeIndex < episodes.length - 1) {
      setActiveEp(episodes[activeIndex + 1]);
    }
  }

  async function handleShare() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  function handlePostComment(e: FormEvent) {
    e.preventDefault();
    if (!commentText.trim()) return;
    const item: CommentItem = {
      id: `cmt-${Date.now()}`,
      author: authorName.trim() || "Đạo hữu",
      text: commentText.trim(),
      time: "Vừa xong",
      episodeLabel: activeEp ? `Tập ${activeEp.episodeNumber}` : "Chung",
    };
    const next = [item, ...comments];
    setComments(next);
    setCommentText("");
    try {
      localStorage.setItem(`thichphim_comments_${series.slug}`, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  return (
    <div className="min-h-screen bg-[#0b0e13]">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        navigateOnSearch
      />

      {lightsOff && (
        <div
          onClick={() => setLightsOff(false)}
          className="fixed inset-0 z-30 bg-black/90 transition"
        />
      )}

      <main className="mx-auto max-w-7xl px-4 py-6">
        <nav className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-gray-400">
          <Link href="/" className="hover:text-rose-400">
            Trang chủ
          </Link>
          <span>/</span>
          <Link href={`/?q=${encodeURIComponent(series.category)}`} className="text-gray-300 transition hover:text-rose-400">{series.category}</Link>
          <span>/</span>
          <span className="font-semibold text-white">{series.title}</span>
          {activeEp && (
            <>
              <span>/</span>
              <span className="font-semibold text-amber-400">
                Tập {activeEp.episodeNumber}
              </span>
            </>
          )}
        </nav>

        <div
          className={`relative aspect-video w-full overflow-hidden rounded-2xl bg-black ring-1 ring-white/10 ${
            lightsOff ? "z-40" : ""
          }`}
        >
          {activeEp?.embedUrl ? (
            <iframe
              key={activeEp.embedUrl}
              src={activeEp.embedUrl}
              className="h-full w-full border-0"
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowFullScreen
              title={activeEp.title}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center text-sm text-gray-400">
              <p>Phim hiện chưa có tập mới, vui lòng quay lại sau.</p>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-5 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Trở về trang chủ</span>
              </Link>
            </div>
          )}
        </div>

        <div
          className={`relative mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#131820] px-4 py-2.5 ${
            lightsOff ? "z-40" : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrev}
              disabled={activeIndex <= 0}
              className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-gray-200 transition hover:bg-white/10 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Tập trước
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={activeIndex < 0 || activeIndex >= episodes.length - 1}
              className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-gray-200 transition hover:bg-white/10 disabled:opacity-40"
            >
              Tập tiếp theo
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLightsOff((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                lightsOff
                  ? "bg-amber-500 text-black"
                  : "bg-white/5 text-gray-200 hover:bg-white/10"
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              {lightsOff ? "Bật đèn" : "Tắt đèn"}
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-gray-200 transition hover:bg-white/10"
            >
              <Share2 className="h-3.5 w-3.5" />
              {copied ? "Đã chép link!" : "Chia sẻ"}
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <section className="rounded-2xl border border-white/10 bg-[#131820] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-white">
                    Danh sách tập ({episodes.length})
                  </h2>
                </div>
                {episodes.length > 10 && (
                  <input
                    type="text"
                    value={epFilter}
                    onChange={(e) => {
                      setEpFilter(e.target.value);
                      setEpPage(1);
                    }}
                    placeholder="Tìm số tập..."
                    className="h-7 w-28 rounded-lg bg-[#0b0e13] px-2.5 text-xs text-gray-100 outline-none ring-1 ring-white/10 focus:ring-rose-400/60"
                  />
                )}
              </div>

              {(() => {
                const totalEpPages = Math.max(
                  1,
                  Math.ceil(filteredEpisodes.length / EPISODES_PER_PAGE)
                );
                const safeEpPage = Math.min(epPage, totalEpPages);
                const pagedEpisodes = filteredEpisodes.slice(
                  (safeEpPage - 1) * EPISODES_PER_PAGE,
                  safeEpPage * EPISODES_PER_PAGE
                );

                return (
                  <>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                      {pagedEpisodes.map((ep) => {
                        const isActive = activeEp?.id === ep.id;
                        return (
                          <button
                            key={ep.id}
                            type="button"
                            onClick={() => setActiveEp(ep)}
                            className={`flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold transition ${
                              isActive
                                ? "bg-rose-500 text-white shadow shadow-rose-500/20"
                                : "bg-[#1b222c] text-gray-200 hover:bg-white/10"
                            }`}
                          >
                            {isActive && <Play className="h-3 w-3 fill-current" />}
                            <span>{series.status === "Hoàn thành" && episodes.length === 1 ? "Full" : `Tập ${ep.episodeNumber}`}</span>
                          </button>
                        );
                      })}
                    </div>

                    {totalEpPages > 1 && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-gray-400">
                        <span>
                          Trang {safeEpPage}/{totalEpPages} ({filteredEpisodes.length} tập)
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            disabled={safeEpPage <= 1}
                            onClick={() => setEpPage((p) => Math.max(1, p - 1))}
                            className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-[#1b222c] px-2 text-gray-200 hover:bg-white/10 disabled:opacity-40"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            <span>Trước</span>
                          </button>
                          {Array.from({ length: totalEpPages }, (_, i) => i + 1).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setEpPage(p)}
                              className={`h-7 min-w-[28px] rounded-lg px-2 font-semibold ${
                                p === safeEpPage
                                  ? "bg-rose-500 text-white"
                                  : "bg-[#1b222c] text-gray-300 hover:bg-white/10"
                              }`}
                            >
                              {p}
                            </button>
                          ))}
                          <button
                            type="button"
                            disabled={safeEpPage >= totalEpPages}
                            onClick={() => setEpPage((p) => Math.min(totalEpPages, p + 1))}
                            className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-[#1b222c] px-2 text-gray-200 hover:bg-white/10 disabled:opacity-40"
                          >
                            <span>Sau</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </section>

            <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#131820]">
              {/* Nền banner mờ giống giao diện mẫu */}
              <div className="absolute inset-0">
                <img
                  src={series.bannerUrl || series.posterUrl}
                  alt={series.title}
                  className="h-full w-full object-cover opacity-30 blur-sm"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0b0e13]/95 via-[#0b0e13]/85 to-[#0b0e13]/55" />
              </div>

              <div className="relative p-5">
                {!showFullDesc ? (
                  <>
                    {/* Thanh trên: Nút Trở về & Yêu thích */}
                    <div className="mb-4 flex items-center justify-between">
                      <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-gray-100 backdrop-blur-sm transition hover:bg-white/20"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Trở về</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => setLiked((v) => !v)}
                        aria-label="Yêu thích"
                        className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition ${
                          liked
                            ? "bg-rose-500 text-white"
                            : "bg-white/10 text-gray-200 hover:bg-white/20"
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} />
                      </button>
                    </div>

                    {/* Nội dung Thông tin phim */}
                    <div className="flex flex-col gap-5 sm:flex-row">
                      <img
                        src={series.posterUrl}
                        alt={series.title}
                        className="h-52 w-36 shrink-0 rounded-xl object-cover shadow-2xl ring-1 ring-white/15"
                      />
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400">
                          THÔNG TIN PHIM
                        </p>
                        <h1 className="break-words text-xl font-extrabold leading-snug text-white sm:text-2xl">
                          {series.title}
                        </h1>
                        <div>
                          <Link
                            href={`/?q=${encodeURIComponent(series.category)}`}
                            className="text-sm font-semibold text-rose-400 transition hover:underline"
                          >
                            {series.category}
                          </Link>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-300">
                            Điểm {(series.rating || 4.8).toFixed(1)}/5
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          </span>
                          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-gray-200">
                            {new Date(series.updatedAt || Date.now()).getFullYear()}
                          </span>
                          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-gray-200">
                            {series.status === "Hoàn thành" && episodes.length === 1 ? "Full" : `${episodes.length} tập`}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-gray-200">
                            <Eye className="h-3 w-3 text-gray-400" />
                            {formatViewCount(views)}
                          </span>
                          {(() => {
                            const st = series.status || "Đang chiếu";
                            const cls =
                              st === "Hoàn thành"
                                ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-300"
                                : st === "Sắp chiếu"
                                ? "border-amber-400/40 bg-amber-500/10 text-amber-300"
                                : st === "Tạm dừng"
                                ? "border-gray-400/40 bg-gray-500/10 text-gray-300"
                                : "border-cyan-400/40 bg-cyan-500/10 text-cyan-300";
                            return (
                              <span className={`rounded-full border px-2.5 py-0.5 font-medium ${cls}`}>
                                {st}
                              </span>
                            );
                          })()}
                        </div>

                        <p className="line-clamp-3 whitespace-pre-line break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-gray-300">
                          {series.description || "Chưa có mô tả cho bộ phim này."}
                        </p>

                        {series.description && (
                          <button
                            type="button"
                            onClick={() => setShowFullDesc(true)}
                            className="text-xs font-bold text-rose-400 transition hover:text-rose-300"
                          >
                            Xem thêm
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  /* Chế độ Mô tả phim chi tiết giống hình 3 */
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setShowFullDesc(false)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-gray-100 transition hover:bg-white/20"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Quay lại</span>
                    </button>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400">
                        MÔ TẢ PHIM
                      </p>
                      <h2 className="break-words text-xl font-extrabold text-white sm:text-2xl">
                        {series.title}
                      </h2>
                    </div>

                    <div className="max-h-72 overflow-y-auto pr-2 text-sm leading-relaxed text-gray-200 whitespace-pre-line break-words [overflow-wrap:anywhere]">
                      {series.description || "Chưa có mô tả chi tiết cho bộ phim này."}
                    </div>
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#131820] p-4">
              <div className="mb-4 flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-rose-400" />
                <h2 className="text-sm font-bold text-white">
                  Luận Đạo ({comments.length})
                </h2>
              </div>

              <form onSubmit={handlePostComment} className="mb-5 space-y-2.5">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Tên hiển thị..."
                    className="h-9 rounded-lg bg-[#0b0e13] px-3 text-xs text-gray-100 outline-none ring-1 ring-white/10 focus:ring-rose-400/60 sm:w-48"
                  />
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Nhập bình luận về tập phim..."
                    className="h-9 flex-1 rounded-lg bg-[#0b0e13] px-3 text-xs text-gray-100 outline-none ring-1 ring-white/10 focus:ring-rose-400/60"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-rose-500 px-4 text-xs font-bold text-white hover:bg-rose-400"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Gửi
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-[#0b0e13] p-3 ring-1 ring-white/5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-amber-400">{c.author}</span>
                      <span className="text-gray-500">
                        {c.episodeLabel} • {c.time}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-gray-200">{c.text}</p>
                  </div>
                ))}
              </div>
            </section>

            {related.length > 0 && (
              <section className="space-y-3">
                <h3 className="border-l-4 border-rose-500 pl-3 text-base font-bold text-white">
                  Có thể bạn thích
                </h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {related.map((item) => (
                    <Link
                      key={item.id}
                      href={`/watch/${item.slug}`}
                      className="group overflow-hidden rounded-xl bg-[#151a22] ring-1 ring-white/5 hover:ring-rose-400/40"
                    >
                      <div className="relative aspect-[2/3]">
                        <img
                          src={item.posterUrl}
                          alt={item.title}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                        {item.latestEpisodeLabel && (
                          <span className="absolute bottom-2 right-2 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-black">
                            {item.latestEpisodeLabel}
                          </span>
                        )}
                      </div>
                      <p className="line-clamp-2 p-2 text-xs font-semibold text-gray-200 group-hover:text-amber-400">
                        {item.title}
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="lg:col-span-4">
            <div className="sticky top-20 rounded-2xl border border-white/10 bg-[#131820] p-4">
              <h2 className="mb-3 text-base font-bold text-white">Xếp Hạng Tuần</h2>
              <div className="space-y-2">
                {rankings.map((item, idx) => (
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
                      src={item.posterUrl}
                      alt={item.title}
                      className="h-12 w-9 shrink-0 rounded object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-100">
                        {item.title}
                      </p>
                      <p className="text-xs text-gray-400">
                        {formatViewCount(item.id === series.id ? views : item.views)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
