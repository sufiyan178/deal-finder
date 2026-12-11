"use client";

import React, { useCallback, useEffect, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8000";

interface ProductListing {
  title: string;
  store: string;
  url: string;
  price: number;
  mrp?: number | null;
  rating?: number;
  reviews?: number;
  image_url?: string | null;
  deal_score?: number;
  relevance_score?: number;
}

interface SearchResponse {
  status: string;
  query: string;
  count: number;
  amazon_count: number;
  flipkart_count: number;
  average_price: number;
  best_deal: ProductListing | null;
  results: ProductListing[];
  diagnostics?: string[];
}

interface PriceHistoryPoint {
  id: string;
  listing_id: string;
  price: number;
  recorded_at?: string;
}

interface TrackedStoreListing {
  id: string;
  product_id: string;
  store_name: string;
  product_url: string;
  current_price: number;
  in_stock: boolean;
  price_history?: PriceHistoryPoint[];
}

interface TrackedProduct {
  id: string;
  name: string;
  category?: string;
  image_url?: string | null;
  user_id?: string;
  store_listings?: TrackedStoreListing[];
}

export default function DealFinderPage() {
  const [activeTab, setActiveTab] = useState<"discover" | "tracked">(
    "discover",
  );
  const [userId, setUserId] = useState<string>("guest");

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [urlInput, setUrlInput] = useState<string>("");
  const [results, setResults] = useState<ProductListing[]>([]);
  const [summary, setSummary] = useState<{
    average_price: number;
    amazon_count: number;
    flipkart_count: number;
    best_deal: ProductListing | null;
  } | null>(null);

  const [trackedProducts, setTrackedProducts] = useState<TrackedProduct[]>([]);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadTrackedProducts = useCallback(async () => {
    try {
      const cleanUser = userId.trim() || "guest";
      const res = await fetch(
        `${API_BASE}/products?user_id=${encodeURIComponent(cleanUser)}`,
        { cache: "no-store" },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          err.detail || `Failed to load tracked products (HTTP ${res.status})`,
        );
      }
      const json = await res.json();
      setTrackedProducts(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not load tracked products.",
      );
    }
  }, [userId]);

  useEffect(() => {
    loadTrackedProducts();
  }, [loadTrackedProducts]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setLoadingAction("search");

    try {
      const res = await fetch(
        `${API_BASE}/search?q=${encodeURIComponent(q)}&per_store=5`,
        { cache: "no-store" },
      );
      const data: SearchResponse & { detail?: string } = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `Search failed (HTTP ${res.status})`);
      }
      setResults(data.results || []);
      setSummary({
        average_price: data.average_price || 0,
        amazon_count: data.amazon_count || 0,
        flipkart_count: data.flipkart_count || 0,
        best_deal: data.best_deal || null,
      });
      setStatusMessage(`Found ${data.count} listings for "${q}".`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Search request failed.",
      );
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleCompareUrl(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setLoadingAction("compare-url");

    try {
      const res = await fetch(`${API_BASE}/compare-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: trimmed,
          user_id: userId.trim() || "guest",
        }),
      });
      const data: SearchResponse & { detail?: string } = await res.json();
      if (!res.ok) {
        throw new Error(
          data.detail || `URL comparison failed (HTTP ${res.status})`,
        );
      }
      setResults(data.results || []);
      setSummary({
        average_price: data.average_price || 0,
        amazon_count: data.amazon_count || 0,
        flipkart_count: data.flipkart_count || 0,
        best_deal: data.best_deal || null,
      });
      setStatusMessage(
        `Compared ${data.count} matching offers for "${data.query}".`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "URL comparison failed.",
      );
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleTrackResult(item: ProductListing) {
    setErrorMessage(null);
    setStatusMessage(null);
    setLoadingAction(`track:${item.url}`);

    try {
      const res = await fetch(`${API_BASE}/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: item.url,
          user_id: userId.trim() || "guest",
          title: item.title,
          price: item.price,
          store: item.store,
          mrp: item.mrp ?? null,
          rating: item.rating ?? null,
          reviews: item.reviews ?? null,
          image_url: item.image_url ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.detail || `Failed to track product (HTTP ${res.status})`,
        );
      }
      await loadTrackedProducts();
      setActiveTab("tracked");
      setStatusMessage(
        `Tracking "${data?.data?.title || item.title}" across stores.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not track product.",
      );
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleRefreshPrices() {
    setErrorMessage(null);
    setStatusMessage(null);
    setLoadingAction("refresh");

    try {
      const cleanUser = userId.trim() || "guest";
      const res = await fetch(
        `${API_BASE}/refresh-prices?user_id=${encodeURIComponent(cleanUser)}`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `Refresh failed (HTTP ${res.status})`);
      }
      await loadTrackedProducts();
      setStatusMessage(
        `Refreshed ${data.refreshed_count ?? 0} tracked listings.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to refresh prices.",
      );
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleDeleteProduct(productId: string) {
    setErrorMessage(null);
    setStatusMessage(null);
    setLoadingAction(`delete:${productId}`);

    try {
      const res = await fetch(
        `${API_BASE}/products/${encodeURIComponent(productId)}`,
        {
          method: "DELETE",
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || `Delete failed (HTTP ${res.status})`);
      }
      setTrackedProducts((prev) => prev.filter((p) => p.id !== productId));
      setStatusMessage("Removed tracked product.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to delete product.",
      );
    } finally {
      setLoadingAction(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Deal Finder</h1>
            <p className="text-xs text-slate-400">Backend: {API_BASE}</p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="User ID (default: guest)"
              aria-label="User ID"
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-sm text-slate-100"
            />
            <button
              type="button"
              onClick={() => setActiveTab("discover")}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                activeTab === "discover"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              Search &amp; Compare
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("tracked");
                loadTrackedProducts();
              }}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                activeTab === "tracked"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              Tracked ({trackedProducts.length})
            </button>
          </div>
        </header>

        {statusMessage && (
          <div className="rounded-lg border border-emerald-700/60 bg-emerald-950/50 px-4 py-2.5 text-sm text-emerald-200">
            {statusMessage}
          </div>
        )}

        {errorMessage && (
          <div className="rounded-lg border border-rose-700/60 bg-rose-950/50 px-4 py-2.5 text-sm text-rose-200">
            {errorMessage}
          </div>
        )}

        {activeTab === "discover" ? (
          <section className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={handleSearch}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
              >
                <label className="block text-sm font-medium text-slate-200">
                  Search by Product Name
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="e.g., harry potter keychain or ASUS TUF"
                    className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={loadingAction === "search"}
                    className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 text-sm font-medium"
                  >
                    {loadingAction === "search" ? "Searching..." : "Search"}
                  </button>
                </div>
              </form>

              <form
                onSubmit={handleCompareUrl}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
              >
                <label className="block text-sm font-medium text-slate-200">
                  Compare by Amazon or Flipkart URL
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="Paste Amazon.in or Flipkart product URL"
                    className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={loadingAction === "compare-url"}
                    className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 text-sm font-medium"
                  >
                    {loadingAction === "compare-url"
                      ? "Comparing..."
                      : "Search URL"}
                  </button>
                </div>
              </form>
            </div>

            {summary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-sm">
                <div>
                  <span className="text-slate-400 block">Average Price</span>
                  <span className="font-semibold">
                    ₹{summary.average_price.toLocaleString("en-IN")}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Amazon Listings</span>
                  <span className="font-semibold">{summary.amazon_count}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">
                    Flipkart Listings
                  </span>
                  <span className="font-semibold">
                    {summary.flipkart_count}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Best Price</span>
                  <span className="font-semibold text-emerald-400">
                    {summary.best_deal
                      ? `₹${summary.best_deal.price.toLocaleString("en-IN")}`
                      : "—"}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {results.map((item, idx) => {
                const isTracking = loadingAction === `track:${item.url}`;
                return (
                  <article
                    key={`${item.url}-${idx}`}
                    className="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="flex gap-3">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.title}
                          className="w-20 h-20 object-contain rounded-lg bg-white p-1 shrink-0"
                        />
                      ) : null}
                      <div className="space-y-1 min-w-0">
                        <span className="inline-block rounded bg-slate-800 px-2 py-0.5 text-xs uppercase text-indigo-300">
                          {item.store}
                        </span>
                        <h2 className="text-sm font-semibold line-clamp-2">
                          {item.title}
                        </h2>
                        <p className="text-base font-bold text-emerald-400">
                          ₹{item.price.toLocaleString("en-IN")}
                          {item.mrp && item.mrp > item.price ? (
                            <span className="ml-2 text-xs font-normal text-slate-400 line-through">
                              ₹{item.mrp.toLocaleString("en-IN")}
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-indigo-400 hover:underline"
                      >
                        Open Store Link
                      </a>
                      <button
                        type="button"
                        disabled={isTracking}
                        onClick={() => handleTrackResult(item)}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        {isTracking ? "Tracking..." : "Track & Graph"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Tracked Products</h2>
              <button
                type="button"
                disabled={loadingAction === "refresh"}
                onClick={handleRefreshPrices}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-3.5 py-1.5 text-sm font-medium"
              >
                {loadingAction === "refresh"
                  ? "Refreshing..."
                  : "Refresh All Prices"}
              </button>
            </div>

            {trackedProducts.length === 0 ? (
              <p className="text-sm text-slate-400">No tracked products yet.</p>
            ) : (
              <div className="space-y-4">
                {trackedProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-semibold text-base">{prod.name}</h3>
                        <p className="text-xs text-slate-400">
                          {prod.store_listings?.length || 0} store listing(s)
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={loadingAction === `delete:${prod.id}`}
                        onClick={() => handleDeleteProduct(prod.id)}
                        className="rounded-lg bg-rose-700/80 hover:bg-rose-600 disabled:opacity-50 px-3 py-1 text-xs font-medium"
                      >
                        {loadingAction === `delete:${prod.id}`
                          ? "Deleting..."
                          : "Delete"}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(prod.store_listings || []).map((listing) => {
                        const history = listing.price_history || [];
                        return (
                          <div
                            key={listing.id}
                            className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="uppercase font-semibold text-indigo-300">
                                {listing.store_name}
                              </span>
                              <span className="font-bold text-emerald-400">
                                ₹
                                {Number(listing.current_price).toLocaleString(
                                  "en-IN",
                                )}
                              </span>
                            </div>
                            <p className="text-slate-400">
                              Recorded prices:{" "}
                              {history.map((h) => `₹${h.price}`).join(" → ") ||
                                `₹${listing.current_price}`}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
