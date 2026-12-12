import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Thích phim - Kho Hoạt Hình 3D Trung Quốc Hay",
  description: "Xem hoạt hình 3D Tiên Hiệp, Huyền Huyễn, Cổ Trang trực tuyến tại Thích phim.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <body
        className="min-h-screen bg-[#0b0e13] text-gray-100 antialiased"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
