"use client";

import LotPlate from "./LotPlate";
import { formatCountdown, formatCurrency } from "./Hero";

export default function AuctionCard({ auction, nowMs, onInspect }) {
  const countdown = formatCountdown(auction.end_time, nowMs);
  const price = auction.current_price || auction.starting_price;
  const isClosed = auction.status === "closed" || countdown === "CLOSED";

  return (
    <article
      onClick={() => onInspect(auction)}
      className="group bg-[var(--paper-elevated)] border border-[var(--rule)] hover:border-[var(--ink)] transition-colors flex flex-col cursor-pointer"
    >
      <div className="p-3 border-b border-[var(--rule)]">
        <LotPlate lotId={auction.id} title={auction.title} compact />
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-5">
        <div>
          <div className="flex items-center justify-between text-[11px] font-mono-tabular uppercase tracking-widest mb-2">
            <span className={isClosed ? "text-[var(--ink-muted)]" : "text-[var(--emerald)] font-semibold"}>
              ● {isClosed ? "Settled" : "Live Floor"}
            </span>
            <span className={isClosed ? "text-[var(--ink-muted)]" : "text-[var(--vermilion)] font-semibold"}>
              {countdown}
            </span>
          </div>

          <h3 className="font-display text-2xl font-semibold text-[var(--ink)] group-hover:text-[var(--vermilion)] transition-colors">
            {auction.title}
          </h3>
          <p className="text-sm text-[var(--ink-muted)] mt-1.5 line-clamp-2 leading-relaxed">
            {auction.description}
          </p>
        </div>

        <div className="pt-4 border-t border-[var(--rule)] flex items-end justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[var(--ink-muted)]">
              Current Bid (+${Number(auction.min_bid_increment || 1).toFixed(0)} min)
            </div>
            <div className="font-mono-tabular text-2xl font-semibold text-[var(--ink)]">
              {formatCurrency(price)}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect(auction);
            }}
            className="px-4 py-2 text-xs font-mono-tabular uppercase tracking-widest border border-[var(--ink)] bg-transparent text-[var(--ink)] group-hover:bg-[var(--ink)] group-hover:text-[var(--paper)] transition-colors cursor-pointer"
          >
            {isClosed ? "Inspect" : "Place Bid"}
          </button>
        </div>
      </div>
    </article>
  );
}
