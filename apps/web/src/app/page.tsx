"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { EChartsOption } from "echarts";
import { Boxes, CheckCircle2, Package, TrendingDown } from "lucide-react";
import { hasAnyPerm, hasPerm } from "@mr-store/permissions";
import {
  PERMS,
  type ApprovalRequest,
  type LowStockItem,
} from "@mr-store/shared-types";
import { AppShell } from "../components/AppShell";
import { EChartBox } from "../components/EChartBox";
import { useWebAuth } from "../context/WebAuthContext";

interface ValuationItem {
  godown_name: string;
  category_name?: string;
  qty_on_hand: number;
  value_on_hand: number;
}

interface ValuationSummary {
  total_skus: number;
  total_qty_on_hand: number;
  total_value_on_hand: number;
  items?: ValuationItem[];
}

interface ConsumptionTrendRow {
  period: string;
  net_qty: number;
  qty_issued: number;
  qty_returned: number;
  net_value: number;
  value_issued: number;
  value_returned: number;
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function DashboardPage() {
  const { api, actor, selectedLocation, locale } = useWebAuth();
  const router = useRouter();
  const [valuation, setValuation] = useState<ValuationSummary | null>(null);
  const [consumptionRows, setConsumptionRows] = useState<ConsumptionTrendRow[]>(
    [],
  );
  const [lowStock, setLowStock] = useState<LowStockItem[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<ApprovalRequest[]>(
    [],
  );

  const isPerson = (actor?.role_name ?? "").toLowerCase() === "person";

  useEffect(() => {
    if (isPerson) {
      router.replace("/stock");
    }
  }, [isPerson, router]);

  useEffect(() => {
    if (!actor || isPerson) return;
    let cancelled = false;

    setValuation(null);
    setConsumptionRows([]);
    setLowStock([]);
    setPendingApprovals([]);

    const perms = actor.permissions;
    if (
      hasAnyPerm(perms, [
        PERMS.STORE_CONSUMPTION_VIEW_ALL,
        PERMS.STORE_ITEM_VIEW,
      ])
    ) {
      api
        .getReport<ValuationSummary>("valuation", undefined, selectedLocation)
        .then((res) => {
          if (!cancelled) setValuation(res);
        })
        .catch(() => {});
    }
    if (hasPerm(perms, PERMS.STORE_CONSUMPTION_VIEW_ALL)) {
      api
        .getReport<{ rows: ConsumptionTrendRow[] }>(
          "consumption",
          {
            granularity: "daily",
            from: isoDateDaysAgo(13),
            to: isoDateDaysAgo(0),
          },
          selectedLocation,
        )
        .then((r) => {
          if (!cancelled) setConsumptionRows(r.rows ?? []);
        })
        .catch(() => {
          if (!cancelled) setConsumptionRows([]);
        });
    }
    if (hasAnyPerm(perms, [PERMS.STORE_REORDER_VIEW, PERMS.STORE_ITEM_VIEW])) {
      api
        .listLowStock(selectedLocation)
        .then((res) => {
          if (!cancelled) setLowStock(res);
        })
        .catch(() => {});
    }
    if (
      hasAnyPerm(perms, [
        PERMS.STORE_ISSUE_APPROVE,
        PERMS.STORE_ADJUSTMENT_APPROVE,
        PERMS.STORE_COUNT_APPROVE,
      ])
    ) {
      api
        .listApprovals({ status: "pending", limit: 50 })
        .then((r) => {
          if (cancelled) return;
          const filtered =
            selectedLocation === "ALL"
              ? r.items
              : r.items.filter(
                  (a) => String(a.godown_id) === String(selectedLocation),
                );
          setPendingApprovals(filtered);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [actor, api, isPerson, selectedLocation]);

  const stockQtyPieOption = useMemo<EChartsOption | null>(() => {
    const items = valuation?.items ?? [];
    if (items.length === 0) return null;
    const map = new Map<string, number>();
    for (const it of items) {
      const key =
        selectedLocation === "ALL"
          ? it.godown_name
          : it.category_name || "Uncategorized";
      map.set(key, (map.get(key) ?? 0) + (it.qty_on_hand || 0));
    }
    const data = Array.from(map.entries())
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }));

    if (data.length === 0) return null;
    return {
      tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)" },
      legend: { bottom: 0, type: "scroll" },
      series: [
        {
          type: "pie",
          radius: ["45%", "72%"],
          center: ["50%", "44%"],
          label: { show: false },
          data,
        },
      ],
    };
  }, [valuation, selectedLocation]);

  const trendOption = useMemo<EChartsOption | null>(() => {
    if (consumptionRows.length > 0) {
      const byDay = new Map<string, number>();
      for (const r of consumptionRows) {
        byDay.set(r.period, (byDay.get(r.period) ?? 0) + (r.net_qty || 0));
      }
      const days = Array.from(byDay.keys()).sort();
      return {
        tooltip: { trigger: "axis" },
        grid: { left: 56, right: 16, top: 20, bottom: 28 },
        xAxis: { type: "category", data: days },
        yAxis: { type: "value" },
        series: [
          {
            name: "Net Consumption (Qty)",
            type: "line",
            smooth: true,
            areaStyle: { opacity: 0.2 },
            itemStyle: { color: "#2563eb" },
            data: days.map((d) => Number((byDay.get(d) ?? 0).toFixed(2))),
          },
        ],
      };
    }

    if (lowStock.length > 0) {
      const top = lowStock.slice(0, 8);
      return {
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        grid: { left: 120, right: 20, top: 16, bottom: 24 },
        xAxis: { type: "value" },
        yAxis: {
          type: "category",
          inverse: true,
          data: top.map((l) => l.item_name),
        },
        series: [
          {
            name: "Deficit",
            type: "bar",
            itemStyle: { color: "#dc2626", borderRadius: [0, 6, 6, 0] },
            data: top.map((l) => l.deficit),
          },
        ],
      };
    }
    return null;
  }, [consumptionRows, lowStock]);

  if (isPerson) {
    return (
      <AppShell>
        <div className="p-6 text-sm text-slate-500">
          Redirecting to My Ledger...
        </div>
      </AppShell>
    );
  }

  const canRemoveZeroStock = hasAnyPerm(actor?.permissions, [
    PERMS.STORE_REORDER_MANAGE,
    PERMS.STORE_ADJUSTMENT_CREATE,
  ]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              {locale === "hi"
                ? "फ़ैक्टरी स्टोर डैशबोर्ड"
                : "Factory Store Overview"}
            </h1>
            <p className="text-sm text-slate-500">
              {locale === "hi"
                ? "स्टॉक मात्रा, कम सामान और पेंडिंग मंज़ूरी एक नज़र में"
                : "Live stock quantities, reorder alerts, and approval exceptions"}
            </p>
          </div>
          <Link
            href="/reports"
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
          >
            {locale === "hi"
              ? "सभी 10 CA रिपोर्ट्स देखें →"
              : "Open 10-Report CA MIS →"}
          </Link>
        </div>

        {/* KPI Cards (Quantities) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
              <span>
                {locale === "hi" ? "कुल स्टॉक मात्रा" : "Total Stock Quantity"}
              </span>
              <Boxes className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-2">
              {(valuation?.total_qty_on_hand ?? 0).toLocaleString("en-IN", {
                maximumFractionDigits: 2,
              })}
            </div>
            <Link
              href="/stock"
              className="text-xs text-blue-600 font-semibold mt-1 inline-block"
            >
              View stock balances →
            </Link>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
              <span>
                {locale === "hi" ? "सक्रिय आइटम (SKUs)" : "Active Stocked SKUs"}
              </span>
              <Package className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-2">
              {valuation?.total_skus ?? 0}
            </div>
            <Link
              href="/catalog"
              className="text-xs text-blue-600 font-semibold mt-1 inline-block"
            >
              Open catalog →
            </Link>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
              <span>
                {locale === "hi"
                  ? "कम स्टॉक (ऑर्डर करें)"
                  : "Low Stock Alerts"}
              </span>
              <TrendingDown className="w-4 h-4 text-red-600" />
            </div>
            <div className="text-2xl font-extrabold text-red-600 mt-2">
              {lowStock.length}
            </div>
            <Link
              href="/stock"
              className="text-xs text-blue-600 font-semibold mt-1 inline-block"
            >
              View items to reorder →
            </Link>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
              <span>
                {locale === "hi" ? "पेंडिंग मंज़ूरी" : "Pending Approvals"}
              </span>
              <CheckCircle2 className="w-4 h-4 text-teal-600" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-2">
              {pendingApprovals.length}
            </div>
            <Link
              href="/approvals"
              className="text-xs text-blue-600 font-semibold mt-1 inline-block"
            >
              Review inbox →
            </Link>
          </div>
        </div>

        {/* Live ECharts Row */}
        {(stockQtyPieOption || trendOption) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {stockQtyPieOption && (
              <EChartBox
                title={
                  selectedLocation === "ALL"
                    ? locale === "hi"
                      ? "गोदाम के अनुसार स्टॉक मात्रा"
                      : "Stock Quantity by Godown"
                    : locale === "hi"
                      ? "श्रेणी के अनुसार स्टॉक मात्रा"
                      : "Stock Quantity by Category"
                }
                option={stockQtyPieOption}
                height={280}
              />
            )}
            {trendOption && (
              <EChartBox
                title={
                  consumptionRows.length > 0
                    ? locale === "hi"
                      ? "पिछले 14 दिनों की खपत (मात्रा)"
                      : "14-Day Consumption Trend (Qty)"
                    : locale === "hi"
                      ? "कम स्टॉक की कमी"
                      : "Top Low-Stock Deficits"
                }
                option={trendOption}
                height={280}
              />
            )}
          </div>
        )}

        {/* Two-column lists */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 mb-3">
              {locale === "hi"
                ? "तुरंत ऑर्डर करें (कम स्टॉक)"
                : "Immediate Reorder List"}
            </h2>
            {lowStock.length === 0 ? (
              <p className="text-sm text-slate-500">
                All items are above reorder level.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {lowStock.slice(0, 8).map((l) => (
                  <div
                    key={`${l.godown_id}-${l.item_id}`}
                    className="py-2.5 flex items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <div className="font-bold text-slate-800">
                        {l.item_name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {l.godown_name} • Reorder at {l.reorder_point}{" "}
                        {l.base_uom}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold text-xs">
                        {l.qty_on_hand} {l.base_uom} left
                      </span>
                      {l.qty_on_hand === 0 && canRemoveZeroStock && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (
                              !confirm(
                                `Remove ${l.item_name} from ${l.godown_name}? (Allowed only when 0 in stock)`,
                              )
                            ) {
                              return;
                            }
                            await api.removeGodownItem(l.item_id, l.godown_id);
                            setLowStock((prev) =>
                              prev.filter(
                                (x) =>
                                  !(
                                    x.godown_id === l.godown_id &&
                                    x.item_id === l.item_id
                                  ),
                              ),
                            );
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 mb-3">
              {locale === "hi"
                ? "मंज़ूरी का इंतज़ार"
                : "Pending Manager Sign-off"}
            </h2>
            {pendingApprovals.length === 0 ? (
              <p className="text-sm text-slate-500">No pending approvals.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingApprovals.slice(0, 8).map((a) => (
                  <div
                    key={a.id}
                    className="py-2.5 flex items-center justify-between text-sm"
                  >
                    <div>
                      <div className="font-bold text-slate-800 capitalize">
                        {a.request_type.replace("_", " ")} —{" "}
                        {a.item_name ?? "Stock Take"}
                      </div>
                      <div className="text-xs text-slate-500">
                        By {a.requested_by_name} • {a.godown_name}
                      </div>
                    </div>
                    <Link
                      href="/approvals"
                      className="px-3 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs"
                    >
                      Review
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}