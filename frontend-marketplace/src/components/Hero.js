"use client";

import LotPlate from "./LotPlate";

export function formatCurrency(val) {
  const num = Number(val || 0);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatCountdown(endIso, nowMs) {
  if (!nowMs) return "--:--:--";
  const diff = Math.max(0, new Date(endIso).getTime() - nowMs);
  if (diff <= 0) return "CLOSED";
  const days = Math.floor(diff / 86400000);
  const hrs = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return days > 0
    ? `${days}D ${pad(hrs)}:${pad(mins)}:${pad(secs)}`
    : `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export default function Hero({ featuredLot, nowMs, onInspectLot }) {
  if (!featuredLot) return null;

  const countdown = formatCountdown(featuredLot.end_time, nowMs);
  const bidCount = featuredLot.bids?.length || 0;

  return (
    <section className="border-b border-[var(--rule)]">
      <div className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6 space-y-6 reveal-up">
            <div className="flex items-center gap-3 text-xs font-mono-tabular uppercase tracking-[0.22em] text-[var(--vermilion)]">
              <span className="inline-block h-2 w-2 bg-[var(--vermilion)]" />
              Featured Evening Sale // Lot {String(featuredLot.id).padStart(3, "0")}
            </div>

            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl leading-[0.98] font-semibold tracking-tight text-[var(--ink)]">
              Rare objects, <span className="italic font-normal text-[var(--vermilion)]">settled</span> in
              real time.
            </h1>

            <p className="text-base sm:text-lg text-[var(--ink-muted)] max-w-xl leading-relaxed">
              Every bid is validated atomically through Redis Lua locks and persisted under
              PostgreSQL row-level transactions—eliminating sniping races and duplicate winners.
            </p>

            {/* Featured Lot Spec Strip */}
            <div className="grid grid-cols-3 border-y border-[var(--ink)] py-4 gap-4">
              <div>
                <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[var(--ink-muted)]">
                  Current Hammer
                </div>
                <div className="font-mono-tabular text-2xl font-semibold text-[var(--ink)] mt-1">
                  {formatCurrency(featuredLot.current_price || featuredLot.starting_price)}
                </div>
              </div>
              <div className="border-l border-[var(--rule)] pl-4">
                <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[var(--ink-muted)]">
                  T-Minus
                </div>
                <div className="font-mono-tabular text-2xl font-semibold text-[var(--vermilion)] mt-1">
                  {countdown}
                </div>
              </div>
              <div className="border-l border-[var(--rule)] pl-4">
                <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[var(--ink-muted)]">
                  Recorded Bids
                </div>
                <div className="font-mono-tabular text-2xl font-semibold text-[var(--ink)] mt-1">
                  {bidCount}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                onClick={() => onInspectLot(featuredLot)}
                className="bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] text-[#F4F0E8] px-7 py-3.5 text-xs font-mono-tabular uppercase tracking-[0.2em] font-semibold transition-colors cursor-pointer"
              >
                Enter Bidding Room — {featuredLot.title}
              </button>
              <a
                href="#catalog"
                className="border border-[var(--ink)] text-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--paper)] px-6 py-3.5 text-xs font-mono-tabular uppercase tracking-[0.2em] transition-colors"
              >
                Browse Full Ledger
              </a>
            </div>
          </div>

          {/* Right Archival Plate */}
          <div className="lg:col-span-6 reveal-up reveal-delay-1">
            <div
              className="border border-[var(--ink)] bg-[var(--paper-elevated)] p-4"
              style={{ boxShadow: "8px 8px 0px var(--shadow-color)" }}
            >
              <LotPlate lotId={featuredLot.id} title={featuredLot.title} />
              <div className="pt-4 flex items-baseline justify-between gap-4">
                <div>
                  <div className="font-display text-2xl font-semibold text-[var(--ink)]">
                    {featuredLot.title}
                  </div>
                  <p className="text-sm text-[var(--ink-muted)] mt-0.5 line-clamp-1">
                    {featuredLot.description}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-mono-tabular uppercase tracking-widest px-2.5 py-1 border border-[var(--emerald)] text-[var(--emerald)]">
                  {featuredLot.status}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
