import MarketplaceClient from "@/components/MarketplaceClient";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function loadInitialAuctions() {
  try {
    const res = await fetch(`${API_BASE}/api/auctions/listings/`, {
      cache: "no-store",
    });
    if (!res.ok) return { auctions: [], live: false };
    const data = await res.json();
    const list = Array.isArray(data) ? data : data.results || [];
    return { auctions: list, live: true };
  } catch {
    return { auctions: [], live: false };
  }
}

export default async function Home() {
  const { auctions, live } = await loadInitialAuctions();
  return <MarketplaceClient initialAuctions={auctions} initialApiLive={live} />;
}
