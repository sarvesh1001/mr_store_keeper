"use client";

import React, { useMemo } from "react";
import type { EChartsOption } from "echarts";
import type { ReportKey } from "@mr-store/permissions";
import { EChartBox } from "./EChartBox";

export type ReportMetricMode = "price" | "quantity";

interface ChartCardSpec {
  title: string;
  subtitle?: string;
  option: EChartsOption;
  height?: number;
}

const num = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? v : 0;

function pickNum(row: Record<string, unknown>, keys: string[]): number {
  for (const k of keys) {
    const v = row[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return 0;
}

const inr = (v: number): string =>
  `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const toolboxPng = (filename: string): EChartsOption["toolbox"] => ({
  right: 8,
  top: 0,
  feature: {
    saveAsImage: {
      title: "Save PNG",
      name: filename,
      pixelRatio: 2,
    },
  },
});

function truncateLabel(s: string, max = 22): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function buildChartsForReport(
  activeKey: ReportKey,
  data: Record<string, unknown> | null,
  metricMode: ReportMetricMode,
): ChartCardSpec[] {
  if (!data) return [];

  const isQtyMode = metricMode === "quantity";

  const items = Array.isArray(data.items)
    ? (data.items as Array<Record<string, unknown>>)
    : [];
  const rows = Array.isArray(data.rows)
    ? (data.rows as Array<Record<string, unknown>>)
    : [];

  switch (activeKey) {
    // #1 Leak & Shrinkage
    case "leak": {
      const byReason = Array.isArray(data.by_reason)
        ? (data.by_reason as Array<Record<string, unknown>>)
        : [];
      const out: ChartCardSpec[] = [];

      if (byReason.length > 0) {
        const lossKeys = isQtyMode
          ? ["loss_qty", "shortage_qty", "variance_qty", "qty"]
          : ["loss_value"];
        const gainKeys = isQtyMode
          ? ["gain_qty", "excess_qty", "surplus_qty"]
          : ["gain_value"];

        out.push({
          title: isQtyMode
            ? "Loss vs Gain by Reason (Qty)"
            : "Loss vs Gain by Reason (₹)",
          option: {
            toolbox: toolboxPng("leak-by-reason"),
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
            legend: { bottom: 0 },
            grid: { left: 56, right: 16, top: 36, bottom: 44 },
            xAxis: {
              type: "category",
              data: byReason.map((r) => String(r.reason_code ?? "unknown")),
            },
            yAxis: {
              type: "value",
              axisLabel: { formatter: isQtyMode ? "{value}" : "₹{value}" },
            },
            series: [
              {
                name: isQtyMode ? "Loss Qty" : "Loss Value",
                type: "bar",
                itemStyle: { color: "#ef4444", borderRadius: [6, 6, 0, 0] },
                data: byReason.map((r) => Math.abs(pickNum(r, lossKeys))),
              },
              {
                name: isQtyMode ? "Gain Qty" : "Gain Value",
                type: "bar",
                itemStyle: { color: "#10b981", borderRadius: [6, 6, 0, 0] },
                data: byReason.map((r) => Math.abs(pickNum(r, gainKeys))),
              },
            ],
          },
        });
      }

      const itemLossKeys = isQtyMode
        ? ["loss_qty", "shortage_qty", "variance_qty", "qty"]
        : ["loss_value"];
      const topLoss = items
        .filter((r) => Math.abs(pickNum(r, itemLossKeys)) > 0)
        .slice(0, 10);
      if (topLoss.length > 0) {
        out.push({
          title: isQtyMode
            ? "Top Shrinkage Items (Qty)"
            : "Top Shrinkage Items (₹)",
          option: {
            toolbox: toolboxPng("leak-top-items"),
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
            grid: { left: 130, right: 24, top: 32, bottom: 24 },
            xAxis: {
              type: "value",
              axisLabel: { formatter: isQtyMode ? "{value}" : "₹{value}" },
            },
            yAxis: {
              type: "category",
              inverse: true,
              data: topLoss.map((r) =>
                truncateLabel(
                  `${String(r.item_name ?? "")} (${String(r.godown_name ?? "")})`,
                ),
              ),
            },
            series: [
              {
                name: isQtyMode ? "Loss Qty" : "Loss Value",
                type: "bar",
                itemStyle: { color: "#dc2626", borderRadius: [0, 6, 6, 0] },
                data: topLoss.map((r) => Math.abs(pickNum(r, itemLossKeys))),
              },
            ],
          },
        });
      }
      return out;
    }

    // #2 Consumption Per Unit Produced
    case "consumption-per-unit": {
      const lines = Array.isArray(data.lines)
        ? (data.lines as Array<Record<string, unknown>>)
        : [];
      if (lines.length === 0) return [];

      if (isQtyMode) {
        const out: ChartCardSpec[] = [
          {
            title: "Line Output: Produced vs Rejected (Qty)",
            option: {
              toolbox: toolboxPng("consumption-per-unit-qty"),
              tooltip: { trigger: "axis" },
              legend: { bottom: 0 },
              grid: { left: 56, right: 24, top: 36, bottom: 44 },
              xAxis: {
                type: "category",
                data: lines.map((l) => String(l.line_name ?? "")),
              },
              yAxis: { type: "value", name: "Units" },
              series: [
                {
                  name: "Produced",
                  type: "bar",
                  itemStyle: { color: "#2563eb", borderRadius: [4, 4, 0, 0] },
                  data: lines.map((l) => num(l.total_produced)),
                },
                {
                  name: "Rejected",
                  type: "bar",
                  itemStyle: { color: "#f59e0b", borderRadius: [4, 4, 0, 0] },
                  data: lines.map((l) => num(l.total_rejected)),
                },
              ],
            },
          },
        ];

        const qtyPie = lines
          .map((l) => ({
            name: String(l.line_name ?? ""),
            value: pickNum(l, [
              "total_consumed_qty",
              "consumed_qty",
              "total_produced",
            ]),
          }))
          .filter((d) => d.value > 0);
        if (qtyPie.length > 0) {
          out.push({
            title: "Production Share by Line (Units)",
            option: {
              toolbox: toolboxPng("line-output-share"),
              tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)" },
              legend: { bottom: 0 },
              series: [
                {
                  name: "Units",
                  type: "pie",
                  radius: ["42%", "70%"],
                  center: ["50%", "45%"],
                  data: qtyPie,
                },
              ],
            },
          });
        }
        return out;
      }

      return [
        {
          title: "Line Output vs Cost / Unit Produced",
          subtitle: "Bars: Produced & Rejected units • Line: Cost per unit (₹)",
          option: {
            toolbox: toolboxPng("consumption-per-unit"),
            tooltip: { trigger: "axis" },
            legend: { bottom: 0 },
            grid: { left: 56, right: 64, top: 36, bottom: 44 },
            xAxis: {
              type: "category",
              data: lines.map((l) => String(l.line_name ?? "")),
            },
            yAxis: [
              { type: "value", name: "Units" },
              {
                type: "value",
                name: "₹ / Unit",
                axisLabel: { formatter: "₹{value}" },
              },
            ],
            series: [
              {
                name: "Produced",
                type: "bar",
                itemStyle: { color: "#2563eb", borderRadius: [4, 4, 0, 0] },
                data: lines.map((l) => num(l.total_produced)),
              },
              {
                name: "Rejected",
                type: "bar",
                itemStyle: { color: "#f59e0b", borderRadius: [4, 4, 0, 0] },
                data: lines.map((l) => num(l.total_rejected)),
              },
              {
                name: "Cost / Unit (₹)",
                type: "line",
                yAxisIndex: 1,
                smooth: true,
                itemStyle: { color: "#7c3aed" },
                data: lines.map((l) => num(l.cost_per_unit_produced)),
              },
            ],
          },
        },
        {
          title: "Material Consumed by Line (₹)",
          option: {
            toolbox: toolboxPng("line-material-cost"),
            tooltip: { trigger: "item", formatter: "{b}: ₹{c} ({d}%)" },
            legend: { bottom: 0 },
            series: [
              {
                name: "Consumed Value",
                type: "pie",
                radius: ["42%", "70%"],
                center: ["50%", "45%"],
                data: lines
                  .filter((l) => num(l.total_consumed_value) > 0)
                  .map((l) => ({
                    name: String(l.line_name ?? ""),
                    value: num(l.total_consumed_value),
                  })),
              },
            ],
          },
        },
      ];
    }

    // #3 Stock Valuation / Stock Quantity
    case "valuation": {
      if (items.length === 0) return [];
      const metricKeys = isQtyMode
        ? ["qty_on_hand", "quantity", "qty"]
        : ["value_on_hand"];
      const top10 = items
        .filter((r) => pickNum(r, metricKeys) > 0)
        .slice(0, 10);

      const byCat = new Map<string, number>();
      for (const r of items) {
        const key = String(r.category_name ?? "Uncategorized");
        byCat.set(key, (byCat.get(key) ?? 0) + pickNum(r, metricKeys));
      }
      const catData = Array.from(byCat.entries())
        .filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1]);

      const out: ChartCardSpec[] = [];
      if (top10.length > 0) {
        out.push({
          title: isQtyMode
            ? "Top 10 Items by Stock Quantity"
            : "Top 10 Items by Stock Value (₹)",
          option: {
            toolbox: toolboxPng("valuation-top-items"),
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
            grid: { left: 140, right: 24, top: 32, bottom: 24 },
            xAxis: {
              type: "value",
              axisLabel: { formatter: isQtyMode ? "{value}" : "₹{value}" },
            },
            yAxis: {
              type: "category",
              inverse: true,
              data: top10.map((r) =>
                truncateLabel(
                  `${String(r.item_name ?? "")} (${String(r.godown_name ?? "")})`,
                ),
              ),
            },
            series: [
              {
                name: isQtyMode ? "Qty On Hand" : "Value On Hand",
                type: "bar",
                itemStyle: { color: "#059669", borderRadius: [0, 6, 6, 0] },
                data: top10.map((r) => pickNum(r, metricKeys)),
              },
            ],
          },
        });
      }
      if (catData.length > 0) {
        out.push({
          title: isQtyMode
            ? "Stock Quantity Share by Category"
            : "Stock Value Share by Category",
          option: {
            toolbox: toolboxPng("valuation-by-category"),
            tooltip: {
              trigger: "item",
              formatter: isQtyMode ? "{b}: {c} ({d}%)" : "{b}: ₹{c} ({d}%)",
            },
            legend: { bottom: 0, type: "scroll" },
            series: [
              {
                name: isQtyMode ? "Category Qty" : "Category Value",
                type: "pie",
                radius: ["45%", "72%"],
                center: ["50%", "44%"],
                label: { show: false },
                data: catData.map(([name, value]) => ({ name, value })),
              },
            ],
          },
        });
      }
      return out;
    }

    // #4 Daily / Monthly Consumption
    case "consumption": {
      if (rows.length === 0) return [];
      const issuedKeys = isQtyMode
        ? ["qty_issued", "issued_qty"]
        : ["value_issued"];
      const returnedKeys = isQtyMode
        ? ["qty_returned", "returned_qty"]
        : ["value_returned"];
      const netKeys = isQtyMode ? ["net_qty", "qty_net"] : ["net_value"];

      const byPeriod = new Map<
        string,
        { issued: number; returned: number; net: number }
      >();
      for (const r of rows) {
        const p = String(r.period ?? "");
        const cur = byPeriod.get(p) ?? { issued: 0, returned: 0, net: 0 };
        cur.issued += pickNum(r, issuedKeys);
        cur.returned += pickNum(r, returnedKeys);
        cur.net += pickNum(r, netKeys);
        byPeriod.set(p, cur);
      }
      const periods = Array.from(byPeriod.keys()).sort();
      const byItem = new Map<string, number>();
      for (const r of rows) {
        const name = String(r.item_name ?? "");
        byItem.set(name, (byItem.get(name) ?? 0) + pickNum(r, netKeys));
      }
      const topItems = Array.from(byItem.entries())
        .filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);

      return [
        {
          title: isQtyMode
            ? "Consumption Quantity Over Time"
            : "Consumption Value Over Time (₹)",
          option: {
            toolbox: toolboxPng("consumption-trend"),
            tooltip: { trigger: "axis" },
            legend: { bottom: periods.length > 12 ? 32 : 0 },
            grid: {
              left: 60,
              right: 20,
              top: 36,
              bottom: periods.length > 12 ? 72 : 44,
            },
            dataZoom:
              periods.length > 12
                ? [{ type: "slider", bottom: 4 }]
                : undefined,
            xAxis: { type: "category", data: periods },
            yAxis: {
              type: "value",
              axisLabel: { formatter: isQtyMode ? "{value}" : "₹{value}" },
            },
            series: [
              {
                name: isQtyMode ? "Net Qty" : "Net Value",
                type: "line",
                smooth: true,
                areaStyle: { opacity: 0.18 },
                itemStyle: { color: "#2563eb" },
                data: periods.map((p) =>
                  Number((byPeriod.get(p)?.net ?? 0).toFixed(2)),
                ),
              },
              {
                name: isQtyMode ? "Issued Qty" : "Issued Value",
                type: "line",
                smooth: true,
                itemStyle: { color: "#0ea5e9" },
                data: periods.map((p) =>
                  Number((byPeriod.get(p)?.issued ?? 0).toFixed(2)),
                ),
              },
              {
                name: isQtyMode ? "Returned Qty" : "Returned Value",
                type: "line",
                smooth: true,
                itemStyle: { color: "#10b981" },
                data: periods.map((p) =>
                  Number((byPeriod.get(p)?.returned ?? 0).toFixed(2)),
                ),
              },
            ],
          },
        },
        ...(topItems.length > 0
          ? [
              {
                title: isQtyMode
                  ? "Top Consumed Items (Qty)"
                  : "Top Consumed Items (₹)",
                option: {
                  toolbox: toolboxPng("consumption-top-items"),
                  tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
                  grid: { left: 130, right: 20, top: 32, bottom: 24 },
                  xAxis: {
                    type: "value",
                    axisLabel: {
                      formatter: isQtyMode ? "{value}" : "₹{value}",
                    },
                  },
                  yAxis: {
                    type: "category",
                    inverse: true,
                    data: topItems.map(([n]) => truncateLabel(n)),
                  },
                  series: [
                    {
                      name: isQtyMode ? "Net Qty" : "Net Value",
                      type: "bar",
                      itemStyle: {
                        color: "#4f46e5",
                        borderRadius: [0, 6, 6, 0],
                      },
                      data: topItems.map(([, v]) => Number(v.toFixed(2))),
                    },
                  ],
                },
              } as ChartCardSpec,
            ]
          : []),
      ];
    }

    // #5 Dead Stock
    case "deadstock": {
      const top = items.slice(0, 12);
      if (top.length === 0) return [];
      return [
        {
          title: isQtyMode
            ? "Dead Stock Quantity & Idle Days"
            : "Dead Stock Capital Locked (₹) & Idle Days",
          option: {
            toolbox: toolboxPng("deadstock"),
            tooltip: { trigger: "axis" },
            legend: { bottom: 0 },
            grid: { left: 60, right: 56, top: 36, bottom: 56 },
            xAxis: {
              type: "category",
              axisLabel: { rotate: 22 },
              data: top.map((r) => truncateLabel(String(r.item_name ?? ""), 16)),
            },
            yAxis: [
              {
                type: "value",
                name: isQtyMode ? "Qty" : "Value (₹)",
                axisLabel: { formatter: isQtyMode ? "{value}" : "₹{value}" },
              },
              { type: "value", name: "Days Idle" },
            ],
            series: [
              {
                name: isQtyMode ? "Qty On Hand" : "Locked Value (₹)",
                type: "bar",
                itemStyle: { color: "#dc2626", borderRadius: [6, 6, 0, 0] },
                data: top.map((r) =>
                  isQtyMode
                    ? pickNum(r, ["qty_on_hand", "quantity"])
                    : num(r.value_on_hand),
                ),
              },
              {
                name: "Days Idle",
                type: "line",
                yAxisIndex: 1,
                itemStyle: { color: "#f59e0b" },
                data: top.map((r) => num(r.days_since_last_issue)),
              },
            ],
          },
        },
      ];
    }

    // #6 ABC / Pareto Consumption
    case "abc-consumption": {
      const top = items.slice(0, 15);
      if (top.length === 0) return [];
      const useQty = isQtyMode || String(data.basis ?? "value") === "qty";
      return [
        {
          title: `ABC Pareto Curve (${useQty ? "Quantity" : "Value"})`,
          subtitle:
            "Blue = Class A (top 80%) • Amber = Class B (15%) • Slate = Class C (5%)",
          option: {
            toolbox: toolboxPng("abc-pareto"),
            tooltip: { trigger: "axis" },
            legend: { bottom: 0 },
            grid: { left: 60, right: 56, top: 36, bottom: 56 },
            xAxis: {
              type: "category",
              axisLabel: { rotate: 22 },
              data: top.map((r) => truncateLabel(String(r.item_name ?? ""), 15)),
            },
            yAxis: [
              {
                type: "value",
                name: useQty ? "Qty" : "₹",
                axisLabel: { formatter: useQty ? "{value}" : "₹{value}" },
              },
              {
                type: "value",
                name: "Cum %",
                min: 0,
                max: 100,
                axisLabel: { formatter: "{value}%" },
              },
            ],
            series: [
              {
                name: useQty ? "Net Qty" : "Net Value",
                type: "bar",
                data: top.map((r) => {
                  const cls = String(r.abc_class ?? "C");
                  return {
                    value: useQty ? num(r.net_qty) : num(r.net_value),
                    itemStyle: {
                      color:
                        cls === "A"
                          ? "#2563eb"
                          : cls === "B"
                            ? "#f59e0b"
                            : "#94a3b8",
                      borderRadius: [6, 6, 0, 0],
                    },
                  };
                }),
              },
              {
                name: "Cumulative %",
                type: "line",
                yAxisIndex: 1,
                smooth: true,
                itemStyle: { color: "#dc2626" },
                data: top.map((r) => num(r.cumulative_pct)),
              },
            ],
          },
        },
      ];
    }

    // #7 Stock Movement (CA)
    case "stock-movement": {
      const top = items.slice(0, 10);
      if (top.length === 0) return [];
      return [
        {
          title: isQtyMode
            ? "Opening vs Receipts vs Issues vs Closing (Qty)"
            : "Opening vs Receipts vs Issues vs Closing (₹)",
          option: {
            toolbox: toolboxPng("stock-movement"),
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
            legend: { bottom: 0 },
            grid: { left: 60, right: 20, top: 36, bottom: 56 },
            xAxis: {
              type: "category",
              axisLabel: { rotate: 20 },
              data: top.map((r) => truncateLabel(String(r.item_name ?? ""), 16)),
            },
            yAxis: {
              type: "value",
              axisLabel: { formatter: isQtyMode ? "{value}" : "₹{value}" },
            },
            series: [
              {
                name: "Opening",
                type: "bar",
                itemStyle: { color: "#64748b" },
                data: top.map((r) =>
                  isQtyMode
                    ? pickNum(r, ["opening_qty", "opening"])
                    : num(r.opening_value),
                ),
              },
              {
                name: "Receipts",
                type: "bar",
                itemStyle: { color: "#10b981" },
                data: top.map((r) =>
                  isQtyMode
                    ? pickNum(r, ["receipt_qty", "receipts_qty", "receipts"])
                    : num(r.receipt_value),
                ),
              },
              {
                name: "Issues",
                type: "bar",
                itemStyle: { color: "#f59e0b" },
                data: top.map((r) =>
                  isQtyMode
                    ? pickNum(r, ["issue_qty", "issues_qty", "issues"])
                    : num(r.issue_value),
                ),
              },
              {
                name: "Closing",
                type: "bar",
                itemStyle: { color: "#2563eb" },
                data: top.map((r) =>
                  isQtyMode
                    ? pickNum(r, ["closing_qty", "closing"])
                    : num(r.closing_value),
                ),
              },
            ],
          },
        },
      ];
    }

    // #8 Vendor Comparison
    case "vendor-comparison": {
      if (isQtyMode) {
        const qtyItems = items
          .filter((r) => pickNum(r, ["total_qty", "qty_received", "receipt_count"]) > 0)
          .slice(0, 12);
        if (qtyItems.length === 0) return [];
        return [
          {
            title: "Vendor Supplied Quantity — Green = Preferred",
            option: {
              toolbox: toolboxPng("vendor-comparison-qty"),
              tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
              grid: { left: 150, right: 24, top: 32, bottom: 24 },
              xAxis: { type: "value" },
              yAxis: {
                type: "category",
                inverse: true,
                data: qtyItems.map((r) =>
                  truncateLabel(
                    `${String(r.item_name ?? "")} • ${String(r.vendor_name ?? "")}`,
                  ),
                ),
              },
              series: [
                {
                  name: "Supplied Qty",
                  type: "bar",
                  data: qtyItems.map((r) => ({
                    value: pickNum(r, ["total_qty", "qty_received", "receipt_count"]),
                    itemStyle: {
                      color: r.is_preferred ? "#059669" : "#f59e0b",
                      borderRadius: [0, 6, 6, 0],
                    },
                  })),
                },
              ],
            },
          },
        ];
      }

      const top = items.filter((r) => num(r.avg_rate) > 0).slice(0, 12);
      if (top.length === 0) return [];
      return [
        {
          title: "Vendor Average Rate (₹) — Green = Preferred",
          option: {
            toolbox: toolboxPng("vendor-comparison"),
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
            grid: { left: 150, right: 24, top: 32, bottom: 24 },
            xAxis: { type: "value", axisLabel: { formatter: "₹{value}" } },
            yAxis: {
              type: "category",
              inverse: true,
              data: top.map((r) =>
                truncateLabel(
                  `${String(r.item_name ?? "")} • ${String(r.vendor_name ?? "")}`,
                ),
              ),
            },
            series: [
              {
                name: "Avg Rate",
                type: "bar",
                data: top.map((r) => ({
                  value: num(r.avg_rate),
                  itemStyle: {
                    color: r.is_preferred ? "#059669" : "#f59e0b",
                    borderRadius: [0, 6, 6, 0],
                  },
                })),
              },
            ],
          },
        },
      ];
    }

    // #9 Reorder & Stock-Out Risk
    case "reorder-status": {
      if (items.length === 0) return [];
      const counts = new Map<string, number>();
      for (const r of items) {
        const s = String(r.risk_status ?? "healthy");
        counts.set(s, (counts.get(s) ?? 0) + 1);
      }
      const riskColors: Record<string, string> = {
        out_of_stock: "#dc2626",
        below_reorder: "#f59e0b",
        stockout_before_lead_time: "#f97316",
        healthy: "#10b981",
      };
      const urgent = items
        .filter((r) => num(r.deficit) > 0 || num(r.suggested_order_qty) > 0)
        .slice(0, 10);

      return [
        {
          title: "Stock Health Distribution",
          option: {
            toolbox: toolboxPng("reorder-health"),
            tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)" },
            legend: { bottom: 0 },
            series: [
              {
                type: "pie",
                radius: ["45%", "72%"],
                center: ["50%", "44%"],
                data: Array.from(counts.entries()).map(([name, value]) => ({
                  name: name.replace(/_/g, " "),
                  value,
                  itemStyle: { color: riskColors[name] ?? "#64748b" },
                })),
              },
            ],
          },
        },
        ...(urgent.length > 0
          ? [
              {
                title: isQtyMode
                  ? "Top Reorder Deficits (Qty Needed)"
                  : "Top Reorder Deficits (Est. Value ₹)",
                option: {
                  toolbox: toolboxPng("reorder-deficits"),
                  tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
                  grid: { left: 130, right: 24, top: 32, bottom: 24 },
                  xAxis: {
                    type: "value",
                    axisLabel: {
                      formatter: isQtyMode ? "{value}" : "₹{value}",
                    },
                  },
                  yAxis: {
                    type: "category",
                    inverse: true,
                    data: urgent.map((r) =>
                      truncateLabel(
                        `${String(r.item_name ?? "")} (${String(r.godown_name ?? "")})`,
                      ),
                    ),
                  },
                  series: [
                    {
                      name: isQtyMode
                        ? "Suggested Order Qty"
                        : "Est. Order Value",
                      type: "bar",
                      itemStyle: { color: "#ea580c", borderRadius: [0, 6, 6, 0] },
                      data: urgent.map((r) =>
                        isQtyMode
                          ? num(r.suggested_order_qty)
                          : pickNum(r, [
                              "estimated_order_cost",
                              "suggested_order_value",
                              "suggested_order_qty",
                            ]),
                      ),
                    },
                  ],
                },
              } as ChartCardSpec,
            ]
          : []),
      ];
    }

    // #10 Approvals Audit
    case "approvals": {
      if (items.length === 0) return [];
      const byStatus = [
        {
          name: "Pending",
          value: num(data.pending_count),
          itemStyle: { color: "#f59e0b" },
        },
        {
          name: "Approved",
          value: num(data.approved_count),
          itemStyle: { color: "#10b981" },
        },
        {
          name: "Rejected",
          value: num(data.rejected_count),
          itemStyle: { color: "#ef4444" },
        },
        {
          name: "Cancelled",
          value: num(data.cancelled_count),
          itemStyle: { color: "#94a3b8" },
        },
      ].filter((d) => d.value > 0);

      return [
        {
          title: "Approvals Status Breakdown",
          option: {
            toolbox: toolboxPng("approvals-status"),
            tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)" },
            legend: { bottom: 0 },
            series: [
              {
                type: "pie",
                radius: ["45%", "72%"],
                center: ["50%", "44%"],
                data: byStatus,
              },
            ],
          },
        },
      ];
    }

    // By Person (Item breakdown + Daily/Monthly trend)
    case "by-person": {
      const timeline = Array.isArray(data.timeline)
        ? (data.timeline as Array<Record<string, unknown>>)
        : [];
      const out: ChartCardSpec[] = [];

      if (items.length > 0) {
        const distinctPersons = new Set(
          items.map((r) => String(r.person_id ?? "")),
        );
        const singlePerson = distinctPersons.size === 1;

        if (singlePerson) {
          const personTitle = String(items[0]?.person_name ?? "Person");

          // Merge duplicate rows for the same item (e.g. +24 issued and -5 returned => 19 net)
          const mergedByItem = new Map<
            string,
            {
              item_name: string;
              base_uom: string;
              net_qty: number;
              net_value: number;
            }
          >();

          for (const r of items) {
            const key = String(r.item_id ?? r.item_name ?? "");
            const prev = mergedByItem.get(key) ?? {
              item_name: String(r.item_name ?? ""),
              base_uom: String(r.base_uom ?? ""),
              net_qty: 0,
              net_value: 0,
            };
            prev.net_qty += num(r.net_qty);
            prev.net_value += num(r.net_value);
            mergedByItem.set(key, prev);
          }

          const topItems = Array.from(mergedByItem.values())
            .map((r) => ({
              ...r,
              metric: Math.max(0, isQtyMode ? r.net_qty : r.net_value),
            }))
            .filter((r) => r.metric > 0)
            .sort((a, b) => b.metric - a.metric)
            .slice(0, 12);

          if (topItems.length > 0) {
            out.push({
              title: isQtyMode
                ? `${personTitle} — Item-wise Usage (Qty)`
                : `${personTitle} — Item-wise Usage (₹ & Qty)`,
              option: {
                toolbox: toolboxPng("person-items"),
                tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
                grid: { left: 140, right: 24, top: 32, bottom: 24 },
                xAxis: {
                  type: "value",
                  min: 0,
                  axisLabel: { formatter: isQtyMode ? "{value}" : "₹{value}" },
                },
                yAxis: {
                  type: "category",
                  inverse: true,
                  data: topItems.map((r) =>
                    truncateLabel(
                      `${r.item_name} (${Number(r.net_qty.toFixed(2))} ${r.base_uom})`,
                    ),
                  ),
                },
                series: [
                  {
                    name: isQtyMode ? "Net Qty" : "Net Value (₹)",
                    type: "bar",
                    itemStyle: { color: "#0d9488", borderRadius: [0, 6, 6, 0] },
                    data: topItems.map((r) => Number(r.metric.toFixed(2))),
                  },
                ],
              },
            });
          }
        } else {
          const byPerson = new Map<string, number>();
          for (const r of items) {
            const p = String(r.person_name ?? "Unknown");
            const val = isQtyMode
              ? num(r.net_qty)
              : num(r.net_value) > 0
                ? num(r.net_value)
                : num(r.net_qty);
            byPerson.set(p, (byPerson.get(p) ?? 0) + val);
          }
          const top = Array.from(byPerson.entries())
            .map(([n, v]) => [n, Math.max(0, v)] as const)
            .filter(([, v]) => v > 0)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 12);
          if (top.length > 0) {
            out.push({
              title: isQtyMode
                ? "Consumption by Team Member / Thekedar (Qty)"
                : "Consumption by Team Member / Thekedar (₹)",
              option: {
                toolbox: toolboxPng("by-person"),
                tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
                grid: { left: 130, right: 24, top: 32, bottom: 24 },
                xAxis: {
                  type: "value",
                  min: 0,
                  axisLabel: { formatter: isQtyMode ? "{value}" : "₹{value}" },
                },
                yAxis: {
                  type: "category",
                  inverse: true,
                  data: top.map(([n]) => truncateLabel(n)),
                },
                series: [
                  {
                    name: isQtyMode ? "Total Qty" : "Total Usage (₹)",
                    type: "bar",
                    itemStyle: { color: "#0d9488", borderRadius: [0, 6, 6, 0] },
                    data: top.map(([, v]) => Number(v.toFixed(2))),
                  },
                ],
              },
            });
          }
        }
      }

      if (timeline.length > 0) {
        out.push({
          title: `Usage Trend (${String(data.granularity ?? "daily").toUpperCase()}) in ${isQtyMode ? "Qty" : "₹"}`,
          option: {
            toolbox: toolboxPng("person-timeline"),
            tooltip: { trigger: "axis" },
            grid: { left: 60, right: 20, top: 32, bottom: 28 },
            xAxis: {
              type: "category",
              data: timeline.map((t) => String(t.period ?? "")),
            },
            yAxis: {
              type: "value",
              min: 0,
              axisLabel: { formatter: isQtyMode ? "{value}" : "₹{value}" },
            },
            series: [
              {
                name: isQtyMode ? "Net Qty" : "Net Value (₹)",
                type: "line",
                smooth: true,
                areaStyle: { opacity: 0.2 },
                itemStyle: { color: "#2563eb" },
                data: timeline.map((t) =>
                  Math.max(
                    0,
                    isQtyMode
                      ? pickNum(t, ["net_qty", "qty"])
                      : num(t.net_value),
                  ),
                ),
              },
            ],
          },
        });
      }

      return out;
    }

    // By Batch (BATCH-112)
    case "by-batch": {
      const summary = Array.isArray(data.summary)
        ? (data.summary as Array<Record<string, unknown>>)
        : [];
      const output = Array.isArray(data.output)
        ? (data.output as Array<Record<string, unknown>>)
        : [];
      const out: ChartCardSpec[] = [];
      if (summary.length > 0) {
        const top = summary.slice(0, 10);
        out.push({
          title: isQtyMode
            ? "Batch Material Usage Breakdown (Qty)"
            : "Batch Material Cost Breakdown (₹)",
          option: {
            toolbox: toolboxPng("batch-material-cost"),
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
            grid: { left: 140, right: 24, top: 32, bottom: 24 },
            xAxis: {
              type: "value",
              axisLabel: { formatter: isQtyMode ? "{value}" : "₹{value}" },
            },
            yAxis: {
              type: "category",
              inverse: true,
              data: top.map((r) =>
                truncateLabel(
                  `${String(r.item_name ?? "")} (${String(r.batch_no ?? "")})`,
                ),
              ),
            },
            series: [
              {
                name: isQtyMode ? "Net Qty" : "Net Cost",
                type: "bar",
                itemStyle: { color: "#2563eb", borderRadius: [0, 6, 6, 0] },
                data: top.map((r) =>
                  isQtyMode
                    ? pickNum(r, ["net_qty", "qty_issued", "issued_qty"])
                    : num(r.net_value),
                ),
              },
            ],
          },
        });
      }
      if (output.length > 0) {
        const topOut = output.slice(0, 10);
        out.push({
          title: "Batch Production Output vs Rejected",
          option: {
            toolbox: toolboxPng("batch-output"),
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
            legend: { bottom: 0 },
            grid: { left: 50, right: 20, top: 36, bottom: 44 },
            xAxis: {
              type: "category",
              data: topOut.map(
                (o) =>
                  `${String(o.batch_no ?? "")} (${String(o.line_name ?? "")})`,
              ),
            },
            yAxis: { type: "value" },
            series: [
              {
                name: "Produced",
                type: "bar",
                itemStyle: { color: "#10b981" },
                data: topOut.map((o) => num(o.quantity_produced)),
              },
              {
                name: "Rejected",
                type: "bar",
                itemStyle: { color: "#ef4444" },
                data: topOut.map((o) => num(o.quantity_rejected)),
              },
            ],
          },
        });
      }
      return out;
    }

    // Missing Prices
    case "missing-prices": {
      const top = items.slice(0, 10);
      if (top.length === 0) return [];
      return [
        {
          title: "Top Unpriced Stock & 30d Consumption (Qty)",
          subtitle: `Total items missing rates: ${num(data.total_unpriced_items)} • Fix rates in Catalog for accurate ${inr(0).slice(0, 1)} valuation`,
          option: {
            toolbox: toolboxPng("missing-prices"),
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
            legend: { bottom: 0 },
            grid: { left: 130, right: 24, top: 36, bottom: 44 },
            xAxis: { type: "value" },
            yAxis: {
              type: "category",
              inverse: true,
              data: top.map((r) => truncateLabel(String(r.item_name ?? ""))),
            },
            series: [
              {
                name: "Stock On Hand",
                type: "bar",
                itemStyle: { color: "#f59e0b" },
                data: top.map((r) => num(r.qty_on_hand)),
              },
              {
                name: "Unpriced 30d Usage",
                type: "bar",
                itemStyle: { color: "#ef4444" },
                data: top.map((r) => num(r.unpriced_consumed_30d)),
              },
            ],
          },
        },
      ];
    }

    default:
      return [];
  }
}

export function ReportCharts({
  activeKey,
  data,
  metricMode = "price",
}: {
  activeKey: ReportKey;
  data: Record<string, unknown> | null;
  metricMode?: ReportMetricMode;
}) {
  const charts = useMemo(
    () => buildChartsForReport(activeKey, data, metricMode),
    [activeKey, data, metricMode],
  );

  if (charts.length === 0) return null;

  return (
    <div
      className={`grid grid-cols-1 ${charts.length > 1 ? "lg:grid-cols-2" : ""} gap-4`}
    >
      {charts.map((c, idx) => (
        <EChartBox
          key={`${activeKey}-${metricMode}-${idx}`}
          title={c.title}
          subtitle={c.subtitle}
          option={c.option}
          height={c.height ?? 320}
        />
      ))}
    </div>
  );
}