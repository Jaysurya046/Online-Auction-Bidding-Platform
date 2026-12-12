"use client";

import { useEffect, useMemo, useState } from "react";
import Navbar from "./Navbar";
import Hero, { formatCountdown, formatCurrency } from "./Hero";
import AuctionCard from "./AuctionCard";
import LotPlate from "./LotPlate";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const REALTIME_URL = process.env.NEXT_PUBLIC_REALTIME_URL || "http://localhost:4000";

const FALLBACK_AUCTIONS = [
  {
    id: 1,
    title: "Cyber-Punk Watch V1",
    description: "Skeletonized titanium tourbillon calibrated for sub-second archival auctions.",
    starting_price: "1000.00",
    current_price: "1200.00",
    min_bid_increment: "25.00",
    status: "active",
    end_time: new Date(Date.now() + 3 * 3600 * 1000 + 24 * 60 * 1000).toISOString(),
    seller: { username: "seller1" },
    bids: [],
  },
  {
    id: 2,
    title: "Neural Link Console",
    description: "Prototype low-latency studio telemetry rig, serial #004 in brushed bronze.",
    starting_price: "5000.00",
    current_price: "5500.00",
    min_bid_increment: "100.00",
    status: "active",
    end_time: new Date(Date.now() + 18 * 60 * 1000).toISOString(),
    seller: { username: "seller1" },
    bids: [],
  },
  {
    id: 3,
    title: "Virtual Real Estate #402",
    description: "Corner architectural parcel with verified provenance ledger and title deed.",
    starting_price: "10000.00",
    current_price: "12000.00",
    min_bid_increment: "250.00",
    status: "active",
    end_time: new Date(Date.now() + 75 * 60 * 1000).toISOString(),
    seller: { username: "seller1" },
    bids: [],
  },
  {
    id: 4,
    title: "Void Space Sneakers",
    description: "Numbered carbon-weave studio edition with sealed archival box.",
    starting_price: "500.00",
    current_price: "850.00",
    min_bid_increment: "25.00",
    status: "active",
    end_time: new Date(Date.now() + 5 * 3600 * 1000).toISOString(),
    seller: { username: "seller1" },
    bids: [],
  },
];

export default function MarketplaceClient({ initialAuctions, initialApiLive }) {
  const [auctions, setAuctions] = useState(
    initialAuctions && initialAuctions.length > 0 ? initialAuctions : FALLBACK_AUCTIONS
  );
  const [apiStatus, setApiStatus] = useState(initialApiLive ? "live" : "demo");
  const [theme, setTheme] = useState("light");
  const [nowMs, setNowMs] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [activeLot, setActiveLot] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);

  const [authForm, setAuthForm] = useState({ username: "buyer1", password: "buyer123" });
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [bidAmount, setBidAmount] = useState("");
  const [bidFeedback, setBidFeedback] = useState(null);

  useEffect(() => {
    const init = setTimeout(() => setNowMs(Date.now()), 0);
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const hydrate = setTimeout(() => {
      const savedTheme = localStorage.getItem("auction_theme");
      const preferred =
        savedTheme === "dark" || savedTheme === "light"
          ? savedTheme
          : window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light";
      document.documentElement.dataset.theme = preferred;
      setTheme(preferred);

      const savedToken = localStorage.getItem("auction_jwt_access");
      const savedUser = localStorage.getItem("auction_user");
      if (savedToken && savedUser) {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
      }
    }, 0);

    fetch(`${API_BASE}/api/auctions/listings/`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("API unavailable"))))
      .then((data) => {
        const list = Array.isArray(data) ? data : data.results || [];
        if (list.length > 0) {
          setAuctions(list);
          setApiStatus("live");
        }
      })
      .catch(() => {
        setApiStatus((prev) => (prev === "live" ? "live" : "demo"));
      });

    return () => clearTimeout(hydrate);
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("auction_theme", next);
  }

  const filteredAuctions = useMemo(() => {
    return auctions.filter((item) => {
      const matchesQuery =
        !search.trim() ||
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        item.description.toLowerCase().includes(search.toLowerCase());
      if (!matchesQuery) return false;
      if (filter === "active") return item.status === "active";
      if (filter === "closing") {
        const ms = new Date(item.end_time).getTime() - (nowMs || 0);
        return item.status === "active" && ms > 0 && ms < 3600 * 1000;
      }
      if (filter === "closed") return item.status === "closed";
      return true;
    });
  }, [auctions, filter, search, nowMs]);

  const featuredLot = auctions[0] || FALLBACK_AUCTIONS[0];

  function openLotDrawer(lot) {
    const base = Number(lot.current_price || lot.starting_price || 0);
    const inc = Number(lot.min_bid_increment || 1);
    setActiveLot(lot);
    setBidAmount((base + inc).toFixed(2));
    setBidFeedback(null);
  }

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/accounts/login/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(authForm),
      });
      if (!res.ok) {
        throw new Error("Invalid credentials");
      }
      const tokens = await res.json();
      const profileRes = await fetch(`${API_BASE}/api/accounts/profile/`, {
        headers: { Authorization: `Bearer ${tokens.access}` },
      });
      const profile = profileRes.ok
        ? await profileRes.json()
        : { username: authForm.username, role: "buyer" };

      localStorage.setItem("auction_jwt_access", tokens.access);
      localStorage.setItem("auction_user", JSON.stringify(profile));
      setToken(tokens.access);
      setUser(profile);
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError(err.message || "Authentication failed");
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem("auction_jwt_access");
    localStorage.removeItem("auction_user");
    setToken(null);
    setUser(null);
  }

  async function handleBidSubmit(e) {
    e.preventDefault();
    if (!activeLot) return;
    if (!token) {
      setAuthModalOpen(true);
      return;
    }

    const numericBid = Number(bidAmount);
    const current = Number(activeLot.current_price || activeLot.starting_price);
    const inc = Number(activeLot.min_bid_increment || 1);
    if (!Number.isFinite(numericBid) || numericBid < current + inc) {
      setBidFeedback({
        type: "error",
        text: `Bid must be at least ${formatCurrency(current + inc)}.`,
      });
      return;
    }

    try {
      const healthRes = await fetch(`${REALTIME_URL}/health`);
      if (!healthRes.ok) {
        throw new Error("Real-time engine unavailable");
      }
      const { io } = await import("socket.io-client");
      const socket = io(REALTIME_URL, {
        auth: { token },
        transports: ["websocket"],
      });

      socket.on("connect", () => {
        socket.emit("join_auction", activeLot.id);
        socket.emit("place_bid", { auctionId: activeLot.id, amount: numericBid.toFixed(2) });
      });

      socket.on("bid_update", (payload) => {
        setBidFeedback({
          type: "success",
          text: `Atomic bid accepted at ${formatCurrency(payload.newPrice)}.`,
        });
        setAuctions((prev) =>
          prev.map((a) => (a.id === activeLot.id ? { ...a, current_price: payload.newPrice } : a))
        );
        setActiveLot((prev) => (prev ? { ...prev, current_price: payload.newPrice } : prev));
        socket.disconnect();
      });

      socket.on("bid_error", (err) => {
        setBidFeedback({ type: "error", text: err.message });
        socket.disconnect();
      });

      socket.on("connect_error", (err) => {
        setBidFeedback({ type: "error", text: err.message });
        socket.disconnect();
      });
    } catch {
      setBidFeedback({
        type: "error",
        text: "Real-time Socket.io engine (:4000) / Redis is offline locally. Start Redis and `realtime` to submit live atomic bids.",
      });
    }
  }

  return (
    <main className="min-h-screen">
      <Navbar
        user={user}
        apiStatus={apiStatus}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
      />

      <Hero featuredLot={featuredLot} nowMs={nowMs} onInspectLot={openLotDrawer} />

      {/* Catalog Section */}
      <section id="catalog" className="max-w-7xl mx-auto px-6 py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--ink)]">
          <div>
            <div className="text-[11px] font-mono-tabular uppercase tracking-[0.22em] text-[var(--ink-muted)] mb-2">
              Sale Catalog // {filteredAuctions.length} Lots Listed
            </div>
            <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[var(--ink)]">
              Active Auction Ledger
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search lots..."
              className="px-3.5 py-2 text-sm bg-[var(--paper-elevated)] text-[var(--ink)] border border-[var(--rule)] focus:border-[var(--ink)] outline-none min-w-[200px]"
            />
            {[
              { id: "all", label: "All Lots" },
              { id: "active", label: "Live" },
              { id: "closing", label: "Closing < 1h" },
              { id: "closed", label: "Settled" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-2 text-xs font-mono-tabular uppercase tracking-wider border transition-colors cursor-pointer ${
                  filter === tab.id
                    ? "bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]"
                    : "bg-transparent text-[var(--ink-muted)] border-[var(--rule)] hover:border-[var(--ink)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-10">
          {filteredAuctions.map((auction) => (
            <AuctionCard
              key={auction.id}
              auction={auction}
              nowMs={nowMs}
              onInspect={openLotDrawer}
            />
          ))}
        </div>
      </section>

      {/* Protocol / Architecture Strip */}
      <section id="mechanics" className="border-t border-[var(--rule)] bg-[var(--paper-inset)]/70">
        <div className="max-w-7xl mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="border-l-2 border-[var(--vermilion)] pl-5">
            <div className="text-[11px] font-mono-tabular uppercase tracking-widest text-[var(--vermilion)]">
              01 / Gate One
            </div>
            <h3 className="font-display text-2xl font-semibold mt-1 text-[var(--ink)]">
              Redis Lua Atomicity
            </h3>
            <p className="text-sm text-[var(--ink-muted)] mt-2 leading-relaxed">
              Every last-second bid runs inside a single-threaded Redis Lua script checking status,
              server UTC cutoff, and integer-cent increments.
            </p>
          </div>
          <div className="border-l-2 border-[var(--ink)] pl-5">
            <div className="text-[11px] font-mono-tabular uppercase tracking-widest text-[var(--ink-muted)]">
              02 / Gate Two
            </div>
            <h3 className="font-display text-2xl font-semibold mt-1 text-[var(--ink)]">
              Row-Locked Persistence
            </h3>
            <p className="text-sm text-[var(--ink-muted)] mt-2 leading-relaxed">
              Accepted bids flow via reliable `BRPOPLPUSH` queues to Django workers executing
              `select_for_update()` transactions with Dead-Letter fallback.
            </p>
          </div>
          <div className="border-l-2 border-[var(--emerald)] pl-5">
            <div className="text-[11px] font-mono-tabular uppercase tracking-widest text-[var(--emerald)]">
              03 / Settlement
            </div>
            <h3 className="font-display text-2xl font-semibold mt-1 text-[var(--ink)]">
              Deterministic Winner
            </h3>
            <p className="text-sm text-[var(--ink-muted)] mt-2 leading-relaxed">
              Expired lots settle automatically under atomic locks, recording a single authoritative
              winner and immutable transaction record.
            </p>
          </div>
        </div>
      </section>

      {/* Lot Bidding Room Drawer */}
      {activeLot && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex justify-end"
          onClick={() => setActiveLot(null)}
        >
          <div
            className="w-full max-w-lg bg-[var(--paper)] text-[var(--ink)] border-l border-[var(--ink)] h-full overflow-y-auto p-6 sm:p-8 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-[var(--rule)] pb-4">
                <span className="text-xs font-mono-tabular uppercase tracking-widest text-[var(--vermilion)]">
                  {`Lot ${String(activeLot.id).padStart(3, "0")} // Bidding Room`}
                </span>
                <button
                  onClick={() => setActiveLot(null)}
                  className="text-xs font-mono-tabular uppercase tracking-widest px-3 py-1 border border-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--paper)] cursor-pointer"
                >
                  Close ✕
                </button>
              </div>

              <LotPlate lotId={activeLot.id} title={activeLot.title} compact />

              <div>
                <h2 className="font-display text-4xl font-semibold text-[var(--ink)]">
                  {activeLot.title}
                </h2>
                <p className="text-sm text-[var(--ink-muted)] mt-2 leading-relaxed">
                  {activeLot.description}
                </p>
              </div>

              <div className="grid grid-cols-2 border border-[var(--ink)] bg-[var(--paper-elevated)]">
                <div className="p-4 border-r border-[var(--rule)]">
                  <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[var(--ink-muted)]">
                    Current Bid
                  </div>
                  <div className="font-mono-tabular text-2xl font-semibold mt-1">
                    {formatCurrency(activeLot.current_price || activeLot.starting_price)}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[var(--ink-muted)]">
                    Time Remaining
                  </div>
                  <div className="font-mono-tabular text-2xl font-semibold text-[var(--vermilion)] mt-1">
                    {formatCountdown(activeLot.end_time, nowMs)}
                  </div>
                </div>
              </div>

              <form onSubmit={handleBidSubmit} className="space-y-3">
                <label className="block text-xs font-mono-tabular uppercase tracking-widest text-[var(--ink-muted)]">
                  Enter Bid Amount (USD)
                </label>
                <div className="flex gap-3">
                  <input
                    type="number"
                    step="0.01"
                    value={bidAmount}
                    onChange={(e) => setBidAmount(e.target.value)}
                    className="flex-1 px-4 py-3 bg-[var(--paper-elevated)] text-[var(--ink)] border border-[var(--ink)] font-mono-tabular text-lg outline-none"
                  />
                  <button
                    type="submit"
                    className="bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] text-[#F4F0E8] px-6 py-3 text-xs font-mono-tabular uppercase tracking-widest font-semibold cursor-pointer"
                  >
                    {token ? "Submit Bid" : "Sign In to Bid"}
                  </button>
                </div>
                {bidFeedback && (
                  <div
                    className={`text-xs font-mono-tabular p-3 border ${
                      bidFeedback.type === "success"
                        ? "border-[var(--emerald)] bg-[var(--emerald)]/10 text-[var(--emerald)]"
                        : "border-[var(--vermilion)] bg-[var(--vermilion)]/10 text-[var(--vermilion)]"
                    }`}
                  >
                    {bidFeedback.text}
                  </div>
                )}
              </form>
            </div>

            <div className="pt-6 border-t border-[var(--rule)] text-[11px] font-mono-tabular text-[var(--ink-muted)]">
              Seller: {activeLot.seller?.username || "verified_consignor"} · Min Increment:{" "}
              {formatCurrency(activeLot.min_bid_increment || 1)}
            </div>
          </div>
        </div>
      )}

      {/* JWT Sign-In Modal */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setAuthModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[var(--paper)] text-[var(--ink)] border border-[var(--ink)] p-8"
            style={{ boxShadow: "10px 10px 0px var(--shadow-color)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[11px] font-mono-tabular uppercase tracking-widest text-[var(--vermilion)]">
              Django SimpleJWT Auth
            </div>
            <h3 className="font-display text-3xl font-semibold mt-1 mb-4">Bidder Sign In</h3>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-mono-tabular uppercase mb-1">Username</label>
                <input
                  value={authForm.username}
                  onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                  className="w-full px-3 py-2.5 bg-[var(--paper-elevated)] text-[var(--ink)] border border-[var(--ink)] text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-mono-tabular uppercase mb-1">Password</label>
                <input
                  type="password"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="w-full px-3 py-2.5 bg-[var(--paper-elevated)] text-[var(--ink)] border border-[var(--ink)] text-sm outline-none"
                />
              </div>
              {authError && (
                <div className="text-xs font-mono-tabular text-[var(--vermilion)] border border-[var(--vermilion)] p-2.5">
                  {authError}
                </div>
              )}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-[var(--ink)] hover:bg-[var(--vermilion)] text-[var(--paper)] hover:text-[#F4F0E8] py-3 text-xs font-mono-tabular uppercase tracking-widest cursor-pointer"
              >
                {authLoading ? "Verifying..." : "Authenticate & Enter Floor"}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
