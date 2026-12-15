"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Factory,
  PauseCircle,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { hasAnyPerm, hasPerm } from "@mr-store/permissions";
import {
  PERMS,
  type ATPResult,
  type BOMHeader,
  type CostCenter,
  type GodownStockAvailability,
  type Item,
  type ProductionHold,
  type ProductionRun,
} from "@mr-store/shared-types";
import { AppShell } from "../../components/AppShell";
import { useWebAuth } from "../../context/WebAuthContext";

type ProdTab = "runs" | "calculator" | "holds" | "boms";

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function ProductionBomPage() {
  const { api, actor, locations, selectedLocation, isOnline } = useWebAuth();

  const perms = actor?.permissions;
  const isOwner = (actor?.role_name ?? "").toLowerCase() === "owner";
  const canResolve =
    isOwner && hasPerm(perms, PERMS.STORE_PRODUCTION_RESOLVE);
  const canManageBOM = hasPerm(perms, PERMS.STORE_BOM_MANAGE);
  const canManageProd = hasPerm(perms, PERMS.STORE_PRODUCTION_MANAGE);

  const [tab, setTab] = useState<ProdTab>("runs");
  const [boms, setBoms] = useState<BOMHeader[]>([]);
  const [runs, setRuns] = useState<ProductionRun[]>([]);
  const [holds, setHolds] = useState<ProductionHold[]>([]);
  const [availability, setAvailability] = useState<GodownStockAvailability[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [lines, setLines] = useState<CostCenter[]>([]);

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Active Godown for actions
  const actionGodownId = useMemo(() => {
    if (selectedLocation !== "ALL") return Number(selectedLocation);
    return locations[0]?.id ?? 0;
  }, [locations, selectedLocation]);

  // ── Tab 1: Start Line Production Today ────────────────────────────────────
  const [runFilterStatus, setRunFilterStatus] = useState("all");
  const [runGodownId, setRunGodownId] = useState<number>(0);
  const [runLineId, setRunLineId] = useState("");
  const [runBomId, setRunBomId] = useState("");
  const [runHoldId, setRunHoldId] = useState("");
  const [runDate, setRunDate] = useState(todayISO);
  const [runShift, setRunShift] = useState("day");
  const [runBatchNo, setRunBatchNo] = useState("");
  const [runMode, setRunMode] = useState<"by_materials" | "by_target">("by_materials");
  const [runTargetQty, setRunTargetQty] = useState("");
  const [runMaterials, setRunMaterials] = useState<Array<{ item_id: string; name: string; uom: string; bom_qty: number; quantity: string }>>([]);
  const [runNotes, setRunNotes] = useState("");

  // Output modal
  const [outputModalRun, setOutputModalRun] = useState<ProductionRun | null>(null);
  const [outFullCount, setOutFullCount] = useState("");
  const [outHalfCount, setOutHalfCount] = useState("");
  const [outDirectGood, setOutDirectGood] = useState("");
  const [outWastageQty, setOutWastageQty] = useState("0");
  const [outWastageReason, setOutWastageReason] = useState("sheet_damage");
  const [outCoQtys, setOutCoQtys] = useState<Record<string, string>>({});
  const [outNotes, setOutNotes] = useState("");

  // Add Material modal
  const [addMatModalRun, setAddMatModalRun] = useState<ProductionRun | null>(null);
  const [addMatItemId, setAddMatItemId] = useState("");
  const [addMatQty, setAddMatQty] = useState("");
  const [addMatExpected, setAddMatExpected] = useState("");

  // Owner-only Resolve modal
  const [resolveModalRun, setResolveModalRun] = useState<ProductionRun | null>(null);
  const [resolveAction, setResolveAction] = useState<"accept_wastage" | "reject_wastage" | "accept_excess">("accept_wastage");
  const [resolveWastageQty, setResolveWastageQty] = useState("");
  const [resolveNotes, setResolveNotes] = useState("");

  // ── Tab 2: Can We Make? (ATP Calculator) & Availability ───────────────────
  const [calcGodownId, setCalcGodownId] = useState<number>(0);
  const [calcBomId, setCalcBomId] = useState("");
  const [calcTargetQty, setCalcTargetQty] = useState("");
  const [atpResult, setAtpResult] = useState<ATPResult | null>(null);
  const [calcLoading, setCalcLoading] = useState(false);
  const [holdRefNo, setHoldRefNo] = useState("");
  const [holdNotes, setHoldNotes] = useState("");

  const [availSearch, setAvailSearch] = useState("");
  const [availType, setAvailType] = useState("");

  // ── Tab 3: Holds ──────────────────────────────────────────────────────────
  const [holdStatusFilter, setHoldStatusFilter] = useState<"active" | "released" | "consumed" | "all">("active");

  // ── Tab 4: BOM Builder ────────────────────────────────────────────────────
  const [bomProductId, setBomProductId] = useState("");
  const [bomName, setBomName] = useState("Standard");
  const [bomOutputQty, setBomOutputQty] = useState("3750");
  const [bomFullOut, setBomFullOut] = useState("");
  const [bomHalfOut, setBomHalfOut] = useState("");
  const [bomIsDefault, setBomIsDefault] = useState(true);
  const [bomNotes, setBomNotes] = useState("");
  const [bomEditId, setBomEditId] = useState<string | null>(null);
  const [bomInputs, setBomInputs] = useState<Array<{ item_id: string; quantity: string }>>([
    { item_id: "", quantity: "" },
  ]);
  const [bomCoOutputs, setBomCoOutputs] = useState<Array<{ item_id: string; quantity: string }>>([]);

  useEffect(() => {
    if (actionGodownId > 0) {
      setRunGodownId(actionGodownId);
      setCalcGodownId(actionGodownId);
    }
  }, [actionGodownId]);

  const loadAll = useCallback(async () => {
    if (!actor || !isOnline) return;
    setErr("");
    try {
      const [bRes, rRes, hRes, avRes, itRes, ccRes] = await Promise.allSettled([
        api.listBOMs(undefined, selectedLocation),
        api.listRuns({ yield_status: runFilterStatus }, selectedLocation),
        api.listHolds(holdStatusFilter, selectedLocation),
        api.listStockAvailability(
          { q: availSearch.trim() || undefined, item_type: availType || undefined },
          selectedLocation,
        ),
        api.listItems({ limit: 200 }),
        api.listCostCenters(),
      ]);
      if (bRes.status === "fulfilled") setBoms(bRes.value);
      if (rRes.status === "fulfilled") setRuns(rRes.value);
      if (hRes.status === "fulfilled") setHolds(hRes.value);
      if (avRes.status === "fulfilled") setAvailability(avRes.value);
      if (itRes.status === "fulfilled") setItems(itRes.value.items);
      if (ccRes.status === "fulfilled") {
        setLines(ccRes.value.filter((c) => c.type === "line" || c.type === "machine" || c.type === "department"));
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load production data");
    }
  }, [actor, api, availSearch, availType, holdStatusFilter, isOnline, runFilterStatus, selectedLocation]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Populate materials whenever selected BOM in Start Run changes
  const selectedRunBom = useMemo(
    () => boms.find((b) => b.id === runBomId) ?? null,
    [boms, runBomId],
  );

  useEffect(() => {
    if (!selectedRunBom) {
      setRunMaterials([]);
      return;
    }
    setRunMaterials(
      selectedRunBom.inputs.map((inItem) => ({
        item_id: inItem.item_id,
        name: inItem.item_name ?? inItem.item_id,
        uom: inItem.item_uom ?? "",
        bom_qty: inItem.quantity,
        quantity: String(inItem.quantity),
      })),
    );
  }, [selectedRunBom]);

  const liveExpectedFromMaterials = useMemo(() => {
    if (!selectedRunBom) return 0;
    if (runMode === "by_target") {
      return Number(runTargetQty) || 0;
    }
    let minPossible = Number.POSITIVE_INFINITY;
    let matched = false;
    for (const m of runMaterials) {
      const q = Number(m.quantity);
      if (m.bom_qty > 0 && q > 0) {
        const possible = (q / m.bom_qty) * selectedRunBom.output_qty;
        if (possible < minPossible) minPossible = possible;
        matched = true;
      }
    }
    return matched && Number.isFinite(minPossible)
      ? Math.round(minPossible * 10000) / 10000
      : 0;
  }, [runMaterials, runMode, runTargetQty, selectedRunBom]);

  const activeHolds = useMemo(
    () => holds.filter((h) => h.status === "active"),
    [holds],
  );

  const unresolvedCount = useMemo(
    () =>
      runs.filter(
        (r) =>
          (r.yield_status === "red_shortage" || r.yield_status === "yellow_excess") &&
          !r.owner_resolved,
      ).length,
    [runs],
  );

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleStartRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRunBom) return;
    setErr("");
    setMsg("");
    try {
      await api.startRun(
        {
          line_id: runLineId,
          product_item_id: selectedRunBom.product_item_id,
          bom_id: selectedRunBom.id,
          hold_id: runHoldId || undefined,
          run_date: runDate,
          shift: runShift || undefined,
          batch_no: runBatchNo.trim() || undefined,
          ...(runHoldId
            ? {}
            : runMode === "by_target"
              ? { target_output: Number(runTargetQty) }
              : {
                  materials: runMaterials
                    .filter((m) => Number(m.quantity) > 0)
                    .map((m) => ({ item_id: m.item_id, quantity: Number(m.quantity) })),
                  expected_output: liveExpectedFromMaterials > 0 ? liveExpectedFromMaterials : undefined,
                }),
          notes: runNotes.trim() || undefined,
        },
        runGodownId,
      );
      setMsg("Production run started and materials issued from godown.");
      setRunBatchNo("");
      setRunHoldId("");
      setRunTargetQty("");
      setRunNotes("");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to start production run");
    }
  };

  const openOutputModal = (run: ProductionRun) => {
    setOutputModalRun(run);
    setOutFullCount("");
    setOutHalfCount("");
    setOutDirectGood("");
    setOutWastageQty("0");
    setOutWastageReason("sheet_damage");
    setOutCoQtys({});
    setOutNotes("");
  };

  const computedGoodOutput = useMemo(() => {
    if (outDirectGood.trim() !== "") return Number(outDirectGood) || 0;
    const full = Number(outFullCount) || 0;
    const half = Number(outHalfCount) || 0;
    return full + half * 0.5;
  }, [outDirectGood, outFullCount, outHalfCount]);

  const handleRecordOutput = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outputModalRun) return;
    setErr("");
    setMsg("");
    try {
      const coOutputs = Object.entries(outCoQtys)
        .filter(([, v]) => Number(v) > 0)
        .map(([item_id, v]) => ({ item_id, quantity: Number(v) }));

      const updated = await api.recordRunOutput(
        outputModalRun.id,
        {
          good_qty: computedGoodOutput,
          wastage_qty: Number(outWastageQty) || 0,
          wastage_reason: Number(outWastageQty) > 0 ? outWastageReason : undefined,
          co_outputs: coOutputs.length > 0 ? coOutputs : undefined,
          notes: outNotes.trim() || undefined,
        },
        outputModalRun.godown_id,
      );
      setOutputModalRun(null);
      setMsg(
        `Output saved into ${updated.product_name} inventory (${updated.yield_status.replace("_", " ").toUpperCase()}).`,
      );
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to record output");
    }
  };

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addMatModalRun) return;
    setErr("");
    setMsg("");
    try {
      await api.addRunMaterial(
        addMatModalRun.id,
        {
          item_id: addMatItemId,
          quantity: Number(addMatQty),
          add_expected_output: addMatExpected ? Number(addMatExpected) : undefined,
        },
        addMatModalRun.godown_id,
      );
      setAddMatModalRun(null);
      setMsg("Extra material issued to run.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to issue extra material");
    }
  };

  const openResolveModal = (run: ProductionRun) => {
    setResolveModalRun(run);
    if (run.yield_status === "yellow_excess") {
      setResolveAction("accept_excess");
      setResolveWastageQty("");
    } else {
      setResolveAction("accept_wastage");
      const shortage = Math.max(0, run.expected_output - run.actual_good_qty);
      setResolveWastageQty(
        run.reported_wastage_qty > 0 ? String(run.reported_wastage_qty) : String(shortage),
      );
    }
    setResolveNotes("");
  };

  const handleResolveRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveModalRun) return;
    setErr("");
    setMsg("");
    try {
      await api.resolveRun(
        resolveModalRun.id,
        {
          action: resolveAction,
          approved_wastage_qty:
            resolveAction === "accept_wastage" && resolveWastageQty !== ""
              ? Number(resolveWastageQty)
              : undefined,
          notes: resolveNotes.trim() || undefined,
        },
        resolveModalRun.godown_id,
      );
      setResolveModalRun(null);
      setMsg("Owner resolution saved.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Resolution failed");
    }
  };

  const handleCalculateATP = async (e: React.FormEvent) => {
    e.preventDefault();
    const bom = boms.find((b) => b.id === calcBomId);
    if (!bom || !calcGodownId) return;
    setErr("");
    setCalcLoading(true);
    try {
      const res = await api.calculateATP(
        {
          product_item_id: bom.product_item_id,
          bom_id: bom.id,
          target_qty: calcTargetQty.trim() ? Number(calcTargetQty) : undefined,
        },
        calcGodownId,
      );
      setAtpResult(res);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "ATP calculation failed");
    } finally {
      setCalcLoading(false);
    }
  };

  const handlePutOnHold = async () => {
    if (!atpResult) return;
    const qty = calcTargetQty.trim() ? Number(calcTargetQty) : atpResult.max_total_producible;
    if (!qty || qty <= 0) return;
    setErr("");
    setMsg("");
    try {
      await api.createHold(
        {
          product_item_id: atpResult.product_item_id,
          bom_id: atpResult.bom_id,
          hold_qty: qty,
          reference_no: holdRefNo.trim() || undefined,
          notes: holdNotes.trim() || undefined,
        },
        atpResult.godown_id,
      );
      setHoldRefNo("");
      setHoldNotes("");
      setMsg(`Put ${qty} ${atpResult.product_uom} of ${atpResult.product_name} On Hold.`);
      await loadAll();
      // Refresh ATP automatically so user sees reduced available stock
      const refreshed = await api.calculateATP(
        {
          product_item_id: atpResult.product_item_id,
          bom_id: atpResult.bom_id,
          target_qty: calcTargetQty.trim() ? Number(calcTargetQty) : undefined,
        },
        atpResult.godown_id,
      );
      setAtpResult(refreshed);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create hold");
    }
  };

  const resetBomForm = () => {
    setBomEditId(null);
    setBomProductId("");
    setBomName("Standard");
    setBomOutputQty("3750");
    setBomFullOut("");
    setBomHalfOut("");
    setBomIsDefault(true);
    setBomNotes("");
    setBomInputs([{ item_id: "", quantity: "" }]);
    setBomCoOutputs([]);
  };

  const openEditBom = (b: BOMHeader) => {
    setErr("");
    setMsg("");
    setBomEditId(b.id);
    setBomProductId(b.product_item_id);
    setBomName(b.name);
    setBomOutputQty(String(b.output_qty));
    setBomFullOut("");
    setBomHalfOut("");
    setBomIsDefault(b.is_default);
    setBomNotes(b.notes ?? "");
    setBomInputs(
      b.inputs.length > 0
        ? b.inputs.map((i) => ({ item_id: i.item_id, quantity: String(i.quantity) }))
        : [{ item_id: "", quantity: "" }],
    );
    setBomCoOutputs(
      b.co_outputs.map((c) => ({ item_id: c.item_id, quantity: String(c.quantity) })),
    );
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSaveBOM = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");

    const outQty =
      bomFullOut !== "" || bomHalfOut !== ""
        ? (Number(bomFullOut) || 0) + (Number(bomHalfOut) || 0) * 0.5
        : Number(bomOutputQty);

    const inputs = bomInputs
      .filter((i) => i.item_id && Number(i.quantity) > 0)
      .map((i) => ({ item_id: i.item_id, quantity: Number(i.quantity) }));

    const coOutputs = bomCoOutputs
      .filter((c) => c.item_id && Number(c.quantity) > 0)
      .map((c) => ({ item_id: c.item_id, quantity: Number(c.quantity) }));

    try {
      if (bomEditId) {
        await api.updateBOM(bomEditId, {
          name: bomName.trim() || "Standard",
          output_qty: outQty,
          is_default: bomIsDefault,
          notes: bomNotes.trim(),
          inputs,
          co_outputs: coOutputs,
        });
        setMsg("BOM recipe updated.");
      } else {
        await api.createBOM({
          product_item_id: bomProductId,
          name: bomName.trim() || "Standard",
          output_qty: outQty,
          is_default: bomIsDefault,
          notes: bomNotes.trim() || undefined,
          inputs,
          co_outputs: coOutputs,
        });
        setMsg("BOM recipe saved.");
      }
      resetBomForm();
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save BOM");
    }
  };

  if (!hasAnyPerm(perms, [PERMS.STORE_BOM_VIEW, PERMS.STORE_PRODUCTION_MANAGE, PERMS.STORE_PRODUCTION_RESOLVE])) {
    return (
      <AppShell>
        <div className="bg-white rounded-2xl border p-8 text-center text-sm font-semibold text-slate-600">
          You do not have permission to access Production &amp; BOM.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              <Factory className="w-6 h-6 text-blue-600" />
              Production, BOM &amp; Holds
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Multi-level BOM yield, Hold/Release stock, Line Start Today, and Owner-verified Shortage/Excess control.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        {!isOnline && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold">
            Production &amp; BOM requires an active internet connection.
          </div>
        )}
        {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">{err}</div>}

        {unresolvedCount > 0 && (
          <div className="p-3.5 rounded-xl bg-red-50 border-2 border-red-400 flex flex-wrap items-center justify-between gap-2 text-red-900 text-xs font-bold">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
              <span>
                {unresolvedCount} production run(s) have Low Output (RED) or Extra Output (YELLOW) awaiting Owner verification!
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setTab("runs");
                setRunFilterStatus("unresolved");
              }}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold"
            >
              Show Highlighted Runs
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {[
            ["runs", `Line Started Today (${runs.length})`],
            ["calculator", "Can We Make? (BOM)"],
            ["holds", `On-Hold Stock (${activeHolds.length})`],
            ["boms", `BOM Recipes (${boms.length})`],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k as ProdTab)}
              className={`px-4 py-2 rounded-xl text-sm font-bold ${
                tab === k
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ================================================================ */}
        {/* TAB 1: LINE STARTED TODAY + OUTPUT + RED/GREEN/YELLOW            */}
        {/* ================================================================ */}
        {tab === "runs" && (
          <div className="space-y-5">
            {canManageProd && (
              <form onSubmit={handleStartRun} className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
                    <Play className="w-4 h-4 text-blue-600" /> Start Line Production Today
                  </h2>
                  <span className="text-xs text-slate-500">
                    Issues materials from godown &amp; locks Expected Output from BOM
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Godown</label>
                    <select
                      value={runGodownId}
                      onChange={(e) => setRunGodownId(Number(e.target.value))}
                      className="w-full border rounded-lg px-2.5 py-2 text-sm bg-white"
                    >
                      {locations.map((l) => (
                        <option key={l.id} value={l.id}>{l.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Line / Machine *</label>
                    <select
                      required
                      value={runLineId}
                      onChange={(e) => setRunLineId(e.target.value)}
                      className="w-full border rounded-lg px-2.5 py-2 text-sm bg-white"
                    >
                      <option value="">Select line...</option>
                      {lines.map((l) => (
                        <option key={l.id} value={l.id}>{l.name} ({l.type})</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-500 mb-1">Product &amp; BOM Recipe *</label>
                    <select
                      required
                      value={runBomId}
                      onChange={(e) => {
                        setRunBomId(e.target.value);
                        setRunHoldId("");
                      }}
                      className="w-full border rounded-lg px-2.5 py-2 text-sm bg-white"
                    >
                      <option value="">Choose product BOM...</option>
                      {boms.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.product_name} [{b.name}] (Yield: {b.output_qty} {b.product_uom})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Date</label>
                    <input
                      type="date"
                      value={runDate}
                      onChange={(e) => setRunDate(e.target.value)}
                      className="w-full border rounded-lg px-2.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Shift / Batch No</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={runShift}
                        onChange={(e) => setRunShift(e.target.value)}
                        className="border rounded-lg px-2 py-2 text-xs bg-white"
                      >
                        <option value="day">Day</option>
                        <option value="night">Night</option>
                      </select>
                      <input
                        value={runBatchNo}
                        onChange={(e) => setRunBatchNo(e.target.value)}
                        placeholder="Auto"
                        className="border rounded-lg px-2 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {selectedRunBom && (
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setRunMode("by_materials")}
                          className={`px-3 py-1 rounded-lg text-xs font-bold ${
                            runMode === "by_materials" ? "bg-slate-900 text-white" : "bg-white border text-slate-700"
                          }`}
                        >
                          Enter Given Materials (e.g. 100 Sheets + 40 Rolls)
                        </button>
                        <button
                          type="button"
                          onClick={() => setRunMode("by_target")}
                          className={`px-3 py-1 rounded-lg text-xs font-bold ${
                            runMode === "by_target" ? "bg-slate-900 text-white" : "bg-white border text-slate-700"
                          }`}
                        >
                          Enter Desired Output (e.g. 3750)
                        </button>
                      </div>

                      {activeHolds.some((h) => h.product_item_id === selectedRunBom.product_item_id && h.godown_id === runGodownId) && (
                        <select
                          value={runHoldId}
                          onChange={(e) => setRunHoldId(e.target.value)}
                          className="border border-blue-300 bg-blue-50 rounded-lg px-2.5 py-1 text-xs font-bold text-blue-800"
                        >
                          <option value="">Do not use a Hold</option>
                          {activeHolds
                            .filter((h) => h.product_item_id === selectedRunBom.product_item_id && h.godown_id === runGodownId)
                            .map((h) => (
                              <option key={h.id} value={h.id}>
                                Convert Hold: {h.hold_qty} {h.product_uom} {h.reference_no ? `(${h.reference_no})` : ""}
                              </option>
                            ))}
                        </select>
                      )}
                    </div>

                    {!runHoldId && runMode === "by_materials" && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {runMaterials.map((m, idx) => (
                          <div key={m.item_id} className="bg-white p-2.5 rounded-lg border border-slate-200">
                            <div className="text-xs font-bold text-slate-700 truncate">{m.name}</div>
                            <div className="flex items-center gap-1.5 mt-1">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={m.quantity}
                                onChange={(e) =>
                                  setRunMaterials((prev) =>
                                    prev.map((row, i) => (i === idx ? { ...row, quantity: e.target.value } : row)),
                                  )
                                }
                                className="w-full border rounded px-2 py-1 text-sm font-bold"
                              />
                              <span className="text-xs text-slate-500">{m.uom}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {!runHoldId && runMode === "by_target" && (
                    <div className="space-y-2">
                        <div className="flex items-center gap-3">
                        <label className="text-xs font-bold text-slate-600">
                            Desired Output ({selectedRunBom.product_uom}):
                        </label>
                        <input
                            type="number"
                            step="any"
                            min="0.0001"
                            required
                            value={runTargetQty}
                            onChange={(e) => setRunTargetQty(e.target.value)}
                            placeholder={String(selectedRunBom.output_qty)}
                            className="border rounded-lg px-3 py-1.5 text-sm font-bold w-40 bg-white"
                        />
                        </div>

                        {Number(runTargetQty) > 0 && (
                        <div className="bg-white border border-blue-200 rounded-lg p-2.5">
                            <div className="text-[11px] font-bold text-blue-700 mb-1.5 uppercase">
                            Raw Materials Required for {Number(runTargetQty).toLocaleString()} {selectedRunBom.product_uom}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                            {selectedRunBom.inputs.map((inItem) => {
                                const scale = Number(runTargetQty) / selectedRunBom.output_qty;
                                const required = Math.round(inItem.quantity * scale * 100) / 100;
                                return (
                                <div key={inItem.id} className="bg-blue-50/50 rounded p-2 border border-blue-100">
                                    <div className="font-bold text-slate-700 truncate">
                                    {inItem.item_name}
                                    </div>
                                    <div className="font-extrabold text-blue-900">
                                    {required} <span className="text-[10px] text-slate-500">{inItem.item_uom}</span>
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                    (BOM: {inItem.quantity} per {selectedRunBom.output_qty})
                                    </div>
                                </div>
                                );
                            })}
                            </div>
                        </div>
                        )}
                    </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <span className="font-bold text-blue-800">
                        Expected Output from BOM:{" "}
                        <span className="text-sm font-extrabold">
                          {runHoldId
                            ? `${activeHolds.find((h) => h.id === runHoldId)?.hold_qty ?? 0} ${selectedRunBom.product_uom}`
                            : `${liveExpectedFromMaterials} ${selectedRunBom.product_uom}`}
                        </span>
                      </span>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold"
                      >
                        Start Line &amp; Issue Materials
                      </button>
                    </div>
                  </div>
                )}
              </form>
            )}

            {/* Runs Filter */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                ["all", "All Runs"],
                ["unresolved", "Highlighted (Red & Yellow)"],
                ["red_shortage", "Red (Low Output)"],
                ["yellow_excess", "Yellow (Extra Output)"],
                ["green_ok", "Green (OK / Resolved)"],
                ["in_progress", "In Progress"],
              ].map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setRunFilterStatus(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                    runFilterStatus === k
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Runs Board */}
            <div className="space-y-3">
              {runs.length === 0 ? (
                <div className="bg-white rounded-2xl border p-8 text-center text-sm text-slate-500">
                  No production runs match this filter.
                </div>
              ) : (
                runs.map((r) => {
                  const isRed = r.yield_status === "red_shortage";
                  const isYellow = r.yield_status === "yellow_excess";
                  const isGreen = r.yield_status === "green_ok";
                  const cardStyle = isRed
                    ? "border-2 border-red-500 bg-red-50/50"
                    : isYellow
                      ? "border-2 border-amber-400 bg-amber-50/60"
                      : isGreen
                        ? "border border-emerald-300 bg-emerald-50/30"
                        : "border border-slate-200 bg-white";

                  const badge = isRed
                    ? { text: "LOW OUTPUT (RED)", cls: "bg-red-600 text-white" }
                    : isYellow
                      ? { text: "EXTRA OUTPUT (YELLOW)", cls: "bg-amber-500 text-white" }
                      : isGreen
                        ? { text: "GREEN (OK)", cls: "bg-emerald-600 text-white" }
                        : { text: "IN PROGRESS", cls: "bg-slate-200 text-slate-700" };

                  const diff = Number((r.actual_good_qty - r.expected_output).toFixed(4));

                  return (
                    <div key={r.id} className={`rounded-2xl p-4 space-y-3 ${cardStyle}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2.5 py-0.5 rounded-md text-xs font-extrabold ${badge.cls}`}>
                              {badge.text}
                            </span>
                            <span className="font-extrabold text-slate-900 text-base">
                              {r.product_name}
                            </span>
                            <span className="font-mono text-xs px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                              {r.batch_no}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-1">
                            {r.run_date} • Line: <strong>{r.line_name}</strong> • Godown: {r.godown_name} • Started by {r.started_by_name}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {canManageProd && (
                            <>
                              <button
                                type="button"
                                onClick={() => openOutputModal(r)}
                                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                              >
                                + Record Output
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAddMatModalRun(r);
                                  setAddMatItemId(r.materials[0]?.item_id ?? "");
                                  setAddMatQty("");
                                  setAddMatExpected("");
                                }}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50"
                              >
                                + Add Material
                              </button>
                            </>
                          )}
                          {canResolve && (isRed || isYellow) && !r.owner_resolved && (
                            <button
                              type="button"
                              onClick={() => openResolveModal(r)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" /> Owner Resolve
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs bg-white/90 p-3 rounded-xl border border-slate-200">
                        <div>
                          <div className="text-slate-400 font-bold uppercase text-[10px]">Expected Output</div>
                          <div className="font-extrabold text-slate-900 text-sm">
                            {r.expected_output} {r.product_uom}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400 font-bold uppercase text-[10px]">Actual Stored</div>
                          <div className="font-extrabold text-slate-900 text-sm">
                            {r.actual_good_qty} {r.product_uom}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400 font-bold uppercase text-[10px]">Difference</div>
                          <div className={`font-extrabold text-sm ${diff < 0 ? "text-red-600" : diff > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                            {diff > 0 ? `+${diff}` : diff} {r.product_uom}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400 font-bold uppercase text-[10px]">Reported / Approved Waste</div>
                          <div className="font-bold text-slate-800">
                            {r.reported_wastage_qty} / {r.approved_wastage_qty} {r.product_uom}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400 font-bold uppercase text-[10px]">Owner Verification</div>
                          <div className="font-bold text-slate-800">
                            {r.owner_resolved
                              ? `Resolved (${r.resolved_by_name ?? "Owner"})`
                              : isRed || isYellow
                                ? "Waiting for Owner"
                                : "—"}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs text-slate-700">
                        <span className="font-bold">Materials Issued:</span>
                        {r.materials.map((m) => (
                          <span key={m.item_id} className="px-2 py-0.5 rounded bg-white border border-slate-200">
                            {m.item_name}: <strong>{m.issued_qty}</strong> {m.item_uom}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: CAN WE MAKE? (ATP CALCULATOR) & AVAILABILITY              */}
        {/* ================================================================ */}
        {tab === "calculator" && (
          <div className="space-y-5">
            <form onSubmit={handleCalculateATP} className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
              <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
                <Search className="w-4 h-4 text-blue-600" />
                How Much Can We Make? (Uses Unheld Available Stock Only)
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Godown</label>
                  <select
                    value={calcGodownId}
                    onChange={(e) => setCalcGodownId(Number(e.target.value))}
                    className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>{l.name}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-500 mb-1">Product / Semi-Finished BOM *</label>
                  <select
                    required
                    value={calcBomId}
                    onChange={(e) => setCalcBomId(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Choose product...</option>
                    {boms.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.product_name} [{b.name}] (Yield {b.output_qty} {b.product_uom})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Can I make X? (optional)</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="any"
                      min="0.0001"
                      value={calcTargetQty}
                      onChange={(e) => setCalcTargetQty(e.target.value)}
                      placeholder="e.g. 3750"
                      className="w-full border rounded-lg px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={calcLoading}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-bold shrink-0"
                    >
                      {calcLoading ? "..." : "Check"}
                    </button>
                  </div>
                </div>
              </div>
            </form>

            {atpResult && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                    <div className="text-[11px] font-bold uppercase text-blue-700">Max Producible Now (Total)</div>
                    <div className="text-2xl font-extrabold text-blue-950">
                      {atpResult.max_total_producible} {atpResult.product_uom}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] font-bold uppercase text-slate-500">From Ready Semi-Finished</div>
                    <div className="text-xl font-extrabold text-slate-900">
                      {atpResult.max_from_ready_semi_finished} {atpResult.product_uom}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] font-bold uppercase text-slate-500">Bottleneck Item</div>
                    <div className="text-base font-extrabold text-slate-900">
                      {atpResult.bottleneck_item_name ?? "—"}
                    </div>
                  </div>
                  {atpResult.can_produce_target !== undefined && (
                    <div
                      className={`p-3.5 rounded-xl border ${
                        atpResult.can_produce_target
                          ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                          : "bg-red-50 border-red-300 text-red-900"
                      }`}
                    >
                      <div className="text-[11px] font-bold uppercase">Can Make {atpResult.target_qty}?</div>
                      <div className="text-xl font-extrabold">
                        {atpResult.can_produce_target ? "YES — Available" : "NO — Insufficient Stock"}
                      </div>
                    </div>
                  )}
                </div>

                {canManageProd && atpResult.max_total_producible > 0 && (
                  <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <input
                      value={holdRefNo}
                      onChange={(e) => setHoldRefNo(e.target.value)}
                      placeholder="Order / Customer Ref (optional)"
                      className="border rounded-lg px-3 py-1.5 text-xs bg-white"
                    />
                    <input
                      value={holdNotes}
                      onChange={(e) => setHoldNotes(e.target.value)}
                      placeholder="Hold notes (optional)"
                      className="border rounded-lg px-3 py-1.5 text-xs bg-white flex-1 min-w-44"
                    />
                    <button
                      type="button"
                      onClick={() => void handlePutOnHold()}
                      className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <PauseCircle className="w-4 h-4" />
                      Put {calcTargetQty.trim() || atpResult.max_total_producible} {atpResult.product_uom} On Hold
                    </button>
                  </div>
                )}

                <div className="overflow-x-auto border rounded-xl">
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-50 border-b text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2.5 text-left">Material</th>
                        <th className="px-3 py-2.5 text-left">Type / Level</th>
                        <th className="px-3 py-2.5 text-right">Physical On Hand</th>
                        <th className="px-3 py-2.5 text-right">On Hold</th>
                        <th className="px-3 py-2.5 text-right">Available (Without Hold)</th>
                        {atpResult.target_qty && <th className="px-3 py-2.5 text-right">Needed</th>}
                        {atpResult.target_qty && <th className="px-3 py-2.5 text-right">Shortage</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {atpResult.breakdown.map((b) => (
                        <tr key={b.item_id}>
                          <td className="px-3 py-2 font-bold text-slate-900">{b.item_name}</td>
                          <td className="px-3 py-2 text-slate-500">
                            {b.item_type} • L{b.level} {b.has_child_bom ? "(has BOM)" : ""}
                          </td>
                          <td className="px-3 py-2 text-right">{b.qty_on_hand} {b.uom}</td>
                          <td className="px-3 py-2 text-right font-bold text-amber-700">{b.qty_on_hold} {b.uom}</td>
                          <td className="px-3 py-2 text-right font-bold text-emerald-700">{b.qty_available} {b.uom}</td>
                          {atpResult.target_qty && (
                            <td className="px-3 py-2 text-right">{b.needed_for_target} {b.uom}</td>
                          )}
                          {atpResult.target_qty && (
                            <td className={`px-3 py-2 text-right font-bold ${b.shortage_for_target > 0 ? "text-red-600" : "text-slate-400"}`}>
                              {b.shortage_for_target > 0 ? `${b.shortage_for_target} ${b.uom}` : "—"}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Physical vs On Hold vs Available Stock Search */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900 text-sm">
                  Stock Availability Breakdown (Physical vs On Hold vs Free)
                </h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={availSearch}
                    onChange={(e) => setAvailSearch(e.target.value)}
                    placeholder="Search item..."
                    className="border rounded-lg px-3 py-1.5 text-xs"
                  />
                  <select
                    value={availType}
                    onChange={(e) => setAvailType(e.target.value)}
                    className="border rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="">All Item Types</option>
                    <option value="raw_material">Raw Material</option>
                    <option value="semi_finished">Semi-Finished</option>
                    <option value="finished_good">Finished Good</option>
                    <option value="consumable">Consumable</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-50 border-b text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2 text-left">Godown</th>
                      <th className="px-3 py-2 text-left">Item</th>
                      <th className="px-3 py-2 text-left">Type</th>
                      <th className="px-3 py-2 text-right">Physical</th>
                      <th className="px-3 py-2 text-right">On Hold</th>
                      <th className="px-3 py-2 text-right">Available (Free)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {availability.map((a) => (
                      <tr key={`${a.godown_id}-${a.item_id}`}>
                        <td className="px-3 py-2 text-slate-500">{a.godown_name}</td>
                        <td className="px-3 py-2 font-bold text-slate-900">{a.item_name}</td>
                        <td className="px-3 py-2 uppercase text-[10px] text-slate-500">{a.item_type}</td>
                        <td className="px-3 py-2 text-right">{a.qty_on_hand} {a.base_uom}</td>
                        <td className="px-3 py-2 text-right font-bold text-amber-700">{a.qty_on_hold} {a.base_uom}</td>
                        <td className="px-3 py-2 text-right font-extrabold text-emerald-700">{a.qty_available} {a.base_uom}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: PRODUCTION HOLDS (RELEASE / CONVERT TO RUN)               */}
        {/* ================================================================ */}
        {tab === "holds" && (
          <div className="space-y-4">
            <div className="flex gap-2">
              {(["active", "released", "consumed", "all"] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setHoldStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize border ${
                    holdStatusFilter === st
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {holds.length === 0 ? (
                <div className="bg-white rounded-2xl border p-8 text-center text-sm text-slate-500">
                  No {holdStatusFilter} holds found.
                </div>
              ) : (
                holds.map((h) => (
                  <div key={h.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-extrabold text-slate-900">
                          {h.product_name} — {h.hold_qty} {h.product_uom}
                        </span>
                        <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 text-xs font-bold uppercase">
                          {h.status}
                        </span>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Godown: {h.godown_name} • By {h.created_by_name}
                          {h.reference_no ? ` • Ref: ${h.reference_no}` : ""}
                          {h.notes ? ` • ${h.notes}` : ""}
                        </div>
                      </div>
                      {h.status === "active" && canManageProd && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRunGodownId(h.godown_id);
                              setRunBomId(h.bom_id);
                              setRunHoldId(h.id);
                              setTab("runs");
                            }}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold"
                          >
                            Start Line Run
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!confirm("Release this Hold and free the reserved materials?")) return;
                              setErr("");
                              try {
                                await api.releaseHold(h.id, h.godown_id);
                                setMsg("Hold released.");
                                await loadAll();
                              } catch (e: unknown) {
                                setErr(e instanceof Error ? e.message : "Failed to release hold");
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold"
                          >
                            Release Hold
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="font-bold text-slate-500">Locked Materials:</span>
                      {h.allocations.map((a) => (
                        <span key={a.item_id} className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900">
                          {a.item_name}: <strong>{a.reserved_qty}</strong> {a.item_uom}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: BOM RECIPES BUILDER (CREATE + EDIT)                       */}
        {/* ================================================================ */}
        {tab === "boms" && (
          <div className="space-y-5">
            {canManageBOM && (
              <form onSubmit={handleSaveBOM} className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-extrabold text-slate-900">
                    {bomEditId ? "Edit BOM Recipe" : "Create BOM Recipe"}
                  </h2>
                  {bomEditId && (
                    <span className="text-[11px] font-bold uppercase text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                      Editing
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-500 mb-1">Output Product (Semi-Finished or Finished) *</label>
                    <select
                      required
                      value={bomProductId}
                      onChange={(e) => setBomProductId(e.target.value)}
                      disabled={!!bomEditId}
                      className="w-full border rounded-lg px-3 py-2 text-sm bg-white disabled:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-500"
                    >
                      <option value="">Select item...</option>
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name} ({it.item_type} • {it.base_uom})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Recipe Name</label>
                    <input
                      required
                      value={bomName}
                      onChange={(e) => setBomName(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Expected Output Yield *</label>
                    <input
                      type="number"
                      step="any"
                      min="0.0001"
                      required={bomFullOut === "" && bomHalfOut === ""}
                      value={
                        bomFullOut !== "" || bomHalfOut !== ""
                          ? String((Number(bomFullOut) || 0) + (Number(bomHalfOut) || 0) * 0.5)
                          : bomOutputQty
                      }
                      onChange={(e) => {
                        setBomFullOut("");
                        setBomHalfOut("");
                        setBomOutputQty(e.target.value);
                      }}
                      className="w-full border rounded-lg px-3 py-2 text-sm font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                  <div>
                    <label className="block font-bold text-slate-500 mb-1">Optional Full Sheets Helper</label>
                    <input
                      type="number"
                      min="0"
                      value={bomFullOut}
                      onChange={(e) => setBomFullOut(e.target.value)}
                      placeholder="e.g. 1000"
                      className="w-full border rounded-lg px-2.5 py-1.5 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-500 mb-1">+ Optional Half (1/2) Sheets Helper</label>
                    <input
                      type="number"
                      min="0"
                      value={bomHalfOut}
                      onChange={(e) => setBomHalfOut(e.target.value)}
                      placeholder="e.g. 10 (= +5)"
                      className="w-full border rounded-lg px-2.5 py-1.5 bg-white"
                    />
                  </div>
                  <label className="flex items-center gap-2 font-bold text-slate-700 pt-4">
                    <input
                      type="checkbox"
                      checked={bomIsDefault}
                      onChange={(e) => setBomIsDefault(e.target.checked)}
                    />
                    Default Recipe for this Product
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Notes (optional)</label>
                  <input
                    value={bomNotes}
                    onChange={(e) => setBomNotes(e.target.value)}
                    placeholder="Any special instructions or remarks"
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase text-slate-500">Input Materials Required</span>
                    <button
                      type="button"
                      onClick={() => setBomInputs((p) => [...p, { item_id: "", quantity: "" }])}
                      className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Input
                    </button>
                  </div>
                  {bomInputs.map((row, idx) => (
                    <div key={idx} className="flex flex-wrap gap-2 items-center">
                      <select
                        required
                        value={row.item_id}
                        onChange={(e) =>
                          setBomInputs((p) => p.map((r, i) => (i === idx ? { ...r, item_id: e.target.value } : r)))
                        }
                        className="flex-1 min-w-52 border rounded-lg px-3 py-1.5 text-sm bg-white"
                      >
                        <option value="">Select raw / semi-finished item...</option>
                        {items.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.name} ({it.base_uom})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="any"
                        min="0.0001"
                        required
                        value={row.quantity}
                        onChange={(e) =>
                          setBomInputs((p) => p.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))
                        }
                        placeholder="Qty (e.g. 100 or 0.5)"
                        className="w-44 border rounded-lg px-3 py-1.5 text-sm"
                      />
                      {bomInputs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setBomInputs((p) => p.filter((_, i) => i !== idx))}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase text-slate-500">
                      Optional Secondary / Co-Product Outputs (e.g. 10 Half Sheets as separate item)
                    </span>
                    <button
                      type="button"
                      onClick={() => setBomCoOutputs((p) => [...p, { item_id: "", quantity: "" }])}
                      className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Co-Output
                    </button>
                  </div>
                  {bomCoOutputs.map((row, idx) => (
                    <div key={idx} className="flex flex-wrap gap-2 items-center">
                      <select
                        required
                        value={row.item_id}
                        onChange={(e) =>
                          setBomCoOutputs((p) => p.map((r, i) => (i === idx ? { ...r, item_id: e.target.value } : r)))
                        }
                        className="flex-1 min-w-52 border rounded-lg px-3 py-1.5 text-sm bg-white"
                      >
                        <option value="">Select co-product item...</option>
                        {items.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.name} ({it.base_uom})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="any"
                        min="0.0001"
                        required
                        value={row.quantity}
                        onChange={(e) =>
                          setBomCoOutputs((p) => p.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))
                        }
                        placeholder="Qty (e.g. 10)"
                        className="w-44 border rounded-lg px-3 py-1.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setBomCoOutputs((p) => p.filter((_, i) => i !== idx))}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
                  >
                    {bomEditId ? "Update BOM Recipe" : "Save BOM Recipe"}
                  </button>
                  {bomEditId && (
                    <button
                      type="button"
                      onClick={resetBomForm}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold hover:bg-slate-50"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>
            )}

            <div className="space-y-3">
              {boms.map((b) => (
                <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-extrabold text-slate-900">{b.product_name}</span>
                      <span className="ml-2 text-xs font-bold text-slate-500">[{b.name}]</span>
                      {b.is_default && (
                        <span className="ml-2 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          DEFAULT
                        </span>
                      )}
                      <span className="ml-2 text-xs font-extrabold text-blue-700">
                        → Produces {b.output_qty} {b.product_uom}
                      </span>
                    </div>
                    {canManageBOM && (
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openEditBom(b)}
                          className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm(`Deactivate BOM ${b.name} for ${b.product_name}?`)) return;
                            setErr("");
                            try {
                              await api.deleteBOM(b.id);
                              if (bomEditId === b.id) resetBomForm();
                              await loadAll();
                            } catch (e: unknown) {
                              setErr(e instanceof Error ? e.message : "Failed to delete BOM");
                            }
                          }}
                          className="text-xs font-bold text-red-600 hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="font-bold text-slate-500">Inputs:</span>
                    {b.inputs.map((inItem) => (
                      <span key={inItem.id} className="px-2 py-0.5 rounded bg-slate-100">
                        {inItem.item_name}: <strong>{inItem.quantity}</strong> {inItem.item_uom}
                      </span>
                    ))}
                    {b.co_outputs.length > 0 && (
                      <>
                        <span className="font-bold text-slate-500 ml-2">Co-Outputs:</span>
                        {b.co_outputs.map((co) => (
                          <span key={co.id} className="px-2 py-0.5 rounded bg-blue-50 text-blue-800">
                            +{co.quantity} {co.item_uom} {co.item_name}
                          </span>
                        ))}
                      </>
                    )}
                  </div>
                  {b.notes && (
                    <div className="text-xs text-slate-500 italic">Note: {b.notes}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ================================================================== */}
      {/* RECORD OUTPUT MODAL (WITH FULL + 1/2 HELPER & WASTAGE)             */}
      {/* ================================================================== */}
      {outputModalRun && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleRecordOutput} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-extrabold">Record Output — {outputModalRun.product_name}</h2>
              <button type="button" onClick={() => setOutputModalRun(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="text-xs text-slate-500">
              Batch: <strong>{outputModalRun.batch_no}</strong> • Expected: <strong>{outputModalRun.expected_output}</strong> • Already Stored: <strong>{outputModalRun.actual_good_qty}</strong>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-700">Quick Count (Full + 1/2 Pieces)</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Full Pieces</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={outFullCount}
                    onChange={(e) => {
                      setOutDirectGood("");
                      setOutFullCount(e.target.value);
                    }}
                    placeholder="e.g. 1000"
                    className="w-full border rounded-lg px-2.5 py-1.5 text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Half (1/2) Pieces</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={outHalfCount}
                    onChange={(e) => {
                      setOutDirectGood("");
                      setOutHalfCount(e.target.value);
                    }}
                    placeholder="e.g. 10 (= +5)"
                    className="w-full border rounded-lg px-2.5 py-1.5 text-sm bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Or Enter Exact Decimal Total ({outputModalRun.product_uom})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={outDirectGood !== "" ? outDirectGood : String(computedGoodOutput)}
                  onChange={(e) => setOutDirectGood(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm font-extrabold bg-white"
                />
              </div>
            </div>

            {(() => {
              const bom = boms.find((b) => b.id === outputModalRun.bom_id);
              if (!bom || bom.co_outputs.length === 0) return null;
              return (
                <div className="space-y-2 border-t pt-2">
                  <div className="text-xs font-bold text-slate-600">Secondary / Co-Product Outputs</div>
                  {bom.co_outputs.map((co) => (
                    <div key={co.id} className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{co.item_name} ({co.item_uom})</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={outCoQtys[co.item_id] ?? ""}
                        onChange={(e) => setOutCoQtys((p) => ({ ...p, [co.item_id]: e.target.value }))}
                        placeholder="0"
                        className="w-28 border rounded-lg px-2.5 py-1 text-sm"
                      />
                    </div>
                  ))}
                </div>
              );
            })()}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Wastage / Damaged Qty</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={outWastageQty}
                  onChange={(e) => setOutWastageQty(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Wastage Reason</label>
                <select
                  value={outWastageReason}
                  onChange={(e) => setOutWastageReason(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="sheet_damage">Sheet Damage</option>
                  <option value="trim_loss">Trim Loss</option>
                  <option value="machine_fault">Machine Fault</option>
                  <option value="operator_error">Operator Error</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Notes</label>
              <input
                value={outNotes}
                onChange={(e) => setOutNotes(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={() => setOutputModalRun(null)} className="flex-1 py-2 rounded-xl border font-bold text-sm">Cancel</button>
              <button type="submit" className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm">Save &amp; Store Inventory</button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================== */}
      {/* ADD EXTRA MATERIAL MODAL                                           */}
      {/* ================================================================== */}
      {addMatModalRun && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleAddMaterial} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-extrabold">Add Extra Material to {addMatModalRun.batch_no}</h2>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Material</label>
              <select
                required
                value={addMatItemId}
                onChange={(e) => setAddMatItemId(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
              >
                <option value="">Select item...</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>{it.name} ({it.base_uom})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Extra Qty Issued</label>
              <input type="number" step="any" min="0.0001" required value={addMatQty} onChange={(e) => setAddMatQty(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Increase Expected Output By (optional)</label>
              <input type="number" step="any" min="0" value={addMatExpected} onChange={(e) => setAddMatExpected(e.target.value)} placeholder="Leave 0 if replacing damaged raw" className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setAddMatModalRun(null)} className="flex-1 py-2 rounded-xl border font-bold text-sm">Cancel</button>
              <button type="submit" className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm">Issue Material</button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================== */}
      {/* OWNER-ONLY RESOLUTION MODAL                                        */}
      {/* ================================================================== */}
      {resolveModalRun && canResolve && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleResolveRun} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-slate-900" />
              Owner Verification — {resolveModalRun.batch_no}
            </h2>
            <div className="text-xs bg-slate-50 p-3 rounded-xl border space-y-1">
              <div>Expected Output: <strong>{resolveModalRun.expected_output}</strong></div>
              <div>Actual Good Stored: <strong>{resolveModalRun.actual_good_qty}</strong></div>
              <div>Staff Reported Wastage: <strong>{resolveModalRun.reported_wastage_qty}</strong> {resolveModalRun.wastage_reason ? `(${resolveModalRun.wastage_reason})` : ""}</div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Decision</label>
              <select
                value={resolveAction}
                onChange={(e) => setResolveAction(e.target.value as "accept_wastage" | "reject_wastage" | "accept_excess")}
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
              >
                {resolveModalRun.yield_status === "yellow_excess" ? (
                  <option value="accept_excess">Accept Extra Output Received (Clear Yellow → Green)</option>
                ) : (
                  <>
                    <option value="accept_wastage">Approve Damaged / Wastage (Clear Red → Green)</option>
                    <option value="reject_wastage">Reject Wastage Claim (Keep RED until resolved)</option>
                  </>
                )}
              </select>
            </div>

            {resolveAction === "accept_wastage" && (
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Approved Wastage Qty</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={resolveWastageQty}
                  onChange={(e) => setResolveWastageQty(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm font-bold"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Owner Notes</label>
              <input
                value={resolveNotes}
                onChange={(e) => setResolveNotes(e.target.value)}
                placeholder="Reason / verification comment"
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={() => setResolveModalRun(null)} className="flex-1 py-2 rounded-xl border font-bold text-sm">Cancel</button>
              <button type="submit" className="flex-1 py-2 rounded-xl bg-slate-900 text-white font-bold text-sm">Confirm Resolution</button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}