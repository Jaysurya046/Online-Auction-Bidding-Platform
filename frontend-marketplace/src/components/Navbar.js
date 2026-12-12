"use client";

import Link from "next/link";

export default function Navbar({
  user,
  apiStatus,
  theme,
  onToggleTheme,
  onOpenAuth,
  onLogout,
}) {
  const isDark = theme === "dark";

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--rule)] bg-[var(--paper)]/95 backdrop-blur-sm transition-colors">
      <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <Link
            href="/"
            className="font-display text-3xl font-semibold tracking-tight text-[var(--ink)]"
          >
            Haldane <span className="italic font-normal text-[var(--vermilion)]">&amp;</span> Vance
          </Link>
          <span className="hidden sm:inline-block text-[11px] font-mono-tabular uppercase tracking-[0.2em] text-[var(--ink-muted)]">
            Est. 2026 // Atomic Exchange
          </span>
        </div>

        <nav className="flex flex-wrap items-center gap-5 text-sm font-medium">
          <a href="#catalog" className="text-[var(--ink)] hover:text-[var(--vermilion)] transition-colors">
            Catalog
          </a>
          <a href="#mechanics" className="text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors">
            Protocol
          </a>
          <a
            href="http://localhost:3001"
            target="_blank"
            rel="noreferrer"
            className="text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors"
          >
            Seller Desk ↗
          </a>

          <div className="h-4 w-px bg-[var(--rule)]" />

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? "Switch to Vellum Light mode" : "Switch to Gallery Dark mode"}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-[11px] font-mono-tabular uppercase tracking-widest border border-[var(--rule)] hover:border-[var(--ink)] text-[var(--ink)] bg-[var(--paper-elevated)] transition-colors cursor-pointer"
          >
            <span aria-hidden="true">{isDark ? "☀" : "◐"}</span>
            {isDark ? "Light" : "Dark"}
          </button>

          <span
            className={`hidden md:inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-wider px-2.5 py-1 border ${
              apiStatus === "live"
                ? "border-[var(--emerald)]/40 text-[var(--emerald)] bg-[var(--emerald)]/10"
                : "border-[var(--vermilion)]/40 text-[var(--vermilion)] bg-[var(--vermilion)]/10"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiStatus === "live" ? "bg-[var(--emerald)]" : "bg-[var(--vermilion)]"
              }`}
            />
            {apiStatus === "live" ? "API Live" : "Demo Archive"}
          </span>

          {user ? (
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono-tabular px-2.5 py-1 border border-[var(--ink)] bg-[var(--paper-elevated)] text-[var(--ink)]">
                {user.username} ({user.role})
              </span>
              <button
                onClick={onLogout}
                className="text-xs uppercase tracking-wider font-semibold text-[var(--ink-muted)] hover:text-[var(--vermilion)] cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="bg-[var(--ink)] text-[var(--paper)] px-4 py-2 text-xs font-mono-tabular uppercase tracking-widest hover:bg-[var(--vermilion)] hover:text-[#F4F0E8] transition-colors cursor-pointer"
            >
              Bidder Sign In
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
