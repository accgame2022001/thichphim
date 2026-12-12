import { NextRequest, NextResponse } from "next/server";
import {
  readCatalog,
  readCategories,
  slugify,
  writeCatalog,
  writeCategories,
} from "@/lib/catalog";

function checkAdminAuth(req: NextRequest): boolean {
  const expected = process.env.ADMIN_PASSWORD || "admin123";
  return req.headers.get("x-admin-password") === expected;
}

export async function GET() {
  const categories = await readCategories();
  return NextResponse.json({ categories });
}

export async function POST(req: NextRequest) {
  if (!checkAdminAuth(req)) {
    return NextResponse.json({ error: "Sai mật khẩu quản trị" }, { status: 401 });
  }
  const { name } = (await req.json()) as { name?: string };
  const cleanName = (name || "").trim();
  if (!cleanName) {
    return NextResponse.json({ error: "Tên danh mục không được để trống" }, { status: 400 });
  }

  const categories = await readCategories();
  if (categories.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
    return NextResponse.json({ error: "Danh mục này đã tồn tại" }, { status: 400 });
  }

  const newCat = {
    id: `cat-${Date.now()}`,
    name: cleanName,
    slug: slugify(cleanName) || `cat-${Date.now()}`,
  };
  categories.push(newCat);
  await writeCategories(categories);
  return NextResponse.json({ ok: true, categories });
}

export async function PUT(req: NextRequest) {
  if (!checkAdminAuth(req)) {
    return NextResponse.json({ error: "Sai mật khẩu quản trị" }, { status: 401 });
  }
  const { id, name } = (await req.json()) as { id?: string; name?: string };
  const cleanName = (name || "").trim();
  if (!id || !cleanName) {
    return NextResponse.json({ error: "Thiếu thông tin danh mục" }, { status: 400 });
  }

  const categories = await readCategories();
  const idx = categories.findIndex((c) => c.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Không tìm thấy danh mục" }, { status: 404 });
  }

  const oldName = categories[idx].name;
  categories[idx] = {
    ...categories[idx],
    name: cleanName,
    slug: slugify(cleanName) || categories[idx].slug,
  };
  await writeCategories(categories);

  // Đồng bộ tên danh mục mới sang các phim đang dùng danh mục cũ
  if (oldName !== cleanName) {
    const catalog = await readCatalog();
    let changed = false;
    for (const s of catalog) {
      if (s.category === oldName) {
        s.category = cleanName;
        changed = true;
      }
    }
    if (changed) await writeCatalog(catalog);
  }

  return NextResponse.json({ ok: true, categories });
}

export async function DELETE(req: NextRequest) {
  if (!checkAdminAuth(req)) {
    return NextResponse.json({ error: "Sai mật khẩu quản trị" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Thiếu id danh mục" }, { status: 400 });
  }

  const categories = await readCategories();
  const next = categories.filter((c) => c.id !== id);
  await writeCategories(next);
  return NextResponse.json({ ok: true, categories: next });
}
