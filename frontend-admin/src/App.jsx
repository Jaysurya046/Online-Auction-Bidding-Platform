import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Gavel,
  Lock,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Terminal,
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

function formatUSD(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

function App() {
  const [section, setSection] = useState("ledger");
  const [theme, setTheme] = useState(() => localStorage.getItem("admin_theme") || "dark");
  const [auctions, setAuctions] = useState([]);
  const [health, setHealth] = useState({ status: "checking", checks: {} });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedLot, setSelectedLot] = useState(null);

  const [token, setToken] = useState(() => localStorage.getItem("admin_jwt_access") || "");
  const [operator, setOperator] = useState(() => {
    const raw = localStorage.getItem("admin_jwt_user");
    return raw ? JSON.parse(raw) : null;
  });
  const [loginForm, setLoginForm] = useState({ username: "seller1", password: "seller123" });
  const [authError, setAuthError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [newLot, setNewLot] = useState({
    title: "",
    description: "",
    starting_price: "500.00",
    min_bid_increment: "25.00",
    durationHours: "48",
  });
  const [actionBanner, setActionBanner] = useState(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("admin_theme", theme);
  }, [theme]);

  async function refreshAll() {
    setLoading(true);
    try {
      const [listRes, healthRes] = await Promise.all([
        fetch(`${API_BASE}/api/auctions/listings/`),
        fetch(`${API_BASE}/api/auctions/health/`),
      ]);
      if (listRes.ok) {
        const data = await listRes.json();
        const items = Array.isArray(data) ? data : data.results || [];
        setAuctions(items);
        if (!selectedLot && items.length > 0) {
          setSelectedLot(items[0]);
        }
      }
      const healthData = await healthRes.json().catch(() => ({ status: "degraded", checks: {} }));
      setHealth(healthData);
    } catch {
      setHealth({ status: "offline", checks: {} });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshAll();
  }, []);

  const stats = useMemo(() => {
    const active = auctions.filter((a) => a.status === "active").length;
    const closed = auctions.filter((a) => a.status === "closed").length;
    const totalVolume = auctions.reduce(
      (sum, a) => sum + Number(a.current_price || a.starting_price || 0),
      0
    );
    const totalBids = auctions.reduce((sum, a) => sum + (a.bids?.length || 0), 0);
    return { active, closed, totalVolume, totalBids };
  }, [auctions]);

  const filteredLots = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return auctions;
    return auctions.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        String(a.id).includes(q) ||
        a.status.toLowerCase().includes(q)
    );
  }, [auctions, search]);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError("");
    try {
      const res = await fetch(`${API_BASE}/api/accounts/login/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      });
      if (!res.ok) throw new Error("Invalid operator credentials");
      const tokens = await res.json();
      const profileRes = await fetch(`${API_BASE}/api/accounts/profile/`, {
        headers: { Authorization: `Bearer ${tokens.access}` },
      });
      const profile = profileRes.ok
        ? await profileRes.json()
        : { username: loginForm.username, role: "seller" };

      localStorage.setItem("admin_jwt_access", tokens.access);
      localStorage.setItem("admin_jwt_user", JSON.stringify(profile));
      setToken(tokens.access);
      setOperator(profile);
      setActionBanner({ type: "ok", text: `Authenticated as ${profile.username} (${profile.role}).` });
    } catch (err) {
      setAuthError(err.message);
    }
  }

  function handleLogout() {
    localStorage.removeItem("admin_jwt_access");
    localStorage.removeItem("admin_jwt_user");
    setToken("");
    setOperator(null);
  }

  async function handleCreateLot(e) {
    e.preventDefault();
    if (!token) {
      setActionBanner({ type: "err", text: "Sign in as a seller or admin before creating a lot." });
      return;
    }
    const now = new Date();
    const end = new Date(now.getTime() + Number(newLot.durationHours || 24) * 3600 * 1000);
    try {
      const res = await fetch(`${API_BASE}/api/auctions/listings/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newLot.title,
          description: newLot.description,
          starting_price: newLot.starting_price,
          min_bid_increment: newLot.min_bid_increment,
          start_time: now.toISOString(),
          end_time: end.toISOString(),
          status: "active",
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || JSON.stringify(err));
      }
      setCreateOpen(false);
      setNewLot({
        title: "",
        description: "",
        starting_price: "500.00",
        min_bid_increment: "25.00",
        durationHours: "48",
      });
      setActionBanner({ type: "ok", text: "New lot persisted to Django and synced to Redis." });
      refreshAll();
    } catch (err) {
      setActionBanner({ type: "err", text: err.message });
    }
  }

  async function handleCloseLot(lotId) {
    if (!token) {
      setActionBanner({ type: "err", text: "Sign in as the owning seller or admin to settle lots." });
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/auctions/listings/${lotId}/close/`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Unable to close lot");
      setActionBanner({
        type: "ok",
        text: `Lot #${lotId} settled (${data.transaction ? `TX #${data.transaction.id}` : "no bids"}).`,
      });
      refreshAll();
    } catch (err) {
      setActionBanner({ type: "err", text: err.message });
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--desk-bg)] text-[var(--desk-ink)] transition-colors">
      {/* Left Structural Control Rail */}
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--desk-border)] bg-[var(--desk-surface)] p-6 flex flex-col justify-between gap-8">
        <div>
          <div className="pb-6 border-b border-[var(--desk-border)]">
            <div className="text-[10px] font-mono-tabular uppercase tracking-[0.25em] text-[var(--desk-amber)]">
              Floor Operations
            </div>
            <h1 className="font-display text-3xl font-semibold mt-1 tracking-tight">
              Haldane <span className="italic font-normal text-[var(--desk-amber)]">&amp;</span> Vance
            </h1>
          </div>

          <nav className="mt-6 space-y-1">
            {[
              { id: "ledger", label: "Lot Ledger", icon: Gavel },
              { id: "telemetry", label: "System Health", icon: Activity },
              { id: "operator", label: "Operator Auth", icon: ShieldCheck },
            ].map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-mono-tabular uppercase tracking-wider border transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--desk-elevated)] border-[var(--desk-amber)] text-[var(--desk-ink)]"
                      : "border-transparent text-[var(--desk-muted)] hover:text-[var(--desk-ink)] hover:border-[var(--desk-border)]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon size={15} className={active ? "text-[var(--desk-amber)]" : ""} />
                    {item.label}
                  </span>
                  {active && <span className="h-1.5 w-1.5 bg-[var(--desk-amber)]" />}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Live Health & Operator Status */}
        <div className="space-y-4 pt-6 border-t border-[var(--desk-border)] text-xs font-mono-tabular">
          <div className="space-y-2">
            <div className="text-[10px] uppercase tracking-widest text-[var(--desk-muted)]">
              Backend Probes
            </div>
            <div className="flex items-center justify-between">
              <span>Database</span>
              <span
                className={
                  health.checks?.database === "ok"
                    ? "text-[var(--desk-emerald)]"
                    : "text-[var(--desk-amber)]"
                }
              >
                {health.checks?.database === "ok" ? "OK" : health.status.toUpperCase()}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Redis Bus</span>
              <span
                className={
                  health.checks?.redis === "ok"
                    ? "text-[var(--desk-emerald)]"
                    : "text-[var(--desk-amber)]"
                }
              >
                {health.checks?.redis === "ok" ? "OK" : "OFFLINE"}
              </span>
            </div>
          </div>

          {operator ? (
            <div className="p-3 bg-[var(--desk-elevated)] border border-[var(--desk-border)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[var(--desk-ink)]">{operator.username}</span>
                <span className="text-[10px] uppercase px-1.5 py-0.5 border border-[var(--desk-emerald)] text-[var(--desk-emerald)]">
                  {operator.role}
                </span>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 text-[11px] text-[var(--desk-muted)] hover:text-[var(--desk-amber)] cursor-pointer"
              >
                <LogOut size={12} /> Disconnect JWT
              </button>
            </div>
          ) : (
            <button
              onClick={() => setSection("operator")}
              className="w-full flex items-center justify-center gap-2 py-2 border border-[var(--desk-amber)] text-[var(--desk-amber)] hover:bg-[var(--desk-amber)] hover:text-[#F4F0E8] transition-colors cursor-pointer"
            >
              <Lock size={13} /> Authenticate Desk
            </button>
          )}
        </div>
      </aside>

      {/* Main Operations Desk */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Top Command Bar */}
        <header className="border-b border-[var(--desk-border)] px-6 py-5 flex flex-wrap items-center justify-between gap-4 bg-[var(--desk-surface)]/80">
          <div>
            <div className="text-[10px] font-mono-tabular uppercase tracking-[0.22em] text-[var(--desk-muted)]">
              Django Authority // {API_BASE}
            </div>
            <h2 className="font-display text-3xl font-semibold">
              {section === "ledger" && "Live Auction Ledger"}
              {section === "telemetry" && "Service & Queue Diagnostics"}
              {section === "operator" && "Operator JWT Authentication"}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
              aria-label={theme === "dark" ? "Switch to Light mode" : "Switch to Dark mode"}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-mono-tabular uppercase tracking-wider border border-[var(--desk-border)] hover:border-[var(--desk-ink)] bg-[var(--desk-elevated)] cursor-pointer"
            >
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
              {theme === "dark" ? "Light" : "Dark"}
            </button>
            <button
              onClick={refreshAll}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-mono-tabular uppercase tracking-wider border border-[var(--desk-border)] hover:border-[var(--desk-ink)] cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Sync
            </button>
            <button
              onClick={() => setCreateOpen(true)}
              className="flex items-center gap-2 px-4 py-2 text-xs font-mono-tabular uppercase tracking-wider bg-[var(--desk-amber)] hover:opacity-90 text-[#F4F0E8] font-semibold cursor-pointer"
            >
              <Plus size={15} /> List New Lot
            </button>
          </div>
        </header>

        {/* Precision Telemetry Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 border-b border-[var(--desk-border)]">
          {[
            { label: "Total Book Volume", value: formatUSD(stats.totalVolume), accent: false },
            { label: "Active Floor Lots", value: String(stats.active), accent: true },
            { label: "Settled Lots", value: String(stats.closed), accent: false },
            { label: "Recorded Bids", value: String(stats.totalBids), accent: false },
          ].map((kpi, i) => (
            <div
              key={kpi.label}
              className={`p-5 ${
                i < 3 ? "border-b lg:border-b-0 lg:border-r border-[var(--desk-border)]" : ""
              }`}
            >
              <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[var(--desk-muted)]">
                {kpi.label}
              </div>
              <div
                className={`font-mono-tabular text-3xl font-semibold mt-1.5 ${
                  kpi.accent ? "text-[var(--desk-amber)]" : "text-[var(--desk-ink)]"
                }`}
              >
                {kpi.value}
              </div>
            </div>
          ))}
        </section>

        {actionBanner && (
          <div
            className={`px-6 py-3 text-xs font-mono-tabular border-b border-[var(--desk-border)] flex items-center justify-between ${
              actionBanner.type === "ok"
                ? "bg-[var(--desk-emerald)]/10 text-[var(--desk-emerald)]"
                : "bg-[var(--desk-amber)]/10 text-[var(--desk-amber)]"
            }`}
          >
            <span>{actionBanner.text}</span>
            <button onClick={() => setActionBanner(null)} className="cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Section Body */}
        {section === "ledger" && (
          <div className="flex-1 grid grid-cols-1 xl:grid-cols-12">
            {/* Lot Table */}
            <div className="xl:col-span-8 border-b xl:border-b-0 xl:border-r border-[var(--desk-border)] p-6 space-y-4 overflow-x-auto">
              <div className="flex items-center justify-between gap-4">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by lot title, ID, or status..."
                  className="w-full max-w-sm px-3 py-2 text-xs font-mono-tabular bg-[var(--desk-surface)] border border-[var(--desk-border)] focus:border-[var(--desk-amber)] outline-none"
                />
                <span className="text-[11px] font-mono-tabular text-[var(--desk-muted)]">
                  {filteredLots.length} lots
                </span>
              </div>

              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--desk-border)] text-[10px] font-mono-tabular uppercase tracking-widest text-[var(--desk-muted)]">
                    <th className="py-3 pr-4">Lot</th>
                    <th className="py-3 pr-4">Title</th>
                    <th className="py-3 pr-4">Hammer</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Settlement</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLots.map((lot) => (
                    <tr
                      key={lot.id}
                      onClick={() => setSelectedLot(lot)}
                      className={`border-b border-[var(--desk-border)]/60 cursor-pointer transition-colors ${
                        selectedLot?.id === lot.id
                          ? "bg-[var(--desk-elevated)]"
                          : "hover:bg-[var(--desk-surface)]"
                      }`}
                    >
                      <td className="py-3.5 pr-4 font-mono-tabular text-xs text-[var(--desk-muted)]">
                        #{String(lot.id).padStart(3, "0")}
                      </td>
                      <td className="py-3.5 pr-4 font-medium">{lot.title}</td>
                      <td className="py-3.5 pr-4 font-mono-tabular">
                        {formatUSD(lot.current_price || lot.starting_price)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`text-[10px] font-mono-tabular uppercase px-2 py-0.5 border ${
                            lot.status === "active"
                              ? "border-[var(--desk-amber)] text-[var(--desk-amber)]"
                              : "border-[var(--desk-emerald)] text-[var(--desk-emerald)]"
                          }`}
                        >
                          {lot.status}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        {lot.status === "active" ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCloseLot(lot.id);
                            }}
                            className="text-[11px] font-mono-tabular uppercase px-2.5 py-1 border border-[var(--desk-border)] hover:border-[var(--desk-amber)] hover:text-[var(--desk-amber)] cursor-pointer"
                          >
                            Close &amp; Settle
                          </button>
                        ) : (
                          <span className="text-[11px] font-mono-tabular text-[var(--desk-emerald)]">
                            <CheckCircle2 size={13} className="inline mr-1" />
                            Settled
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredLots.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-xs font-mono-tabular text-[var(--desk-muted)]"
                      >
                        No lots loaded. Start Django and run seed_data.py, or click List New Lot.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Right Lot Inspector */}
            <div className="xl:col-span-4 p-6 bg-[var(--desk-surface)]/50 space-y-6">
              <div className="flex items-center justify-between border-b border-[var(--desk-border)] pb-3">
                <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-[var(--desk-amber)]">
                  Lot Inspector
                </span>
                <Terminal size={14} className="text-[var(--desk-muted)]" />
              </div>

              {selectedLot ? (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-mono-tabular text-[var(--desk-muted)]">
                      LOT #{String(selectedLot.id).padStart(3, "0")}
                    </div>
                    <h3 className="font-display text-2xl font-semibold mt-0.5">
                      {selectedLot.title}
                    </h3>
                    <p className="text-xs text-[var(--desk-muted)] mt-2 leading-relaxed">
                      {selectedLot.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 border border-[var(--desk-border)] bg-[var(--desk-surface)]">
                    <div className="p-3 border-r border-[var(--desk-border)]">
                      <div className="text-[10px] font-mono-tabular uppercase text-[var(--desk-muted)]">
                        Current Bid
                      </div>
                      <div className="font-mono-tabular text-lg font-semibold mt-1">
                        {formatUSD(selectedLot.current_price || selectedLot.starting_price)}
                      </div>
                    </div>
                    <div className="p-3">
                      <div className="text-[10px] font-mono-tabular uppercase text-[var(--desk-muted)]">
                        Min Increment
                      </div>
                      <div className="font-mono-tabular text-lg font-semibold mt-1">
                        {formatUSD(selectedLot.min_bid_increment || 1)}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[var(--desk-muted)] mb-2">
                      Bid History ({selectedLot.bids?.length || 0})
                    </div>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {(selectedLot.bids || []).map((bid) => (
                        <div
                          key={bid.id}
                          className="flex items-center justify-between px-3 py-2 bg-[var(--desk-surface)] border border-[var(--desk-border)] text-xs font-mono-tabular"
                        >
                          <span>{bid.bidder?.username || "bidder"}</span>
                          <span className="text-[var(--desk-amber)]">{formatUSD(bid.amount)}</span>
                        </div>
                      ))}
                      {(!selectedLot.bids || selectedLot.bids.length === 0) && (
                        <div className="text-xs font-mono-tabular text-[var(--desk-muted)] p-3 border border-dashed border-[var(--desk-border)]">
                          Awaiting opening floor bids.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs font-mono-tabular text-[var(--desk-muted)]">
                  Select a lot from the ledger to inspect bid history and settlement state.
                </div>
              )}
            </div>
          </div>
        )}

        {section === "telemetry" && (
          <div className="p-6 max-w-3xl space-y-4">
            <div className="border border-[var(--desk-border)] bg-[var(--desk-surface)] p-5 font-mono-tabular text-xs space-y-2">
              <div className="text-[var(--desk-amber)] uppercase tracking-widest">
                GET /api/auctions/health/
              </div>
              <pre className="text-[var(--desk-ink)] overflow-x-auto">
                {JSON.stringify(health, null, 2)}
              </pre>
            </div>
          </div>
        )}

        {section === "operator" && (
          <div className="p-6 max-w-md">
            <form
              onSubmit={handleLogin}
              className="border border-[var(--desk-border)] bg-[var(--desk-surface)] p-6 space-y-4"
            >
              <div className="text-xs font-mono-tabular uppercase tracking-widest text-[var(--desk-amber)]">
                Seller / Admin JWT Sign In
              </div>
              <div>
                <label className="block text-[11px] font-mono-tabular uppercase text-[var(--desk-muted)] mb-1">
                  Username
                </label>
                <input
                  value={loginForm.username}
                  onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                  className="w-full px-3 py-2 bg-[var(--desk-bg)] border border-[var(--desk-border)] text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono-tabular uppercase text-[var(--desk-muted)] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  className="w-full px-3 py-2 bg-[var(--desk-bg)] border border-[var(--desk-border)] text-sm outline-none"
                />
              </div>
              {authError && (
                <div className="text-xs font-mono-tabular text-[var(--desk-amber)]">{authError}</div>
              )}
              <button
                type="submit"
                className="w-full py-2.5 bg-[var(--desk-amber)] text-[#F4F0E8] font-mono-tabular text-xs uppercase tracking-widest font-semibold cursor-pointer"
              >
                Authenticate Desk
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Create Lot Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[var(--desk-surface)] border border-[var(--desk-border)] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--desk-border)] pb-3">
              <span className="text-xs font-mono-tabular uppercase tracking-widest text-[var(--desk-amber)]">
                Consign New Lot
              </span>
              <button
                onClick={() => setCreateOpen(false)}
                className="text-xs font-mono-tabular text-[var(--desk-muted)] cursor-pointer"
              >
                Close ✕
              </button>
            </div>
            <form onSubmit={handleCreateLot} className="space-y-3">
              <input
                required
                placeholder="Lot Title"
                value={newLot.title}
                onChange={(e) => setNewLot({ ...newLot, title: e.target.value })}
                className="w-full px-3 py-2 bg-[var(--desk-bg)] border border-[var(--desk-border)] text-sm outline-none"
              />
              <textarea
                required
                rows={3}
                placeholder="Provenance & description"
                value={newLot.description}
                onChange={(e) => setNewLot({ ...newLot, description: e.target.value })}
                className="w-full px-3 py-2 bg-[var(--desk-bg)] border border-[var(--desk-border)] text-sm outline-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-mono-tabular uppercase text-[var(--desk-muted)] mb-1">
                    Start ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={newLot.starting_price}
                    onChange={(e) => setNewLot({ ...newLot, starting_price: e.target.value })}
                    className="w-full px-2.5 py-2 bg-[var(--desk-bg)] border border-[var(--desk-border)] text-xs font-mono-tabular outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono-tabular uppercase text-[var(--desk-muted)] mb-1">
                    Min Inc ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={newLot.min_bid_increment}
                    onChange={(e) => setNewLot({ ...newLot, min_bid_increment: e.target.value })}
                    className="w-full px-2.5 py-2 bg-[var(--desk-bg)] border border-[var(--desk-border)] text-xs font-mono-tabular outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono-tabular uppercase text-[var(--desk-muted)] mb-1">
                    Hours
                  </label>
                  <input
                    type="number"
                    value={newLot.durationHours}
                    onChange={(e) => setNewLot({ ...newLot, durationHours: e.target.value })}
                    className="w-full px-2.5 py-2 bg-[var(--desk-bg)] border border-[var(--desk-border)] text-xs font-mono-tabular outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-[var(--desk-amber)] text-[#F4F0E8] font-mono-tabular text-xs uppercase tracking-widest font-semibold cursor-pointer"
              >
                Publish Lot to Live Floor
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
