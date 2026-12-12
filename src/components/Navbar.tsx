"use client";

import { Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, MouseEvent, useState } from "react";

interface NavbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  navigateOnSearch?: boolean;
}

const NAV_LINKS = [
  { label: "Trang chủ", href: "/" },
  { label: "Mới Cập Nhật", href: "/#moi-cap-nhat" },
  { label: "Đề Xuất", href: "/#de-xuat" },
  { label: "Huyền Huyễn", href: "/#huyen-huyen" },
  { label: "Cổ Trang", href: "/#co-trang" },
  { label: "Luận Đạo", href: "/#luan-dao" },
];

export function ThichPhimLogo({
  onReset,
}: {
  onReset?: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <Link
      href="/"
      onClick={onReset}
      className="flex items-center gap-2.5 shrink-0 group"
    >
      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 via-red-500 to-amber-500 shadow-lg shadow-rose-500/25 transition group-hover:scale-105">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 text-white"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
        <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0b0e13] text-[9px] font-black text-amber-400 ring-1 ring-amber-400/60">
          ▶
        </span>
      </div>
      <div className="leading-tight">
        <span className="block text-base font-extrabold tracking-tight text-white">
          Thích <span className="text-rose-400">phim</span>
        </span>
        <span className="block text-[10px] font-medium text-amber-400">
          Kho hoạt hình 3D
        </span>
      </div>
    </Link>
  );
}

export default function Navbar({
  searchQuery,
  onSearchChange,
  navigateOnSearch = false,
}: NavbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  function handleNavClick(e: MouseEvent<HTMLAnchorElement>, href: string) {
    setMobileOpen(false);
    onSearchChange("");

    if (pathname === "/") {
      e.preventDefault();
      if (href === "/") {
        window.history.replaceState(null, "", "/");
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      if (href.startsWith("/#")) {
        const hash = href.slice(2);
        window.history.replaceState(null, "", `/#${hash}`);
        setTimeout(() => {
          const el = document.getElementById(hash);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          } else {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }, 60);
      }
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (navigateOnSearch && searchQuery.trim()) {
      router.push(`/?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b0e13]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-6">
          <ThichPhimLogo onReset={(e) => handleNavClick(e, "/")} />

          <nav className="hidden items-center gap-5 text-sm font-medium text-gray-300 lg:flex">
            {NAV_LINKS.map((item, idx) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                className={
                  idx === 0
                    ? "text-amber-400 transition hover:text-amber-300"
                    : "transition hover:text-white"
                }
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2.5 md:max-w-sm">
          <form onSubmit={handleSubmit} className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm tên phim, thể loại..."
              className="h-9 w-full rounded-full bg-[#161b22] pl-9 pr-8 text-sm text-gray-100 placeholder-gray-400 outline-none ring-1 ring-white/10 focus:ring-rose-400/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange("");
                  if (pathname === "/" && window.location.search) {
                    window.history.replaceState(null, "", "/");
                  }
                }}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </form>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#161b22] text-gray-200 ring-1 ring-white/10 lg:hidden"
            aria-label="Mở menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="border-t border-white/10 bg-[#0e1218] px-4 py-3 lg:hidden">
          <div className="flex flex-wrap gap-2">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-medium text-gray-200 hover:bg-amber-500 hover:text-black"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
