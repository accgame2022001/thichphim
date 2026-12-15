"use client";

import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileSpreadsheet,
  Film,
  FolderPlus,
  GripVertical,
  Layers,
  Link as LinkIcon,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { exportCatalogToExcel } from "@/lib/excelExport";
import { CategoryItem, Episode, RumbleVideoItem, SectionType, Series } from "@/types/video";

interface LookedUpVideo extends RumbleVideoItem {
  suggestedSeriesTitle?: string;
  suggestedEpisodeNumber?: number;
}

async function safeJson(res: Response) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { error: text.slice(0, 180) };
  }
}


async function compressImageFile(file: File, maxWidth = 480): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP...)");
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("File ảnh không hợp lệ"));
    el.src = dataUrl;
  });

  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, w, h);

  const webp = canvas.toDataURL("image/webp", 0.82);
  if (webp.startsWith("data:image/webp")) return webp;
  return canvas.toDataURL("image/jpeg", 0.84);
}

const MOVIES_PER_PAGE = 6;
const SCANNED_PER_PAGE = 6;

export default function AdminPage() {
  // --- AUTH GATE ---
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminPassword, setAdminPassword] = useState("");
  const [loginInput, setLoginInput] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  const [activeTab, setActiveTab] = useState<"rumble" | "movies" | "categories">("rumble");
  const [catalog, setCatalog] = useState<Series[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // --- TAB 1: RUMBLE STUDIO ---
  const [channelUrl, setChannelUrl] = useState("");
  const [channelPage, setChannelPage] = useState(1);
  const [scanning, setScanning] = useState(false);
  const [scannedVideos, setScannedVideos] = useState<RumbleVideoItem[]>([]);
  const [scannedPage, setScannedPage] = useState(1);
  const [rumbleInput, setRumbleInput] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<LookedUpVideo | null>(null);
  const [targetSeriesId, setTargetSeriesId] = useState("");
  const [newSeriesTitle, setNewSeriesTitle] = useState("");
  const [category, setCategory] = useState("Huyền Huyễn");
  const [section, setSection] = useState<SectionType>("latest");
  const [episodeNumber, setEpisodeNumber] = useState(1);
  const [saving, setSaving] = useState(false);

  // --- TAB 2: QUẢN LÝ PHIM & TỪNG TẬP + PHÂN TRANG ---
  const [movieSearch, setMovieSearch] = useState("");
  const [moviesPage, setMoviesPage] = useState(1);
  const [syncingViews, setSyncingViews] = useState(false);
  const [showCreateSeries, setShowCreateSeries] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: "",
    category: "Huyền Huyễn",
    section: "latest" as SectionType,
    status: "Đang chiếu",
    posterUrl: "",
    description: "",
    rating: 4.9,
    views: 0,
  });

  const [editingSeries, setEditingSeries] = useState<Series | null>(null);
  const [managingEpisodesSeriesId, setManagingEpisodesSeriesId] = useState<string | null>(null);
  const [episodeSearch, setEpisodeSearch] = useState("");
  const [draggingEpId, setDraggingEpId] = useState<string | null>(null);
  const [dragOverEpId, setDragOverEpId] = useState<string | null>(null);
  const [editingEpisode, setEditingEpisode] = useState<{
    seriesId: string;
    ep: Episode;
  } | null>(null);
  const [newManualEp, setNewManualEp] = useState({
    episodeNumber: 1,
    title: "",
    embedUrl: "",
  });

  // --- TAB 3: QUẢN LÝ DANH MỤC ---
  const [newCatName, setNewCatName] = useState("");
  const [editingCat, setEditingCat] = useState<CategoryItem | null>(null);

  async function verifyAndEnter(pw: string) {
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw }),
    });
    if (!res.ok) return false;
    setAdminPassword(pw);
    setIsAuthenticated(true);
    try {
      sessionStorage.setItem("thichphim_admin_pw", pw);
    } catch {
      // ignore
    }
    return true;
  }

  useEffect(() => {
    try {
      const savedPw = sessionStorage.getItem("thichphim_admin_pw");
      if (savedPw) {
        verifyAndEnter(savedPw);
      }
    } catch {
      // ignore
    }
  }, []);

  async function loadAll() {
    const [catRes, catgRes] = await Promise.all([
      fetch("/api/catalog"),
      fetch("/api/categories"),
    ]);
    const catData = await safeJson(catRes);
    const catgData = await safeJson(catgRes);
    setCatalog(catData.series || []);
    const list: CategoryItem[] = catgData.categories || [];
    setCategories(list);
    if (list.length && !list.some((c) => c.name === category)) {
      setCategory(list[0].name);
    }
  }

  useEffect(() => {
    if (isAuthenticated) {
      loadAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);
    try {
      const ok = await verifyAndEnter(loginInput);
      if (!ok) {
        setLoginError("Mật khẩu quản trị không đúng.");
      }
    } catch {
      setLoginError("Không thể kết nối máy chủ xác thực.");
    } finally {
      setLoginLoading(false);
    }
  }

  function handleLogout() {
    setIsAuthenticated(false);
    setAdminPassword("");
    setLoginInput("");
    try {
      sessionStorage.removeItem("thichphim_admin_pw");
    } catch {
      // ignore
    }
  }

  function clearAlerts() {
    setErrorMsg("");
    setStatusMsg("");
  }

  async function applySelectedVideo(video: LookedUpVideo) {
    clearAlerts();
    let finalVideo = video;

    // Nếu video quét từ kênh chưa có sẵn embedUrl thì gọi lookup bổ sung
    if (!finalVideo.embedUrl && finalVideo.watchUrl) {
      try {
        const res = await fetch("/api/rumble/lookup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: finalVideo.watchUrl }),
        });
        const data = await safeJson(res);
        if (!res.ok) {
          setErrorMsg(data.error || "Không lấy được Embed URL cho video này.");
          return;
        }
        finalVideo = data.video;
      } catch {
        setErrorMsg("Lỗi lấy thông tin nhúng cho video này.");
        return;
      }
    }

    setSelectedVideo(finalVideo);
    const suggestedTitle = (finalVideo.suggestedSeriesTitle || finalVideo.title || "").trim();
    const matched = catalog.find(
      (s) => s.title.toLowerCase() === suggestedTitle.toLowerCase()
    );
    if (matched) {
      setTargetSeriesId(matched.id);
      setNewSeriesTitle(matched.title);
    } else {
      setTargetSeriesId("");
      setNewSeriesTitle(suggestedTitle);
    }
    setEpisodeNumber(finalVideo.suggestedEpisodeNumber || 1);
  }

  async function handleScanChannel() {
    clearAlerts();
    setScanning(true);
    try {
      const res = await fetch("/api/rumble/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelUrl, page: channelPage }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Quét kênh Rumble thất bại");
      setScannedVideos(data.videos || []);
      setScannedPage(1);
      setStatusMsg(`Đã quét được ${data.videos?.length || 0} video từ kênh Rumble (trang ${channelPage}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi quét kênh Rumble");
    } finally {
      setScanning(false);
    }
  }

  async function handleLookupRumble() {
    clearAlerts();
    setLookingUp(true);
    try {
      const res = await fetch("/api/rumble/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: rumbleInput }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Không nhận diện được link Rumble");
      await applySelectedVideo(data.video);
      setStatusMsg(`Đã lấy được video: "${data.video.title}". Kiểm tra thông tin bên dưới rồi bấm Lưu.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi tra cứu Rumble");
    } finally {
      setLookingUp(false);
    }
  }

  async function handleSaveVideo() {
    if (!selectedVideo) return;
    clearAlerts();
    setSaving(true);
    try {
      const res = await fetch("/api/catalog", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": adminPassword,
        },
        body: JSON.stringify({
          mode: "add_episode",
          seriesId: targetSeriesId || undefined,
          newSeriesTitle: targetSeriesId ? undefined : newSeriesTitle || selectedVideo.title,
          category,
          posterUrl: selectedVideo.thumbnailUrl,
          bannerUrl: selectedVideo.thumbnailUrl,
          section,
          episodeNumber,
          episodeTitle: `Tập ${episodeNumber}`,
          rumbleId: selectedVideo.id,
          embedUrl: selectedVideo.embedUrl,
          watchUrl: selectedVideo.watchUrl,
          durationSec: selectedVideo.durationSec,
          views: (selectedVideo as LookedUpVideo & { views?: number }).views || 0,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Lưu thất bại");
      setCatalog(data.series || []);
      setSelectedVideo(null);
      setRumbleInput("");
      setStatusMsg("Đã lưu tập phim lên Thích phim!");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi lưu video");
    } finally {
      setSaving(false);
    }
  }

  async function handleLocalPosterUpload(
    file: File | undefined,
    target: "create" | "edit"
  ) {
    if (!file) return;
    clearAlerts();
    try {
      const dataUrl = await compressImageFile(file);
      if (target === "create") {
        setCreateForm((prev) => ({ ...prev, posterUrl: dataUrl }));
      } else {
        setEditingSeries((prev) =>
          prev ? { ...prev, posterUrl: dataUrl, bannerUrl: dataUrl } : prev
        );
      }
      setStatusMsg("Đã tải ảnh bìa từ máy lên! Nhớ bấm Lưu/Cập nhật phim.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi tải ảnh từ máy");
    }
  }

  function handleExportExcel() {
    clearAlerts();
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      exportCatalogToExcel(catalog, categories, origin);
      setStatusMsg(
        `Đã xuất file Excel (${catalog.length} bộ phim, ${catalog.reduce((s, p) => s + p.episodes.length, 0)} tập)!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Xuất file Excel thất bại");
    }
  }

  async function handleSyncAllViews() {
    clearAlerts();
    setSyncingViews(true);
    try {
      const res = await fetch("/api/views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ syncAll: true }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Đồng bộ lượt xem thất bại");
      if (Array.isArray(data.series)) {
        setCatalog(data.series);
      }
      setStatusMsg(
        `Đã đồng bộ và cộng dồn lượt xem từ Rumble (${data.syncedEpisodes || 0} tập)!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi đồng bộ lượt xem");
    } finally {
      setSyncingViews(false);
    }
  }

  async function handleCreateSeries() {
    clearAlerts();
    const res = await fetch("/api/catalog", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({
        mode: "create_series",
        newSeriesTitle: createForm.title,
        category: createForm.category,
        section: createForm.section,
        status: createForm.status,
        posterUrl: createForm.posterUrl,
        description: createForm.description,
        rating: Number(createForm.rating),
        views: Number(createForm.views),
      }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      setErrorMsg(data.error || "Tạo phim thất bại");
      return;
    }
    setCatalog(data.series || []);
    setShowCreateSeries(false);
    setMoviesPage(1);
    setCreateForm({
      title: "",
      category: categories[0]?.name || "Huyền Huyễn",
      section: "latest",
      status: "Đang chiếu",
      posterUrl: "",
      description: "",
      rating: 4.9,
      views: 0,
    });
    setStatusMsg("Đã thêm phim mới!");
  }

  async function handleUpdateSeries() {
    if (!editingSeries) return;
    clearAlerts();
    const res = await fetch("/api/catalog", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({
        action: "update_series",
        seriesId: editingSeries.id,
        title: editingSeries.title,
        category: editingSeries.category,
        section: editingSeries.section,
        status: editingSeries.status || "Đang chiếu",
        posterUrl: editingSeries.posterUrl,
        bannerUrl: editingSeries.bannerUrl,
        description: editingSeries.description,
        rating: Number(editingSeries.rating),
        views: Number(editingSeries.views),
      }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      setErrorMsg(data.error || "Cập nhật phim thất bại");
      return;
    }
    setCatalog(data.series || []);
    setEditingSeries(null);
    setStatusMsg("Đã cập nhật thông tin phim!");
  }

  async function handleDeleteSeries(seriesId: string) {
    clearAlerts();
    try {
      const res = await fetch(`/api/catalog?seriesId=${encodeURIComponent(seriesId)}`, {
        method: "DELETE",
        headers: { "x-admin-password": adminPassword },
      });
      const data = await safeJson(res);
      if (!res.ok) {
        setErrorMsg(data.error || "Xóa thất bại");
        return;
      }
      setCatalog(data.series || []);
      setStatusMsg("Đã xóa phim khỏi danh sách.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi xóa phim");
    }
  }

  async function handleAddManualEpisode(seriesId: string) {
    clearAlerts();
    const res = await fetch("/api/catalog", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({
        mode: "add_episode",
        seriesId,
        episodeNumber: newManualEp.episodeNumber,
        episodeTitle: newManualEp.title || `Tập ${newManualEp.episodeNumber}`,
        embedUrl: newManualEp.embedUrl,
      }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      setErrorMsg(data.error || "Thêm tập thất bại");
      return;
    }
    setCatalog(data.series || []);
    setNewManualEp({
      episodeNumber: newManualEp.episodeNumber + 1,
      title: "",
      embedUrl: "",
    });
    setStatusMsg("Đã thêm tập phim mới!");
  }

  async function handleUpdateEpisode() {
    if (!editingEpisode) return;
    clearAlerts();
    const res = await fetch("/api/catalog", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({
        action: "update_episode",
        seriesId: editingEpisode.seriesId,
        episodeId: editingEpisode.ep.id,
        episodeNumber: Number(editingEpisode.ep.episodeNumber),
        title: editingEpisode.ep.title,
        embedUrl: editingEpisode.ep.embedUrl,
      }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      setErrorMsg(data.error || "Cập nhật tập thất bại");
      return;
    }
    setCatalog(data.series || []);
    setEditingEpisode(null);
    setStatusMsg("Đã cập nhật tập phim!");
  }

  async function handleReorderEpisode(
    seriesId: string,
    fromEpId: string,
    toEpId: string
  ) {
    if (!fromEpId || !toEpId || fromEpId === toEpId) return;
    const targetSeries = catalog.find((s) => s.id === seriesId);
    if (!targetSeries) return;

    const list = [...targetSeries.episodes];
    const fromIdx = list.findIndex((e) => e.id === fromEpId);
    const toIdx = list.findIndex((e) => e.id === toEpId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    const episodeIds = list.map((e) => e.id);

    // Optimistic update
    setCatalog((prev) =>
      prev.map((s) => (s.id === seriesId ? { ...s, episodes: list } : s))
    );

    clearAlerts();
    try {
      const res = await fetch("/api/catalog", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": adminPassword,
        },
        body: JSON.stringify({
          action: "reorder_episodes",
          seriesId,
          episodeIds,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Lưu thứ tự tập thất bại");
      if (Array.isArray(data.series)) setCatalog(data.series);
      setStatusMsg("Đã cập nhật vị trí tập phim!");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi đổi vị trí tập");
    }
  }

  async function handleDeleteEpisode(seriesId: string, episodeId: string) {
    clearAlerts();
    const res = await fetch(
      `/api/catalog?seriesId=${encodeURIComponent(seriesId)}&episodeId=${encodeURIComponent(episodeId)}`,
      {
        method: "DELETE",
        headers: { "x-admin-password": adminPassword },
      }
    );
    const data = await safeJson(res);
    if (!res.ok) {
      setErrorMsg(data.error || "Xóa tập thất bại");
      return;
    }
    setCatalog(data.series || []);
    setStatusMsg("Đã xóa tập phim.");
  }

  async function handleAddCategory() {
    clearAlerts();
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({ name: newCatName }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      setErrorMsg(data.error || "Thêm danh mục thất bại");
      return;
    }
    setCategories(data.categories || []);
    setNewCatName("");
    setStatusMsg("Đã thêm danh mục mới!");
  }

  async function handleUpdateCategory() {
    if (!editingCat) return;
    clearAlerts();
    const res = await fetch("/api/categories", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({ id: editingCat.id, name: editingCat.name }),
    });
    const data = await safeJson(res);
    if (!res.ok) {
      setErrorMsg(data.error || "Cập nhật danh mục thất bại");
      return;
    }
    setCategories(data.categories || []);
    setEditingCat(null);
    await loadAll();
    setStatusMsg("Đã cập nhật danh mục!");
  }

  async function handleDeleteCategory(id: string) {
    clearAlerts();
    const res = await fetch(`/api/categories?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { "x-admin-password": adminPassword },
    });
    const data = await safeJson(res);
    if (!res.ok) {
      setErrorMsg(data.error || "Xóa danh mục thất bại");
      return;
    }
    setCategories(data.categories || []);
    setStatusMsg("Đã xóa danh mục.");
  }

  // Phân trang danh sách phim Tab 2
  const filteredCatalog = useMemo(() => {
    const q = movieSearch.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (s) => s.title.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
    );
  }, [catalog, movieSearch]);

  const totalMoviePages = Math.max(1, Math.ceil(filteredCatalog.length / MOVIES_PER_PAGE));
  const safeMoviePage = Math.min(moviesPage, totalMoviePages);
  const pagedMovies = filteredCatalog.slice(
    (safeMoviePage - 1) * MOVIES_PER_PAGE,
    safeMoviePage * MOVIES_PER_PAGE
  );

  // Phân trang danh sách video quét từ Rumble Tab 1
  const totalScannedPages = Math.max(1, Math.ceil(scannedVideos.length / SCANNED_PER_PAGE));
  const safeScannedPage = Math.min(scannedPage, totalScannedPages);
  const pagedScanned = scannedVideos.slice(
    (safeScannedPage - 1) * SCANNED_PER_PAGE,
    safeScannedPage * SCANNED_PER_PAGE
  );

  // Màn hình đăng nhập bắt buộc
  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0e13] px-4 text-gray-100">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-white/10 bg-[#131820] p-6 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/30">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Đăng nhập Quản Trị</h1>
              <p className="text-xs text-gray-400">Thích phim — Khu vực dành cho Admin</p>
            </div>
          </div>

          {loginError && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-300">
                Mật khẩu quản trị
              </label>
              <input
                type="password"
                value={loginInput}
                onChange={(e) => setLoginInput(e.target.value)}
                placeholder="Nhập mật khẩu Admin..."
                required
                className="h-10 w-full rounded-xl bg-[#0b0e13] px-3.5 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-rose-400"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading || !loginInput}
              className="flex h-10 w-full items-center justify-center rounded-xl bg-rose-500 text-sm font-bold text-white transition hover:bg-rose-400 disabled:opacity-50"
            >
              {loginLoading ? "Đang xác thực..." : "Đăng nhập"}
            </button>
          </form>

          <div className="border-t border-white/10 pt-3 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quay lại trang xem phim</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b0e13] px-4 py-6 text-gray-100">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#161b22] hover:bg-white/10"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-lg font-bold text-white">
                Quản Lý Admin — Thích <span className="text-rose-400">phim</span>
              </h1>
              <p className="text-xs text-gray-400">
                Quản lý danh mục, phim, từng tập và nhập video từ Rumble Studio
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#161b22] px-3 text-xs font-semibold text-gray-300 ring-1 ring-white/10 transition hover:bg-red-500/20 hover:text-red-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("rumble")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              activeTab === "rumble"
                ? "bg-rose-500 text-white"
                : "bg-[#131820] text-gray-300 ring-1 ring-white/10 hover:bg-white/10"
            }`}
          >
            <Video className="h-4 w-4" />
            <span>1. Lấy video Rumble Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("movies")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              activeTab === "movies"
                ? "bg-rose-500 text-white"
                : "bg-[#131820] text-gray-300 ring-1 ring-white/10 hover:bg-white/10"
            }`}
          >
            <Film className="h-4 w-4" />
            <span>2. Quản lý Phim & Tập ({catalog.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("categories")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              activeTab === "categories"
                ? "bg-rose-500 text-white"
                : "bg-[#131820] text-gray-300 ring-1 ring-white/10 hover:bg-white/10"
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>3. Quản lý Danh mục ({categories.length})</span>
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* TAB 1: RUMBLE STUDIO */}
        {activeTab === "rumble" && (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-white/10 bg-[#131820] p-4">
                <h2 className="text-sm font-bold text-white">Quét video từ Kênh Rumble</h2>
                <p className="text-xs text-gray-400">
                  Nhập link kênh (<code>https://rumble.com/c/TenKenh</code>, <code>/user/TenKenh</code> hoặc tên kênh) và số trang muốn quét.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={channelUrl}
                    onChange={(e) => setChannelUrl(e.target.value)}
                    placeholder="https://rumble.com/c/..."
                    className="h-10 flex-1 rounded-xl bg-[#0b0e13] px-3 text-sm text-white outline-none ring-1 ring-white/10 focus:ring-rose-400"
                  />
                  <input
                    type="number"
                    min={1}
                    value={channelPage}
                    onChange={(e) => setChannelPage(Math.max(1, Number(e.target.value)))}
                    title="Trang kênh Rumble"
                    className="h-10 w-20 rounded-xl bg-[#0b0e13] px-3 text-center text-sm text-white outline-none ring-1 ring-white/10 focus:ring-rose-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleScanChannel}
                  disabled={scanning || !channelUrl.trim()}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-black transition hover:bg-amber-400 disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${scanning ? "animate-spin" : ""}`} />
                  <span>{scanning ? "Đang quét kênh..." : "Quét video từ Rumble"}</span>
                </button>
              </div>

              <div className="space-y-3 rounded-2xl border border-white/10 bg-[#131820] p-4">
                <h2 className="text-sm font-bold text-white">
                  Dán Link hoặc Mã Iframe từ Rumble Studio
                </h2>
                <p className="text-xs text-gray-400">
                  Khuyên dùng: copy nguyên thẻ <code>&lt;iframe ...&gt;</code> trong nút <b>Embed</b> của Rumble Studio để luôn phát chuẩn.
                </p>
                <textarea
                  rows={2}
                  value={rumbleInput}
                  onChange={(e) => setRumbleInput(e.target.value)}
                  placeholder='<iframe class="rumble" src="https://rumble.com/embed/..." ...></iframe> hoặc link https://rumble.com/v...'
                  className="w-full rounded-xl bg-[#0b0e13] p-2.5 text-xs text-white outline-none ring-1 ring-white/10 focus:ring-rose-400"
                />
                <button
                  type="button"
                  onClick={handleLookupRumble}
                  disabled={lookingUp || !rumbleInput.trim()}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#1b222c] text-sm font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/10 disabled:opacity-50"
                >
                  <LinkIcon className="h-4 w-4" />
                  <span>{lookingUp ? "Đang phân tích..." : "Lấy thông tin video Rumble"}</span>
                </button>
              </div>
            </div>

            {selectedVideo && (
              <div className="space-y-4 rounded-2xl border border-rose-500/40 bg-[#131820] p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {selectedVideo.thumbnailUrl ? (
                      <img
                        src={selectedVideo.thumbnailUrl}
                        alt={selectedVideo.title}
                        className="h-16 w-28 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                      />
                    ) : (
                      <div className="flex h-16 w-28 shrink-0 items-center justify-center rounded-lg bg-[#0b0e13] ring-1 ring-white/10">
                        <Film className="h-6 w-6 text-rose-400" />
                      </div>
                    )}
                    <div>
                      <h3 className="text-sm font-bold text-amber-400">
                        {selectedVideo.title}
                      </h3>
                      <p className="mt-0.5 break-all text-[11px] text-gray-400">
                        Embed URL: <span className="text-emerald-400">{selectedVideo.embedUrl}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedVideo(null)}
                    className="shrink-0 text-xs text-gray-400 hover:text-white"
                  >
                    Đóng
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs text-gray-400">Chọn Phim</label>
                    <select
                      value={targetSeriesId}
                      onChange={(e) => setTargetSeriesId(e.target.value)}
                      className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                    >
                      <option value="">+ Tạo Phim mới</option>
                      {catalog.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!targetSeriesId && (
                    <>
                      <div>
                        <label className="mb-1 block text-xs text-gray-400">Tên Phim mới</label>
                        <input
                          type="text"
                          value={newSeriesTitle}
                          onChange={(e) => setNewSeriesTitle(e.target.value)}
                          placeholder="Nhập tên phim..."
                          className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-gray-400">Danh mục</label>
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="mb-1 block text-xs text-gray-400">Số Tập</label>
                    <input
                      type="number"
                      min={1}
                      value={episodeNumber}
                      onChange={(e) => setEpisodeNumber(Number(e.target.value))}
                      className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-gray-400">Mục hiển thị</label>
                    <select
                      value={section}
                      onChange={(e) => setSection(e.target.value as SectionType)}
                      className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                    >
                      <option value="latest">Mới Cập Nhật</option>
                      <option value="featured">Nổi bật hôm nay</option>
                      <option value="recommended">Đề Xuất</option>
                      <option value="huyen-huyen">Huyền Huyễn</option>
                      <option value="co-trang">Cổ Trang</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveVideo}
                  disabled={saving}
                  className="flex h-10 items-center gap-2 rounded-xl bg-rose-500 px-5 text-sm font-bold text-white hover:bg-rose-400 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>{saving ? "Đang lưu..." : "Lưu lên Thích phim"}</span>
                </button>
              </div>
            )}

            {scannedVideos.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">
                    Video quét được từ Rumble ({scannedVideos.length})
                  </h2>
                  <span className="text-xs text-gray-400">
                    Trang {safeScannedPage}/{totalScannedPages}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {pagedScanned.map((v) => (
                    <div
                      key={v.id}
                      className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#131820] p-3"
                    >
                      <div>
                        <div className="relative aspect-video overflow-hidden rounded-xl bg-black">
                          {v.thumbnailUrl && (
                            <img
                              src={v.thumbnailUrl}
                              alt={v.title}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <p className="mt-2 line-clamp-2 text-sm font-semibold text-white">
                          {v.title}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-400">Rumble ID: {v.id}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => applySelectedVideo(v)}
                        className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 text-xs font-bold text-rose-400 hover:bg-rose-500/25"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Thêm vào Web</span>
                      </button>
                    </div>
                  ))}
                </div>

                {totalScannedPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      disabled={safeScannedPage <= 1}
                      onClick={() => setScannedPage((p) => Math.max(1, p - 1))}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#131820] px-3 text-xs text-gray-200 ring-1 ring-white/10 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Trước
                    </button>
                    {Array.from({ length: totalScannedPages }, (_, i) => i + 1).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setScannedPage(p)}
                        className={`h-8 w-8 rounded-lg text-xs font-bold ${
                          p === safeScannedPage
                            ? "bg-rose-500 text-white"
                            : "bg-[#131820] text-gray-300 ring-1 ring-white/10 hover:bg-white/10"
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={safeScannedPage >= totalScannedPages}
                      onClick={() => setScannedPage((p) => Math.min(totalScannedPages, p + 1))}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#131820] px-3 text-xs text-gray-200 ring-1 ring-white/10 disabled:opacity-40"
                    >
                      Sau
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: QUẢN LÝ PHIM & TỪNG TẬP + PHÂN TRANG */}
        {activeTab === "movies" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={movieSearch}
                  onChange={(e) => {
                    setMovieSearch(e.target.value);
                    setMoviesPage(1);
                  }}
                  placeholder="Tìm phim theo tên, danh mục..."
                  className="h-9 w-full rounded-xl bg-[#131820] pl-9 pr-3 text-xs text-white outline-none ring-1 ring-white/10 focus:ring-rose-400"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Xuất Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={handleSyncAllViews}
                  disabled={syncingViews}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-4 py-2 text-xs font-bold text-amber-300 ring-1 ring-amber-500/40 hover:bg-amber-500/30 disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${syncingViews ? "animate-spin" : ""}`} />
                  <span>{syncingViews ? "Đang đồng bộ..." : "Đồng bộ view Rumble"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateSeries((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-400"
                >
                  <Plus className="h-4 w-4" />
                  <span>Thêm phim mới</span>
                </button>
              </div>
            </div>

            {showCreateSeries && (
              <div className="space-y-3 rounded-2xl border border-rose-500/40 bg-[#131820] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-rose-400">Tạo Phim Mới</h3>
                  <button
                    type="button"
                    onClick={() => setShowCreateSeries(false)}
                    className="text-gray-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <input
                    type="text"
                    value={createForm.title}
                    onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                    placeholder="Tên phim..."
                    className="h-10 rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                  />
                  <select
                    value={createForm.category}
                    onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                    className="h-10 rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={createForm.section}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, section: e.target.value as SectionType })
                    }
                    className="h-10 rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                  >
                    <option value="latest">Mới Cập Nhật</option>
                    <option value="featured">Nổi bật hôm nay</option>
                    <option value="recommended">Đề Xuất</option>
                    <option value="huyen-huyen">Huyền Huyễn</option>
                    <option value="co-trang">Cổ Trang</option>
                  </select>
                  <select
                    value={createForm.status}
                    onChange={(e) => setCreateForm({ ...createForm, status: e.target.value })}
                    className="h-10 rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                  >
                    <option value="Đang chiếu">Đang chiếu</option>
                    <option value="Hoàn thành">Hoàn thành</option>
                    <option value="Sắp chiếu">Sắp chiếu</option>
                    <option value="Tạm dừng">Tạm dừng</option>
                  </select>
                  <div className="flex items-center gap-2">
                    {createForm.posterUrl && (
                      <img
                        src={createForm.posterUrl}
                        alt="Preview"
                        className="h-10 w-8 shrink-0 rounded object-cover ring-1 ring-white/15"
                      />
                    )}
                    <input
                      type="text"
                      value={createForm.posterUrl}
                      onChange={(e) => setCreateForm({ ...createForm, posterUrl: e.target.value })}
                      placeholder="Link ảnh bìa hoặc chọn từ máy..."
                      className="h-10 min-w-0 flex-1 rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                    />
                    <label className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-gray-200 ring-1 ring-white/15 hover:bg-white/20">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Chọn ảnh</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          handleLocalPosterUpload(f, "create");
                        }}
                      />
                    </label>
                  </div>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={createForm.rating}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, rating: Number(e.target.value) })
                    }
                    placeholder="Điểm (vd: 4.9)"
                    className="h-10 rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                  />
                  <input
                    type="number"
                    min="0"
                    value={createForm.views}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, views: Number(e.target.value) })
                    }
                    placeholder="Lượt xem ban đầu"
                    className="h-10 rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                  />
                </div>
                <textarea
                  rows={2}
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  placeholder="Mô tả nội dung phim..."
                  className="w-full rounded-xl bg-[#0b0e13] p-3 text-sm text-white ring-1 ring-white/10"
                />
                <button
                  type="button"
                  onClick={handleCreateSeries}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2 text-xs font-bold text-white hover:bg-rose-400"
                >
                  <Save className="h-4 w-4" />
                  <span>Lưu phim mới</span>
                </button>
              </div>
            )}

            {editingSeries && (
              <div className="space-y-3 rounded-2xl border border-amber-500/40 bg-[#131820] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-amber-400">
                    Chỉnh sửa phim: {editingSeries.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingSeries(null)}
                    className="text-gray-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-gray-400">Tên phim</label>
                    <input
                      type="text"
                      value={editingSeries.title}
                      onChange={(e) =>
                        setEditingSeries({ ...editingSeries, title: e.target.value })
                      }
                      className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-gray-400">Danh mục</label>
                    <select
                      value={editingSeries.category}
                      onChange={(e) =>
                        setEditingSeries({ ...editingSeries, category: e.target.value })
                      }
                      className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-gray-400">Mục hiển thị</label>
                    <select
                      value={editingSeries.section}
                      onChange={(e) =>
                        setEditingSeries({
                          ...editingSeries,
                          section: e.target.value as SectionType,
                        })
                      }
                      className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                    >
                      <option value="latest">Mới Cập Nhật</option>
                      <option value="featured">Nổi bật hôm nay</option>
                      <option value="recommended">Đề Xuất</option>
                      <option value="huyen-huyen">Huyền Huyễn</option>
                      <option value="co-trang">Cổ Trang</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-gray-400">Tình trạng phim</label>
                    <select
                      value={editingSeries.status || "Đang chiếu"}
                      onChange={(e) =>
                        setEditingSeries({
                          ...editingSeries,
                          status: e.target.value,
                        })
                      }
                      className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                    >
                      <option value="Đang chiếu">Đang chiếu</option>
                      <option value="Hoàn thành">Hoàn thành</option>
                      <option value="Sắp chiếu">Sắp chiếu</option>
                      <option value="Tạm dừng">Tạm dừng</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-gray-400">
                      Ảnh bìa (Dán link ảnh hoặc chọn từ máy)
                    </label>
                    <div className="flex items-center gap-2">
                      {editingSeries.posterUrl && (
                        <img
                          src={editingSeries.posterUrl}
                          alt={editingSeries.title}
                          className="h-10 w-8 shrink-0 rounded object-cover ring-1 ring-white/15"
                        />
                      )}
                      <input
                        type="text"
                        value={editingSeries.posterUrl}
                        onChange={(e) =>
                          setEditingSeries({ ...editingSeries, posterUrl: e.target.value })
                        }
                        className="h-10 min-w-0 flex-1 rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                      />
                      <label className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-500/20 px-3 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/40 hover:bg-amber-500/30">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Chọn ảnh</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            handleLocalPosterUpload(f, "edit");
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-gray-400">Điểm đánh giá</label>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      max="5"
                      value={editingSeries.rating || 4.8}
                      onChange={(e) =>
                        setEditingSeries({
                          ...editingSeries,
                          rating: Number(e.target.value),
                        })
                      }
                      className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-gray-400">Lượt xem</label>
                    <input
                      type="number"
                      min="0"
                      value={editingSeries.views || 0}
                      onChange={(e) =>
                        setEditingSeries({
                          ...editingSeries,
                          views: Number(e.target.value),
                        })
                      }
                      className="h-10 w-full rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-gray-400">Mô tả phim</label>
                  <textarea
                    rows={2}
                    value={editingSeries.description || ""}
                    onChange={(e) =>
                      setEditingSeries({ ...editingSeries, description: e.target.value })
                    }
                    className="w-full rounded-xl bg-[#0b0e13] p-3 text-sm text-white ring-1 ring-white/10"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleUpdateSeries}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-black hover:bg-amber-400"
                >
                  <Save className="h-4 w-4" />
                  <span>Cập nhật phim</span>
                </button>
              </div>
            )}

            {/* Danh sách phim phân trang */}
            <div className="space-y-3">
              {pagedMovies.map((s) => {
                const isExpanded = managingEpisodesSeriesId === s.id;
                return (
                  <div
                    key={s.id}
                    className="rounded-2xl border border-white/10 bg-[#131820] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={s.posterUrl}
                          alt={s.title}
                          className="h-14 w-10 rounded-lg object-cover"
                        />
                        <div>
                          <Link
                            href={`/watch/${s.slug}`}
                            className="text-sm font-bold text-white hover:text-rose-400"
                          >
                            {s.title}
                          </Link>
                          <p className="text-xs text-gray-400">
                            {s.category} • {s.section} •{" "}
                            <span className="text-cyan-300">{s.status || "Đang chiếu"}</span> •{" "}
                            {s.views.toLocaleString("vi-VN")} lượt xem •{" "}
                            <span className="text-amber-400">{s.episodes.length} tập</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setManagingEpisodesSeriesId(isExpanded ? null : s.id)
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-gray-200 hover:bg-white/10"
                        >
                          <Video className="h-3.5 w-3.5 text-emerald-400" />
                          <span>{isExpanded ? "Đóng tập" : `Quản lý tập (${s.episodes.length})`}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSeries(s)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-400 hover:bg-amber-500/25"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Sửa phim</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSeries(s.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
                        <div className="flex flex-wrap items-end gap-2 rounded-xl bg-[#0b0e13] p-3">
                          <div className="w-24">
                            <label className="mb-1 block text-[11px] text-gray-400">Số tập</label>
                            <input
                              type="number"
                              min={1}
                              value={newManualEp.episodeNumber}
                              onChange={(e) =>
                                setNewManualEp({
                                  ...newManualEp,
                                  episodeNumber: Number(e.target.value),
                                })
                              }
                              className="h-9 w-full rounded-lg bg-[#131820] px-2.5 text-xs text-white ring-1 ring-white/10"
                            />
                          </div>
                          <div className="w-36">
                            <label className="mb-1 block text-[11px] text-gray-400">Tiêu đề tập</label>
                            <input
                              type="text"
                              value={newManualEp.title}
                              onChange={(e) =>
                                setNewManualEp({ ...newManualEp, title: e.target.value })
                              }
                              placeholder={`Tập ${newManualEp.episodeNumber}`}
                              className="h-9 w-full rounded-lg bg-[#131820] px-2.5 text-xs text-white ring-1 ring-white/10"
                            />
                          </div>
                          <div className="min-w-[220px] flex-1">
                            <label className="mb-1 block text-[11px] text-gray-400">
                              Link video Rumble, Embed URL hoặc mã {"<iframe>"}
                            </label>
                            <input
                              type="text"
                              value={newManualEp.embedUrl}
                              onChange={(e) =>
                                setNewManualEp({ ...newManualEp, embedUrl: e.target.value })
                              }
                              placeholder="https://rumble.com/embed/..."
                              className="h-9 w-full rounded-lg bg-[#131820] px-2.5 text-xs text-white ring-1 ring-white/10"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddManualEpisode(s.id)}
                            className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-500 px-3.5 text-xs font-bold text-black hover:bg-emerald-400"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Thêm tập</span>
                          </button>
                        </div>

                        {editingEpisode?.seriesId === s.id && (
                          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-amber-500/40 bg-[#0b0e13] p-3">
                            <div className="w-24">
                              <label className="mb-1 block text-[11px] text-amber-400">Số tập</label>
                              <input
                                type="number"
                                min={1}
                                value={editingEpisode.ep.episodeNumber}
                                onChange={(e) =>
                                  setEditingEpisode({
                                    ...editingEpisode,
                                    ep: {
                                      ...editingEpisode.ep,
                                      episodeNumber: Number(e.target.value),
                                    },
                                  })
                                }
                                className="h-9 w-full rounded-lg bg-[#131820] px-2.5 text-xs text-white ring-1 ring-white/10"
                              />
                            </div>
                            <div className="w-40">
                              <label className="mb-1 block text-[11px] text-amber-400">Tiêu đề</label>
                              <input
                                type="text"
                                value={editingEpisode.ep.title}
                                onChange={(e) =>
                                  setEditingEpisode({
                                    ...editingEpisode,
                                    ep: { ...editingEpisode.ep, title: e.target.value },
                                  })
                                }
                                className="h-9 w-full rounded-lg bg-[#131820] px-2.5 text-xs text-white ring-1 ring-white/10"
                              />
                            </div>
                            <div className="min-w-[220px] flex-1">
                              <label className="mb-1 block text-[11px] text-amber-400">
                                Embed URL
                              </label>
                              <input
                                type="text"
                                value={editingEpisode.ep.embedUrl}
                                onChange={(e) =>
                                  setEditingEpisode({
                                    ...editingEpisode,
                                    ep: { ...editingEpisode.ep, embedUrl: e.target.value },
                                  })
                                }
                                className="h-9 w-full rounded-lg bg-[#131820] px-2.5 text-xs text-white ring-1 ring-white/10"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={handleUpdateEpisode}
                              className="inline-flex h-9 items-center gap-1 rounded-lg bg-amber-500 px-3.5 text-xs font-bold text-black hover:bg-amber-400"
                            >
                              <Save className="h-3.5 w-3.5" />
                              <span>Lưu tập</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingEpisode(null)}
                              className="h-9 rounded-lg bg-white/10 px-3 text-xs text-gray-300"
                            >
                              Hủy
                            </button>
                          </div>
                        )}

                        {s.episodes.length === 0 ? (
                          <p className="text-xs text-gray-500">Chưa có tập phim nào.</p>
                        ) : (
                          (() => {
                            const qEp = episodeSearch.trim().toLowerCase();
                            const visibleEps = qEp
                              ? s.episodes.filter(
                                  (ep) =>
                                    String(ep.episodeNumber).includes(qEp) ||
                                    ep.title.toLowerCase().includes(qEp)
                                )
                              : s.episodes;
                            return (
                              <div className="space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="relative w-full sm:w-56">
                                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                                    <input
                                      type="text"
                                      value={episodeSearch}
                                      onChange={(e) => setEpisodeSearch(e.target.value)}
                                      placeholder="Tìm nhanh số tập..."
                                      className="h-8 w-full rounded-lg bg-[#0b0e13] pl-8 pr-3 text-xs text-white placeholder-gray-500 ring-1 ring-white/10 focus:ring-amber-400/50"
                                    />
                                  </div>
                                  <span className="text-[11px] text-gray-400">
                                    Hiển thị {visibleEps.length}/{s.episodes.length} tập
                                  </span>
                                </div>

                                <div className="grid max-h-[340px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                                  {visibleEps.map((ep) => (
                                    <div
                                      key={ep.id}
                                      draggable
                                      onDragStart={() => setDraggingEpId(ep.id)}
                                      onDragOver={(e) => {
                                        e.preventDefault();
                                        if (dragOverEpId !== ep.id) setDragOverEpId(ep.id);
                                      }}
                                      onDragLeave={() => {
                                        if (dragOverEpId === ep.id) setDragOverEpId(null);
                                      }}
                                      onDrop={(e) => {
                                        e.preventDefault();
                                        const fromId = draggingEpId;
                                        setDraggingEpId(null);
                                        setDragOverEpId(null);
                                        if (fromId && fromId !== ep.id) {
                                          handleReorderEpisode(s.id, fromId, ep.id);
                                        }
                                      }}
                                      onDragEnd={() => {
                                        setDraggingEpId(null);
                                        setDragOverEpId(null);
                                      }}
                                      className={`flex cursor-grab flex-col justify-between gap-1.5 rounded-xl border bg-[#0b0e13] px-3 py-2 text-xs transition active:cursor-grabbing ${
                                        draggingEpId === ep.id
                                          ? "border-amber-400 opacity-50"
                                          : dragOverEpId === ep.id
                                          ? "border-emerald-400 ring-1 ring-emerald-400/50"
                                          : "border-white/5 hover:border-white/15"
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="flex min-w-0 items-center gap-1 truncate font-bold text-amber-400">
                                          <GripVertical className="h-3.5 w-3.5 shrink-0 text-gray-500" />
                                          <span className="truncate">
                                            Tập {ep.episodeNumber}
                                            {ep.title && ep.title !== `Tập ${ep.episodeNumber}`
                                              ? ` • ${ep.title}`
                                              : ""}
                                          </span>
                                        </span>
                                        <div className="flex shrink-0 items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setEditingEpisode({ seriesId: s.id, ep: { ...ep } })
                                            }
                                            className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-400 hover:bg-amber-500/25"
                                          >
                                            Sửa
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteEpisode(s.id, ep.id)}
                                            className="rounded bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-400 hover:bg-red-500/25"
                                          >
                                            Xóa
                                          </button>
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between gap-2 text-[10px] text-gray-500">
                                        <span className="truncate">{ep.embedUrl}</span>
                                        <span className="shrink-0 text-gray-400">
                                          {(ep.views || 0).toLocaleString("vi-VN")} view
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })()
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Điều khiển phân trang phim */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-gray-400">
                <span>
                  Hiển thị {pagedMovies.length}/{filteredCatalog.length} phim • Trang{" "}
                  {safeMoviePage}/{totalMoviePages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeMoviePage <= 1}
                    onClick={() => setMoviesPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#131820] px-3 text-xs text-gray-200 ring-1 ring-white/10 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Trước
                  </button>
                  {Array.from({ length: totalMoviePages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setMoviesPage(p)}
                      className={`h-8 w-8 rounded-lg text-xs font-bold ${
                        p === safeMoviePage
                          ? "bg-rose-500 text-white"
                          : "bg-[#131820] text-gray-300 ring-1 ring-white/10 hover:bg-white/10"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={safeMoviePage >= totalMoviePages}
                    onClick={() => setMoviesPage((p) => Math.min(totalMoviePages, p + 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#131820] px-3 text-xs text-gray-200 ring-1 ring-white/10 disabled:opacity-40"
                  >
                    Sau
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: QUẢN LÝ DANH MỤC */}
        {activeTab === "categories" && (
          <div className="space-y-4 rounded-2xl border border-white/10 bg-[#131820] p-5">
            <h2 className="text-sm font-bold text-white">Quản lý Danh mục phim</h2>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Tên danh mục mới (vd: Tiên Hiệp, Kiếm Hiệp)..."
                className="h-10 flex-1 rounded-xl bg-[#0b0e13] px-3 text-sm text-white ring-1 ring-white/10"
              />
              <button
                type="button"
                onClick={handleAddCategory}
                disabled={!newCatName.trim()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-500 px-4 text-xs font-bold text-white hover:bg-rose-400 disabled:opacity-50"
              >
                <FolderPlus className="h-4 w-4" />
                <span>Thêm danh mục</span>
              </button>
            </div>

            <div className="space-y-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0b0e13] px-3.5 py-2.5"
                >
                  {editingCat?.id === cat.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        type="text"
                        value={editingCat.name}
                        onChange={(e) =>
                          setEditingCat({ ...editingCat, name: e.target.value })
                        }
                        className="h-9 flex-1 rounded-lg bg-[#131820] px-3 text-sm text-white ring-1 ring-amber-400/50"
                      />
                      <button
                        type="button"
                        onClick={handleUpdateCategory}
                        className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-black"
                      >
                        Lưu
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCat(null)}
                        className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-gray-300"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <span className="text-sm font-semibold text-white">{cat.name}</span>
                        <span className="ml-2 text-xs text-gray-500">/{cat.slug}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingCat(cat)}
                          className="rounded-lg bg-white/5 px-3 py-1 text-xs font-semibold text-amber-400 hover:bg-white/10"
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat.id)}
                          className="rounded-lg bg-white/5 px-3 py-1 text-xs font-semibold text-red-400 hover:bg-red-500/20"
                        >
                          Xóa
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
