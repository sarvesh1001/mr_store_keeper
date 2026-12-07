"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download } from "lucide-react";
import { getVisibleReports, hasPerm, type ReportKey } from "@mr-store/permissions";
import {
  PERMS,
  type BatchChoice,
  type Item,
  type Person,
  type PricingHonesty,
} from "@mr-store/shared-types";
import { AppShell } from "../../components/AppShell";
import {
  ReportCharts,
  type ReportMetricMode,
} from "../../components/ReportCharts";
import { useWebAuth } from "../../context/WebAuthContext";

const PRICE_VENDOR_ROLES = new Set(["owner", "admin", "supervisor"]);

const REPORT_META: Record<ReportKey, { title: string; subtitle: string }> = {
  leak: { title: "#1 Leak & Shrinkage", subtitle: "Approved stock-take variances + manual wastage/loss adjustments" },
  "consumption-per-unit": { title: "#2 Consumption / Unit", subtitle: "Material consumed vs production output & line rejection %" },
  valuation: { title: "#3 Stock Valuation", subtitle: "Current closing stock balance & valuation per godown" },
  consumption: { title: "#4 Daily / Monthly Usage", subtitle: "Net consumption trend by cost center & item" },
  deadstock: { title: "#5 Dead Stock", subtitle: "Slow-moving items idle beyond threshold days" },
  "abc-consumption": { title: "#6 ABC / Pareto", subtitle: "A (top 80%), B (next 15%), C (last 5%) usage ranking" },
  "stock-movement": { title: "#7 Stock Movement (CA)", subtitle: "Opening + Receipts + Returns + Transfers - Issues = Closing" },
  "vendor-comparison": { title: "#8 Vendor Comparison", subtitle: "Purchase rate comparison vs lowest vendor rate (Store Pro)" },
  "reorder-status": { title: "#9 Reorder & Risk", subtitle: "30-day burn rate, days of cover & suggested PO quantities" },
  approvals: { title: "#10 Approvals Audit", subtitle: "Exception approvals, rejection reasons & review latency" },
  "by-person": { title: "Person Consumption", subtitle: "Items issued & returned per worker" },
  "by-batch": { title: "Batch Trace (BATCH-112)", subtitle: "End-to-end batch issue & return trail" },
  "missing-prices": { title: "Missing-Price Audit", subtitle: "Items/stock/consumption missing purchase rates" },
};

function toLocalISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function defaultDateRange() {
  const now = new Date();
  const to = toLocalISODate(now);
  const fromD = new Date(now.getTime() - 29 * 86400000);
  const from = toLocalISODate(fromD);
  return { from, to };
}

const PRICE_KEY_RE =
  /(price|rate|value|amount|cost|spend|worth|valuation|saving|diff_pct|unpriced_value|total_value)/i;
const QTY_KEY_RE =
  /(qty|quantity|opening|receipt|return|transfer|issue|closing|produced|rejected|deficit|reorder_point|safety_stock|max_level|min_level|days_of_cover|idle_days|burn_rate)/i;

function filterRowsByMode(
  rows: Array<Record<string, unknown>>,
  mode: "price" | "quantity",
): Array<Record<string, unknown>> {
  if (rows.length === 0) return rows;
  const keys = Object.keys(rows[0]);

  const kept = keys.filter((k) => {
    const isPrice = PRICE_KEY_RE.test(k);
    const isQty = QTY_KEY_RE.test(k);
    if (mode === "quantity") return !isPrice;
    // In price mode, keep non-qty columns + price columns (hide pure qty columns only if price columns also exist)
    return isPrice || !isQty;
  });

  const hasMetric = kept.some((k) =>
    mode === "quantity" ? QTY_KEY_RE.test(k) : PRICE_KEY_RE.test(k),
  );
  if (!hasMetric) return rows; // fallback for reports without that metric (e.g. Approvals Audit)

  return rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const k of kept) out[k] = row[k];
    return out;
  });
}

function mergeByPersonRows(
  rows: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    const key = `${String(row.person_id ?? "")}__${String(row.item_id ?? "")}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, { ...row });
      continue;
    }
    const sumField = (f: string) => {
      if (typeof prev[f] === "number" || typeof row[f] === "number") {
        prev[f] =
          (typeof prev[f] === "number" ? (prev[f] as number) : 0) +
          (typeof row[f] === "number" ? (row[f] as number) : 0);
      }
    };
    sumField("issue_count");
    sumField("qty_issued");
    sumField("qty_returned");
    sumField("net_qty");
    sumField("value_issued");
    sumField("value_returned");
    sumField("net_value");

    if (
      typeof row.last_issued_at === "string" &&
      row.last_issued_at !== "—" &&
      (typeof prev.last_issued_at !== "string" ||
        prev.last_issued_at === "—" ||
        row.last_issued_at > prev.last_issued_at)
    ) {
      prev.last_issued_at = row.last_issued_at;
    }
  }
  return Array.from(map.values());
}

function DataTable({
  title,
  rows,
  emptyText = "No rows for this filter.",
}: {
  title?: string;
  rows: Array<Record<string, unknown>>;
  emptyText?: string;
}) {
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {title && (
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-extrabold uppercase tracking-wider text-slate-600">
          {title}
        </div>
      )}
      {rows.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500">{emptyText}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {columns.map((c) => (
                  <th key={c} className="px-3 py-2.5 text-left font-bold uppercase text-slate-600 whitespace-nowrap">
                    {c.replace(/_/g, " ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  {columns.map((c) => {
                    const val = row[c];
                    return (
                      <td key={c} className="px-3 py-2 whitespace-nowrap text-slate-800">
                        {val === null || val === undefined
                          ? "—"
                          : typeof val === "boolean"
                            ? val
                              ? "Yes"
                              : "No"
                            : typeof val === "number"
                              ? val.toLocaleString("en-IN", { maximumFractionDigits: 4 })
                              : String(val)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const { api, actor, selectedLocation, storage, isOnline } = useWebAuth();

  const roleName = (actor?.role_name ?? "").toLowerCase();
  const canSeePricesAndVendors = PRICE_VENDOR_ROLES.has(roleName);

  const visibleReports = useMemo(() => {
    const rawVisibleReports = getVisibleReports(actor?.permissions);
    return canSeePricesAndVendors
      ? rawVisibleReports
      : rawVisibleReports.filter(
          (k) => k !== "vendor-comparison" && k !== "missing-prices",
        );
  }, [actor?.permissions, canSeePricesAndVendors]);

  const [activeKey, setActiveKey] = useState<ReportKey>(visibleReports[0] ?? "valuation");
  const [metricMode, setMetricMode] = useState<ReportMetricMode>(
    canSeePricesAndVendors ? "price" : "quantity",
  );
  const effectiveMetricMode: ReportMetricMode = canSeePricesAndVendors
    ? metricMode
    : "quantity";

  const initialDates = defaultDateRange();
  const [fromDate, setFromDate] = useState(initialDates.from);
  const [toDate, setToDate] = useState(initialDates.to);
  const [granularity, setGranularity] = useState<"daily" | "monthly">("daily");
  const [deadDays, setDeadDays] = useState(60);
  const [batchNo, setBatchNo] = useState("");
  const [batches, setBatches] = useState<BatchChoice[]>([]);
  const [personId, setPersonId] = useState("");
  const [personItemId, setPersonItemId] = useState("");
  const [personsList, setPersonsList] = useState<Person[]>([]);
  const [itemsList, setItemsList] = useState<Item[]>([]);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (actor && !canSeePricesAndVendors && metricMode !== "quantity") {
      setMetricMode("quantity");
    }
  }, [actor, canSeePricesAndVendors, metricMode]);

  useEffect(() => {
    if (visibleReports.length > 0 && !visibleReports.includes(activeKey)) {
      setActiveKey(visibleReports[0]);
    }
  }, [visibleReports, activeKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tab = new URLSearchParams(window.location.search).get("tab") as ReportKey | null;
    if (tab && visibleReports.includes(tab)) {
      setActiveKey(tab);
    }
  }, [visibleReports]);

  // Load recent batches once when the batch-trace report is selected so the
  // dropdown is populated for click-pick (in addition to free-text search).
  useEffect(() => {
    if (!actor || !isOnline) return;
    if (activeKey !== "by-batch" || !visibleReports.includes("by-batch")) return;
    api
      .listBatches()
      .then(setBatches)
      .catch(() => setBatches([]));
  }, [activeKey, actor, api, isOnline, visibleReports]);

  useEffect(() => {
    if (!actor || activeKey !== "by-person" || !visibleReports.includes("by-person")) return;
    if (!isOnline) {
      storage
        .getPersons()
        .then(setPersonsList)
        .catch(() => setPersonsList([]));
      storage
        .getItems()
        .then(setItemsList)
        .catch(() => setItemsList([]));
      return;
    }
    const locNum = selectedLocation !== "ALL" ? Number(selectedLocation) : undefined;
    api.listPersons(undefined, locNum).then(setPersonsList).catch(() => setPersonsList([]));
    if (hasPerm(actor.permissions, PERMS.STORE_ITEM_VIEW)) {
      api.listItems({ limit: 200 }).then((r) => setItemsList(r.items)).catch(() => setItemsList([]));
    } else {
      setItemsList([]);
    }
  }, [activeKey, actor, api, isOnline, selectedLocation, storage, visibleReports]);

  const buildQuery = useCallback(() => {
    const q: Record<string, string | number | boolean | undefined> = {};
    if (!["valuation", "deadstock", "reorder-status", "missing-prices"].includes(activeKey)) {
      q.from = fromDate;
      q.to = toDate;
    }
    if (activeKey === "consumption" || activeKey === "by-person") q.granularity = granularity;
    if (activeKey === "by-person") {
      if (personId) q.person_id = personId;
      if (personItemId) q.item_id = personItemId;
    }
    if (activeKey === "deadstock") q.days = deadDays;
    if (activeKey === "by-batch" && batchNo.trim()) q.batch_no = batchNo.trim();
    return q;
  }, [activeKey, fromDate, toDate, granularity, deadDays, batchNo, personId, personItemId]);

  const loadReport = useCallback(async () => {
    if (!actor) return;
    if (visibleReports.length === 0) {
      setData(null);
      setError("");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    if (!isOnline) {
      if (activeKey === "valuation") {
        try {
          const bal = await storage.getStockBalances(selectedLocation);
          setData({
            total_items: bal.length,
            total_value: bal.reduce((sum, b) => sum + (b.value_on_hand ?? 0), 0),
            rows: bal.map((b) => ({
              godown: b.godown_name,
              item: b.item_name,
              qty_on_hand: b.qty_on_hand,
              uom: b.base_uom,
              value_on_hand: b.value_on_hand,
              is_low_stock: b.is_low_stock,
            })),
          });
        } catch (e: unknown) {
          setData(null);
          setError(e instanceof Error ? e.message : "Failed to load offline valuation");
        } finally {
          setLoading(false);
        }
        return;
      }
      setData(null);
      setError("Offline — MIS reports require an internet connection (Stock Valuation #3 is available offline).");
      setLoading(false);
      return;
    }
    try {
      const res = await api.getReport<Record<string, unknown>>(activeKey, buildQuery(), selectedLocation);
      setData(res);
    } catch (e: unknown) {
      setData(null);
      setError(e instanceof Error ? e.message : "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, [actor, activeKey, api, buildQuery, isOnline, selectedLocation, storage, visibleReports.length]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const rawTableRows: Array<Record<string, unknown>> =
    (data?.items as Array<Record<string, unknown>>) ??
    (data?.rows as Array<Record<string, unknown>>) ??
    (data?.trail as Array<Record<string, unknown>>) ??
    [];

  const tableRows =
    activeKey === "by-person" ? mergeByPersonRows(rawTableRows) : rawTableRows;

  const handleDownloadCSV = async () => {
    if (!canSeePricesAndVendors) {
      const qtyRows = filterRowsByMode(tableRows, "quantity");
      const cols = qtyRows.length > 0 ? Object.keys(qtyRows[0]) : [];
      const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
      const csv = [
        cols.join(","),
        ...qtyRows.map((r) => cols.map((c) => esc(r[c])).join(",")),
      ].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeKey}-qty-${fromDate}-to-${toDate}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (!isOnline) {
      setError("CSV export requires an internet connection.");
      return;
    }
    try {
      const csv = await api.exportReportCSV(activeKey, buildQuery(), selectedLocation);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeKey}-${fromDate}-to-${toDate}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "CSV export failed");
    }
  };

  if (actor && visibleReports.length === 0) {
    return (
      <AppShell>
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm font-semibold text-slate-600">
          You do not have permission to view MIS reports.
        </div>
      </AppShell>
    );
  }

  const canExport = hasPerm(actor?.permissions, PERMS.STORE_REPORT_EXPORT);
  const honesty = data?.pricing_honesty as PricingHonesty | undefined;

  const summaryRows: Array<Record<string, unknown>> | null =
    activeKey === "leak" && Array.isArray(data?.by_reason)
      ? (data.by_reason as Array<Record<string, unknown>>)
      : activeKey === "consumption-per-unit" && Array.isArray(data?.lines)
        ? (data.lines as Array<Record<string, unknown>>)
        : activeKey === "by-batch" && Array.isArray(data?.summary)
          ? (data.summary as Array<Record<string, unknown>>)
          : null;

  const summaryTitle =
    activeKey === "leak"
      ? "Summary by Reason"
      : activeKey === "consumption-per-unit"
        ? "Line Efficiency & Cost / Unit Summary"
        : activeKey === "by-batch"
          ? "Batch Item Summary"
          : undefined;

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">CA / Owner MIS Pack</h1>
            <p className="text-sm text-slate-500">{REPORT_META[activeKey]?.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canSeePricesAndVendors ? (
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setMetricMode("price")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    effectiveMetricMode === "price"
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Price Based (₹)
                </button>
                <button
                  type="button"
                  onClick={() => setMetricMode("quantity")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    effectiveMetricMode === "quantity"
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Quantity Based (Qty)
                </button>
              </div>
            ) : (
              <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
                Quantity View
              </span>
            )}
            {canExport && (
              <button
                onClick={handleDownloadCSV}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                <Download className="w-4 h-4" />
                Export CSV (Excel)
              </button>
            )}
          </div>
        </div>

        {/* Report Selector Pills */}
        <div className="flex flex-wrap gap-2">
          {visibleReports.map((key) => (
            <button
              key={key}
              onClick={() => setActiveKey(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                activeKey === key
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {REPORT_META[key].title}
            </button>
          ))}
        </div>

        {/* Filters Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-end gap-4">
          {!["valuation", "deadstock", "reorder-status", "missing-prices"].includes(activeKey) && (
            <>
              <div className="flex items-center gap-1.5 pb-1">
                {[
                  {
                    label: "Today",
                    apply: () => {
                      const t = toLocalISODate(new Date());
                      setFromDate(t);
                      setToDate(t);
                    },
                  },
                  {
                    label: "7D",
                    apply: () => {
                      const now = new Date();
                      setFromDate(toLocalISODate(new Date(now.getTime() - 6 * 86400000)));
                      setToDate(toLocalISODate(now));
                    },
                  },
                  {
                    label: "This Month",
                    apply: () => {
                      const now = new Date();
                      const first = new Date(now.getFullYear(), now.getMonth(), 1);
                      setFromDate(toLocalISODate(first));
                      setToDate(toLocalISODate(now));
                      setGranularity("daily");
                    },
                  },
                  {
                    label: "30D",
                    apply: () => {
                      const d = defaultDateRange();
                      setFromDate(d.from);
                      setToDate(d.to);
                    },
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={preset.apply}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">From</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">To</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                />
              </div>
            </>
          )}
          {activeKey === "consumption" && (
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Granularity</label>
              <select
                value={granularity}
                onChange={(e) => setGranularity(e.target.value as "daily" | "monthly")}
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              >
                <option value="daily">Daily</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          )}
          {activeKey === "by-person" && (
            <div className="flex flex-wrap gap-3 items-end">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Person / Thekedar</label>
                <select
                  value={personId}
                  onChange={(e) => setPersonId(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
                >
                  <option value="">All Persons</option>
                  {personsList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}{p.cost_center_name ? ` (${p.cost_center_name})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Item</label>
                <select
                  value={personItemId}
                  onChange={(e) => setPersonItemId(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
                >
                  <option value="">All Items</option>
                  {itemsList.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Timeline</label>
                <select
                  value={granularity}
                  onChange={(e) => setGranularity(e.target.value as "daily" | "monthly")}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
                >
                  <option value="daily">Daily</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            </div>
          )}
          {activeKey === "deadstock" && (
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Idle Days</label>
              <input
                type="number"
                value={deadDays}
                onChange={(e) => setDeadDays(Number(e.target.value) || 60)}
                className="w-24 border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              />
            </div>
          )}
          {activeKey === "by-batch" && (
            <div className="flex flex-wrap gap-2 items-end">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Select Batch</label>
                <select
                  value={batchNo}
                  onChange={(e) => setBatchNo(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                >
                  <option value="">All Batches</option>
                  {batches.map((b) => (
                    <option key={b.batch_no} value={b.batch_no}>
                      {canSeePricesAndVendors
                        ? `${b.batch_no} (₹${b.total_issued_value.toLocaleString("en-IN")} • ${b.total_produced} units)`
                        : `${b.batch_no} (${b.items_count} item(s) • ${b.total_produced} units)`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Or Search Batch</label>
                <input
                  type="text"
                  value={batchNo}
                  onChange={(e) => setBatchNo(e.target.value)}
                  placeholder="e.g. B-20261127-01"
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                />
              </div>
            </div>
          )}
          <button
            onClick={loadReport}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-bold hover:bg-slate-800"
          >
            Refresh
          </button>
        </div>

        {/* Missing Price Honesty Warning */}
        {effectiveMetricMode === "price" && honesty?.has_unpriced_data && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex items-center gap-3 text-amber-900 text-sm font-semibold">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              <strong>Missing-Price Honesty:</strong> {honesty.warning}
            </span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
            {error}
          </div>
        )}

        {/* Top Summary Metrics */}
        {data && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Object.entries(data)
              .filter(([k, v]) => {
                if (typeof v !== "number" && typeof v !== "string") return false;
                if (effectiveMetricMode === "quantity" && PRICE_KEY_RE.test(k)) {
                  return false;
                }
                return true;
              })
              .slice(0, 8)
              .map(([k, v]) => (
                <div key={k} className="bg-white p-3.5 rounded-xl border border-slate-200">
                  <div className="text-[11px] font-bold uppercase text-slate-400">{k.replace(/_/g, " ")}</div>
                  <div className="text-lg font-extrabold text-slate-900 mt-0.5">
                    {typeof v === "number" ? v.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : String(v)}
                  </div>
                </div>
              ))}
          </div>
        )}

        {/* Interactive Report Charts */}
        {!loading && (
          <ReportCharts
            activeKey={activeKey}
            data={data}
            metricMode={effectiveMetricMode}
          />
        )}

        {/* Summary Table (for #1 Leak by reason, #2 Line efficiency, Batch summary) */}
        {!loading && summaryRows && summaryRows.length > 0 && (
          <DataTable
            title={summaryTitle}
            rows={filterRowsByMode(summaryRows, effectiveMetricMode)}
          />
        )}

        {/* Batch Production Output — only for by-batch */}
        {!loading &&
          activeKey === "by-batch" &&
          Array.isArray(data?.output) &&
          (data.output as Array<Record<string, unknown>>).length > 0 && (
            <DataTable
              title="Batch Production Output"
              rows={filterRowsByMode(
                data.output as Array<Record<string, unknown>>,
                effectiveMetricMode,
              )}
            />
          )}

        {/* Primary Detail Table */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm font-semibold text-slate-500">
            Loading report...
          </div>
        ) : (
          <DataTable
            title={summaryRows ? "Detailed Breakdown" : undefined}
            rows={filterRowsByMode(tableRows, effectiveMetricMode)}
          />
        )}
      </div>
    </AppShell>
  );
}