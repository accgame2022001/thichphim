import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { password } = (await req.json()) as { password?: string };
    const expected = process.env.ADMIN_PASSWORD || "admin123";
    if (!password || password !== expected) {
      return NextResponse.json(
        { error: "Mật khẩu quản trị không đúng." },
        { status: 401 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Lỗi xác thực" }, { status: 400 });
  }
}
