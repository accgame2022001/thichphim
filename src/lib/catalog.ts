import fs from "fs/promises";
import path from "path";
import { CategoryItem, CommentRecord, Series } from "@/types/video";

const CATALOG_PATH = path.join(process.cwd(), "data", "catalog.json");
const CATEGORIES_PATH = path.join(process.cwd(), "data", "categories.json");
const COMMENTS_PATH = path.join(process.cwd(), "data", "comments.json");

const KV_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, "");
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: "cat-huyen-huyen", name: "Huyền Huyễn", slug: "huyen-huyen" },
  { id: "cat-co-trang", name: "Cổ Trang", slug: "co-trang" },
  { id: "cat-hien-dai", name: "Hiện Đại", slug: "hien-dai" },
  { id: "cat-tien-hiep", name: "Tiên Hiệp", slug: "tien-hiep" },
  { id: "cat-kiem-hiep", name: "Kiếm Hiệp", slug: "kiem-hiep" },
];

export function formatViews(views: number): string {
  const safe = Math.max(0, Math.floor(Number(views) || 0));
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, "")}M lượt xem`;
  }
  if (safe >= 1_000) {
    return `${(safe / 1_000).toFixed(1).replace(/\.0$/, "")}k lượt xem`;
  }
  return `${String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} lượt xem`;
}

async function kvGet<T>(key: string): Promise<T | null> {
  if (!KV_URL || !KV_TOKEN) return null;
  try {
    const res = await fetch(`${KV_URL}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${KV_TOKEN}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    if (!data.result) return null;
    const parsed = JSON.parse(data.result);
    return (typeof parsed === "string" ? JSON.parse(parsed) : parsed) as T;
  } catch {
    return null;
  }
}

async function kvSet(key: string, value: unknown): Promise<boolean> {
  if (!KV_URL || !KV_TOKEN) return false;
  try {
    const res = await fetch(`${KV_URL}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KV_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["SET", key, JSON.stringify(value)]),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function readCatalog(): Promise<Series[]> {
  const kvData = await kvGet<Partial<Series>[]>("thichphim:catalog");
  if (Array.isArray(kvData)) {
    return kvData.map((s) => {
      const views = typeof s.views === "number" && Number.isFinite(s.views) ? s.views : 0;
      return {
        ...(s as Series),
        views,
        viewsLabel: formatViews(views),
        episodes: Array.isArray(s.episodes) ? s.episodes : [],
      };
    });
  }

  try {
    const raw = await fs.readFile(CATALOG_PATH, "utf-8");
    const list = JSON.parse(raw) as Partial<Series>[];
    return list.map((s) => {
      const views = typeof s.views === "number" && Number.isFinite(s.views) ? s.views : 0;
      return {
        ...(s as Series),
        views,
        viewsLabel: formatViews(views),
        episodes: Array.isArray(s.episodes) ? s.episodes : [],
      };
    });
  } catch {
    return [];
  }
}

export async function writeCatalog(seriesList: Series[]): Promise<void> {
  const normalized = seriesList.map((s) => ({
    ...s,
    views: Math.max(0, Math.floor(Number(s.views) || 0)),
    viewsLabel: formatViews(s.views || 0),
  }));

  if (KV_URL && KV_TOKEN) {
    const saved = await kvSet("thichphim:catalog", normalized);
    if (saved) return;
    throw new Error("Không ghi được dữ liệu lên Upstash Redis / Vercel KV. Hãy kiểm tra lại KV_REST_API_URL và KV_REST_API_TOKEN.");
  }

  try {
    await fs.mkdir(path.dirname(CATALOG_PATH), { recursive: true });
    await fs.writeFile(CATALOG_PATH, JSON.stringify(normalized, null, 2), "utf-8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      throw new Error(
        "Vercel không cho ghi trực tiếp vào file JSON. Hãy vào Vercel → Storage → kết nối Upstash Redis (KV_REST_API_URL & KV_REST_API_TOKEN) rồi Redeploy!"
      );
    }
    throw err;
  }
}

export async function readCategories(): Promise<CategoryItem[]> {
  const kvData = await kvGet<CategoryItem[]>("thichphim:categories");
  if (Array.isArray(kvData) && kvData.length) return kvData;

  try {
    const raw = await fs.readFile(CATEGORIES_PATH, "utf-8");
    const parsed = JSON.parse(raw) as CategoryItem[];
    return Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_CATEGORIES;
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

export async function writeCategories(categories: CategoryItem[]): Promise<void> {
  if (KV_URL && KV_TOKEN) {
    const saved = await kvSet("thichphim:categories", categories);
    if (saved) return;
    throw new Error("Không ghi được danh mục lên Upstash Redis / Vercel KV.");
  }

  try {
    await fs.mkdir(path.dirname(CATEGORIES_PATH), { recursive: true });
    await fs.writeFile(CATEGORIES_PATH, JSON.stringify(categories, null, 2), "utf-8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      throw new Error(
        "Vercel không cho ghi trực tiếp vào file JSON. Hãy kết nối Upstash Redis trong Vercel Storage rồi Redeploy!"
      );
    }
    throw err;
  }
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}


export async function readComments(): Promise<CommentRecord[]> {
  const kvData = await kvGet<CommentRecord[]>("thichphim:comments");
  if (Array.isArray(kvData)) return kvData;
  try {
    const raw = await fs.readFile(COMMENTS_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CommentRecord[]) : [];
  } catch {
    return [];
  }
}

export async function writeComments(comments: CommentRecord[]): Promise<void> {
  if (KV_URL && KV_TOKEN) {
    const ok = await kvSet("thichphim:comments", comments);
    if (!ok) {
      throw new Error("Không thể ghi bình luận vào Upstash Redis.");
    }
    return;
  }
  try {
    await fs.mkdir(path.dirname(COMMENTS_PATH), { recursive: true });
    await fs.writeFile(COMMENTS_PATH, JSON.stringify(comments, null, 2), "utf-8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      throw new Error("Cần kết nối Upstash Redis trên Vercel để lưu bình luận.");
    }
    throw err;
  }
}
