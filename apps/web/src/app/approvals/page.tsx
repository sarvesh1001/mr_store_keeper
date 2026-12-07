"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { QueuedOperation } from "@mr-store/offline-sync";
import { hasAnyPerm, hasPerm } from "@mr-store/permissions";
import {
  PERMS,
  type ApprovalRequest,
  type BatchChoice,
  type CostCenter,
  type OutputEntry,
  type StockTakeSession,
  type StoreNotification,
} from "@mr-store/shared-types";
import { AppShell } from "../../components/AppShell";
import { useWebAuth } from "../../context/WebAuthContext";

const PRICE_VENDOR_ROLES = new Set(["owner", "admin", "supervisor"]);

const todayISO = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const VARIANCE_REASONS = [
  "unknown",
  "damaged",
  "expired",
  "over_issue",
  "scrap",
  "correction",
  "unrecorded_issue",
  "unrecorded_receipt",
] as const;

type ApprovalsTab =
  | "approvals"
  | "stocktakes"
  | "output"
  | "notifications"
  | "sync_queue";

export default function ApprovalsPage() {
  const {
    api,
    actor,
    locations,
    selectedLocation,
    storage,
    syncEngine,
    isOnline,
    refreshQueueCounts,
    syncNow,
  } = useWebAuth();

  const roleName = (actor?.role_name ?? "").toLowerCase();
  const isPerson = roleName === "person";
  const canSeePrices = PRICE_VENDOR_ROLES.has(roleName);

  const [tab, setTab] = useState<ApprovalsTab>(
    isPerson ? "notifications" : "approvals",
  );
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [sessions, setSessions] = useState<StockTakeSession[]>([]);
  const [selectedSession, setSelectedSession] =
    useState<StockTakeSession | null>(null);
  const [outputs, setOutputs] = useState<OutputEntry[]>([]);
  const [lines, setLines] = useState<CostCenter[]>([]);
  const [notifications, setNotifications] = useState<StoreNotification[]>([]);
  const [batches, setBatches] = useState<BatchChoice[]>([]);
  const [pendingOps, setPendingOps] = useState<QueuedOperation[]>([]);
  const [rejectedOps, setRejectedOps] = useState<QueuedOperation[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Start Stock Take form
  const [stGodownId, setStGodownId] = useState<number>(0);
  const [stNotes, setStNotes] = useState("");
  const [startingSt, setStartingSt] = useState(false);

  // Editable counts for open Stock Take session
  const [lineEdits, setLineEdits] = useState<
    Record<string, { counted: string; reason: string; notes: string }>
  >({});
  const [savingStLines, setSavingStLines] = useState(false);

  // Production output form
  const [outLineId, setOutLineId] = useState("");
  const [outDate, setOutDate] = useState(todayISO);
  const [outShift, setOutShift] = useState("day");
  const [outStyle, setOutStyle] = useState("");
  const [outBatchNo, setOutBatchNo] = useState("");
  const [outProd, setOutProd] = useState("100");
  const [outRej, setOutRej] = useState("0");

  // Edit-output modal state
  const [editingOutput, setEditingOutput] = useState<OutputEntry | null>(null);
  const [editProd, setEditProd] = useState("");
  const [editRej, setEditRej] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const perms = actor?.permissions;
  const canApprovals = hasAnyPerm(perms, [
    PERMS.STORE_ISSUE_APPROVE,
    PERMS.STORE_ADJUSTMENT_APPROVE,
    PERMS.STORE_COUNT_APPROVE,
  ]);
  const canStockTakes = hasAnyPerm(perms, [
    PERMS.STORE_COUNT_VIEW_OWN,
    PERMS.STORE_COUNT_CREATE,
    PERMS.STORE_COUNT_APPROVE,
  ]);
  const canOutputView = hasPerm(perms, PERMS.STORE_OUTPUT_VIEW);
  const canOutputTab = hasAnyPerm(perms, [
    PERMS.STORE_OUTPUT_VIEW,
    PERMS.STORE_OUTPUT_CREATE,
  ]);
  const canCostCenters = hasPerm(perms, PERMS.STORE_DEPARTMENT_VIEW);

  const visibleTabs = useMemo(() => {
    if (isPerson) {
      return [["notifications", "Notifications"]] as Array<
        readonly [ApprovalsTab, string]
      >;
    }

    const list: Array<readonly [ApprovalsTab, string]> = [];

    if (canApprovals) {
      list.push(["approvals", "Approvals Inbox"]);
    }
    if (canStockTakes) {
      list.push(["stocktakes", "Stock Takes"]);
    }
    if (canOutputTab) {
      list.push(["output", "Production Output"]);
    }
    list.push(["notifications", "Notifications"]);
    list.push([
      "sync_queue",
      `Offline Queue${
        pendingOps.length + rejectedOps.length > 0
          ? ` (${pendingOps.length + rejectedOps.length})`
          : ""
      }`,
    ]);

    return list;
  }, [
    canApprovals,
    canOutputTab,
    canStockTakes,
    isPerson,
    pendingOps.length,
    rejectedOps.length,
  ]);

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some(([k]) => k === tab)) {
      setTab(visibleTabs[0][0]);
    }
  }, [tab, visibleTabs]);

  useEffect(() => {
    const defLoc =
      selectedLocation !== "ALL"
        ? Number(selectedLocation)
        : locations[0]?.id ?? 0;
    setStGodownId(defLoc);
  }, [locations, selectedLocation]);

  const loadLocalQueue = useCallback(async () => {
    try {
      const [pend, rej] = await Promise.all([
        storage.listPendingOperations(),
        storage.listRejectedOperations(),
      ]);
      setPendingOps(pend);
      setRejectedOps(rej);
    } catch {
      // ignore IDB errors
    }
  }, [storage]);

  const loadOfflineLines = useCallback(async () => {
    const ccs = await storage.getCostCenters();
    setLines(
      ccs.filter(
        (c) =>
          c.type === "line" || c.type === "department" || c.type === "machine",
      ),
    );
  }, [storage]);

  const loadAll = useCallback(async () => {
    if (!actor) return;
    setErr("");
    await loadLocalQueue();

    if (!isOnline) {
      await loadOfflineLines();
      return;
    }

    const isNetworkError = (reason: unknown) =>
      !(reason instanceof Error && reason.name === "ApiError");

    try {
      const [arRes, stRes, oeRes, notifRes, ccRes, batchRes] =
        await Promise.allSettled([
          !isPerson && canApprovals
            ? api.listApprovals({ limit: 50 })
            : Promise.resolve(null),
          !isPerson && canStockTakes
            ? api.listStockTakes({ limit: 50 }, selectedLocation)
            : Promise.resolve(null),
          !isPerson && canOutputView
            ? api.listOutputEntries({ limit: 50 })
            : Promise.resolve(null),
          api.listNotifications({ limit: 50 }),
          !isPerson && canCostCenters
            ? api.listCostCenters()
            : Promise.resolve(null),
          !isPerson && canOutputTab ? api.listBatches() : Promise.resolve([]),
        ]);

      if (notifRes.status === "rejected" && isNetworkError(notifRes.reason)) {
        await loadOfflineLines();
        return;
      }

      if (arRes.status === "fulfilled" && arRes.value) {
        setApprovals(arRes.value.items);
      } else {
        setApprovals([]);
      }

      if (stRes.status === "fulfilled" && stRes.value) {
        setSessions(stRes.value.items);
      } else {
        setSessions([]);
      }

      if (oeRes.status === "fulfilled" && oeRes.value) {
        setOutputs(oeRes.value.items);
      } else {
        setOutputs([]);
      }

      if (notifRes.status === "fulfilled") {
        setNotifications(notifRes.value.items);
      }

      if (ccRes.status === "fulfilled" && ccRes.value) {
        setLines(
          ccRes.value.filter(
            (c) =>
              c.type === "line" ||
              c.type === "department" ||
              c.type === "machine",
          ),
        );
      } else {
        await loadOfflineLines();
      }

      if (batchRes.status === "fulfilled") {
        setBatches(batchRes.value);
      }

      const coreErrors = [arRes, stRes, oeRes, notifRes].filter(
        (r): r is PromiseRejectedResult => r.status === "rejected",
      );
      if (coreErrors.length > 0) {
        setErr(
          coreErrors[0].reason instanceof Error
            ? coreErrors[0].reason.message
            : "Failed to load",
        );
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load");
    }
  }, [
    actor,
    api,
    canApprovals,
    canCostCenters,
    canOutputTab,
    canOutputView,
    canStockTakes,
    isOnline,
    isPerson,
    loadLocalQueue,
    loadOfflineLines,
    selectedLocation,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const visibleApprovals = useMemo(() => {
    if (selectedLocation === "ALL") return approvals;
    return approvals.filter(
      (a) => String(a.godown_id) === String(selectedLocation),
    );
  }, [approvals, selectedLocation]);

  const handleApprove = async (id: string) => {
    if (!isOnline) {
      setErr("Approvals require an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.approveRequest(id, "Approved via Web");
      setMsg("Approval completed.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Approve failed");
    }
  };

  const handleReject = async (id: string) => {
    if (!isOnline) {
      setErr("Rejecting approvals requires an internet connection.");
      return;
    }
    const reason = prompt("Enter rejection reason:");
    if (!reason) return;
    setErr("");
    try {
      await api.rejectRequest(id, reason);
      setMsg("Request rejected & reversed.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Reject failed");
    }
  };

  const hydrateLineEdits = (sess: StockTakeSession) => {
    const next: Record<
      string,
      { counted: string; reason: string; notes: string }
    > = {};
    for (const l of sess.lines ?? []) {
      next[l.item_id] = {
        counted: String(l.counted_qty),
        reason: l.reason_code ?? "unknown",
        notes: l.notes ?? "",
      };
    }
    setLineEdits(next);
  };

  const inspectStockTake = async (sess: StockTakeSession) => {
    if (!isOnline) {
      setErr("Inspecting server stock take sessions requires internet.");
      return;
    }
    setErr("");
    try {
      const full = await api.getStockTake(sess.id, sess.godown_id);
      setSelectedSession(full);
      hydrateLineEdits(full);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load lines");
    }
  };

  const startOfflineStockTake = async () => {
    const [items, balances] = await Promise.all([
      storage.getItems(),
      storage.getStockBalances(stGodownId),
    ]);
    const balMap = new Map(balances.map((b) => [b.item_id, b.qty_on_hand]));
    const loc = locations.find((l) => l.id === stGodownId);

    const offlineSession: StockTakeSession = {
      id: "offline-draft",
      company_id: 0,
      godown_id: stGodownId,
      godown_name: loc?.name ?? `Godown #${stGodownId}`,
      started_by: actor?.username ?? "",
      started_by_name: actor?.username ?? "You",
      started_at: new Date().toISOString(),
      status: "open",
      notes: stNotes.trim() || undefined,
      total_items: items.length,
      variance_items: 0,
      lines: items.map((it) => {
        const expected = balMap.get(it.id) ?? 0;
        return {
          id: `offline-${it.id}`,
          session_id: "offline-draft",
          item_id: it.id,
          item_name: it.name,
          base_uom: it.base_uom,
          expected_qty: expected,
          counted_qty: expected,
          variance_qty: 0,
        };
      }),
    };

    setStNotes("");
    setSelectedSession(offlineSession);
    hydrateLineEdits(offlineSession);
    setMsg(
      `Started offline stock take for ${offlineSession.godown_name}. Enter counts and submit to queue.`,
    );
  };

  const handleStartStockTake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stGodownId) return;
    setErr("");
    setMsg("");
    setStartingSt(true);

    try {
      if (!isOnline) {
        await startOfflineStockTake();
        return;
      }
      const created = await api.startStockTake(
        { preload_items: true, notes: stNotes.trim() || undefined },
        stGodownId,
      );
      setStNotes("");
      setMsg(
        `Started stock take in ${created.godown_name}. Enter physical counts and submit.`,
      );
      setSelectedSession(created);
      hydrateLineEdits(created);
      await loadAll();
    } catch (e: unknown) {
      if (!(e instanceof Error && e.name === "ApiError")) {
        await startOfflineStockTake();
        return;
      }
      setErr(e.message || "Failed to start stock take");
    } finally {
      setStartingSt(false);
    }
  };

  const buildEditedLinesPayload = () => {
    if (!selectedSession) return [];
    return (selectedSession.lines ?? []).map((l) => {
      const ed = lineEdits[l.item_id];
      const counted = Number(ed?.counted ?? l.counted_qty);
      const hasVar = Math.abs(counted - l.expected_qty) > 0.00001;
      return {
        item_id: l.item_id,
        counted_qty: counted,
        reason_code: hasVar ? ed?.reason || "unknown" : undefined,
        notes: ed?.notes?.trim() || undefined,
      };
    });
  };

  const saveOpenSessionLines = async (): Promise<StockTakeSession | null> => {
    if (!selectedSession) return null;
    const payloadLines = buildEditedLinesPayload();
    const updated = await api.upsertStockTakeLines(
      selectedSession.id,
      payloadLines,
      selectedSession.godown_id,
    );
    setSelectedSession(updated);
    hydrateLineEdits(updated);
    return updated;
  };

  const handleSaveCounts = async () => {
    if (!selectedSession) return;
    if (!isOnline || selectedSession.id === "offline-draft") {
      setMsg(
        "Counts kept in draft. Click 'Submit for Approval' to queue offline.",
      );
      return;
    }
    setErr("");
    setMsg("");
    setSavingStLines(true);
    try {
      await saveOpenSessionLines();
      setMsg("Physical counts saved.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save counts");
    } finally {
      setSavingStLines(false);
    }
  };

  const handleSubmitCounts = async () => {
    if (!selectedSession) return;
    setErr("");
    setMsg("");
    setSavingStLines(true);

    const queueOfflineStockTake = async () => {
      const payloadLines = buildEditedLinesPayload();
      await syncEngine.queueStockTakeSync({
        godownId: selectedSession.godown_id,
        notes: selectedSession.notes,
        preloadItems: false,
        lines: payloadLines,
        submit: true,
        summaryLabel: `Stock Take (${selectedSession.godown_name}, ${payloadLines.length} items)`,
      });
      await refreshQueueCounts();
      await loadLocalQueue();
      setSelectedSession(null);
      setMsg("Stock take saved offline — queued to sync automatically.");
    };

    try {
      if (!isOnline || selectedSession.id === "offline-draft") {
        await queueOfflineStockTake();
        return;
      }
      await saveOpenSessionLines();
      await api.submitStockTake(
        selectedSession.id,
        selectedSession.notes,
        selectedSession.godown_id,
      );
      setMsg("Stock take submitted for manager approval.");
      setSelectedSession(null);
      await loadAll();
    } catch (e: unknown) {
      if (!(e instanceof Error && e.name === "ApiError")) {
        await queueOfflineStockTake();
        return;
      }
      setErr(e.message || "Failed to submit stock take");
    } finally {
      setSavingStLines(false);
    }
  };

  const startEditOutput = (o: OutputEntry) => {
    setEditingOutput(o);
    setEditProd(String(o.quantity_produced));
    setEditRej(String(o.quantity_rejected));
    setEditNotes(o.notes ?? "");
  };

  const handleUpdateOutput = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOutput) return;
    if (!isOnline) {
      setErr("Editing existing output entries requires an internet connection.");
      return;
    }
    setErr("");
    try {
      await api.updateOutputEntry(editingOutput.id, {
        quantity_produced: Number(editProd),
        quantity_rejected: Number(editRej),
        notes: editNotes.trim() || undefined,
      });
      setMsg("Production output updated.");
      setEditingOutput(null);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update output");
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold text-slate-900">
          {isPerson ? "Notifications" : "Approvals, Stock Takes & Output"}
        </h1>

        {!isOnline && !isPerson && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold">
            You are offline. You can start &amp; submit Stock Takes and record
            Production Output — they will queue locally and sync automatically
            when online.
          </div>
        )}

        {!isPerson && rejectedOps.length > 0 && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-300 flex flex-wrap items-center justify-between gap-2 text-red-800 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {rejectedOps.length} offline operation(s) were rejected by the
                server and need attention.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTab("sync_queue")}
              className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold"
            >
              Review Queue
            </button>
          </div>
        )}

        {msg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
            {msg}
          </div>
        )}
        {err && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
            {err}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {visibleTabs.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`px-4 py-2 rounded-xl text-sm font-bold ${
                tab === k
                  ? "bg-slate-900 text-white"
                  : k === "sync_queue" && rejectedOps.length > 0
                    ? "bg-red-50 border border-red-300 text-red-700"
                    : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {!isPerson && tab === "approvals" && canApprovals && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">Type</th>
                  <th className="px-4 py-3 text-left">Details</th>
                  <th className="px-4 py-3 text-left">Requested By</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleApprovals.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      {isOnline
                        ? "No approval requests in this scope."
                        : "Approval inbox requires an internet connection."}
                    </td>
                  </tr>
                ) : (
                  visibleApprovals.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-bold uppercase text-xs">
                        {a.request_type.replace("_", " ")}
                      </td>
                      <td className="px-4 py-3">
                        {a.item_name ?? "Stock Take"}{" "}
                        {a.quantity ? `• ${a.quantity}` : ""}{" "}
                        {a.godown_name ? `(${a.godown_name})` : ""}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {a.requested_by_name}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-bold uppercase ${
                            a.status === "pending"
                              ? "bg-amber-100 text-amber-800"
                              : a.status === "approved"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-700"
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {a.status === "pending" && (
                          <>
                            <button
                              disabled={!isOnline}
                              onClick={() => handleApprove(a.id)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-40"
                            >
                              Approve
                            </button>
                            <button
                              disabled={!isOnline}
                              onClick={() => handleReject(a.id)}
                              className="px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-bold disabled:opacity-40"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {!isPerson && tab === "stocktakes" && canStockTakes && (
          <div className="space-y-4">
            {hasPerm(perms, PERMS.STORE_COUNT_CREATE) && (
              <form
                onSubmit={handleStartStockTake}
                className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-end gap-3"
              >
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Godown
                  </label>
                  <select
                    value={stGodownId}
                    onChange={(e) => setStGodownId(Number(e.target.value))}
                    className="border rounded-lg px-3 py-1.5 text-sm"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex-1 min-w-52">
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Notes (optional)
                  </label>
                  <input
                    value={stNotes}
                    onChange={(e) => setStNotes(e.target.value)}
                    placeholder="e.g. Monthly physical audit"
                    className="w-full border rounded-lg px-3 py-1.5 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={startingSt || !stGodownId}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />{" "}
                  {startingSt
                    ? "Starting..."
                    : isOnline
                      ? "Start Stock Take"
                      : "Start Offline Stock Take"}
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h2 className="font-bold text-slate-900">
                  Stock Take Sessions
                </h2>
                {sessions.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    {isOnline
                      ? "No stock take sessions yet."
                      : "Start an offline stock take above to count items without internet."}
                  </p>
                ) : (
                  sessions.map((s) => (
                    <div
                      key={s.id}
                      onClick={() => void inspectStockTake(s)}
                      className={`p-3 rounded-xl border cursor-pointer flex justify-between items-center ${
                        selectedSession?.id === s.id
                          ? "border-blue-400 bg-blue-50/40"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div>
                        <div className="font-bold text-sm">
                          {s.godown_name} — {s.started_by_name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {s.total_items} items • {s.variance_items} variances •{" "}
                          {new Date(s.started_at).toLocaleDateString()}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-bold uppercase">
                        {s.status}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                {!selectedSession ? (
                  <p className="text-sm text-slate-500">
                    Click a session on the left (or start a new one) to count
                    lines &amp; variances.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <h3 className="font-bold">
                        {selectedSession.godown_name} ({selectedSession.status})
                      </h3>
                      {selectedSession.status === "open" &&
                        hasPerm(perms, PERMS.STORE_COUNT_CREATE) && (
                          <div className="flex gap-2">
                            {isOnline &&
                              selectedSession.id !== "offline-draft" && (
                                <button
                                  type="button"
                                  disabled={savingStLines}
                                  onClick={() => void handleSaveCounts()}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-800 text-xs font-bold disabled:opacity-50"
                                >
                                  Save Counts
                                </button>
                              )}
                            <button
                              type="button"
                              disabled={savingStLines}
                              onClick={() => void handleSubmitCounts()}
                              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold disabled:opacity-50"
                            >
                              {isOnline && selectedSession.id !== "offline-draft"
                                ? "Submit for Approval"
                                : "Queue Offline Submit"}
                            </button>
                          </div>
                        )}
                      {selectedSession.status === "submitted" &&
                        hasPerm(perms, PERMS.STORE_COUNT_APPROVE) && (
                          <div className="space-x-2">
                            <button
                              disabled={!isOnline}
                              onClick={async () => {
                                await api.approveStockTake(
                                  selectedSession.id,
                                  selectedSession.godown_id,
                                );
                                setMsg(
                                  "Stock take approved & balances updated.",
                                );
                                setSelectedSession(null);
                                await loadAll();
                              }}
                              className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-40"
                            >
                              Approve
                            </button>
                            <button
                              disabled={!isOnline}
                              onClick={async () => {
                                const r = prompt("Rejection reason:");
                                if (!r) return;
                                await api.rejectStockTake(
                                  selectedSession.id,
                                  r,
                                  selectedSession.godown_id,
                                );
                                setMsg("Stock take rejected.");
                                setSelectedSession(null);
                                await loadAll();
                              }}
                              className="px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-bold disabled:opacity-40"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                    </div>

                    <div className="divide-y divide-slate-100 text-xs max-h-[60vh] overflow-y-auto">
                      {(selectedSession.lines ?? []).map((l) => {
                        const isOpen =
                          selectedSession.status === "open" &&
                          hasPerm(perms, PERMS.STORE_COUNT_CREATE);
                        const ed = lineEdits[l.item_id] ?? {
                          counted: String(l.counted_qty),
                          reason: l.reason_code ?? "unknown",
                          notes: l.notes ?? "",
                        };
                        const liveCounted = isOpen
                          ? Number(ed.counted || 0)
                          : l.counted_qty;
                        const liveVar = Number(
                          (liveCounted - l.expected_qty).toFixed(4),
                        );

                        return (
                          <div
                            key={l.id}
                            className="py-2.5 flex flex-wrap justify-between items-center gap-2"
                          >
                            <div>
                              <div className="font-bold text-slate-900">
                                {l.item_name}
                              </div>
                              <div className="text-slate-500">
                                Expected: {l.expected_qty} {l.base_uom}
                                {!isOpen && l.reason_code
                                  ? ` • ${l.reason_code}`
                                  : ""}
                              </div>
                            </div>

                            {isOpen ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={ed.counted}
                                  onChange={(e) =>
                                    setLineEdits((prev) => ({
                                      ...prev,
                                      [l.item_id]: {
                                        ...ed,
                                        counted: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-20 border rounded px-2 py-1 text-right font-bold"
                                />
                                {Math.abs(liveVar) > 0.00001 && (
                                  <select
                                    value={ed.reason}
                                    onChange={(e) =>
                                      setLineEdits((prev) => ({
                                        ...prev,
                                        [l.item_id]: {
                                          ...ed,
                                          reason: e.target.value,
                                        },
                                      }))
                                    }
                                    className="border rounded px-2 py-1 text-xs bg-white"
                                  >
                                    {VARIANCE_REASONS.map((r) => (
                                      <option key={r} value={r}>
                                        {r}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <span
                                  className={`font-bold w-16 text-right ${
                                    liveVar === 0
                                      ? "text-emerald-700"
                                      : "text-red-600"
                                  }`}
                                >
                                  {liveVar > 0 ? `+${liveVar}` : liveVar}
                                </span>
                              </div>
                            ) : (
                              <span
                                className={`font-bold ${
                                  l.variance_qty === 0
                                    ? "text-emerald-700"
                                    : "text-red-600"
                                }`}
                              >
                                {l.variance_qty > 0
                                  ? `+${l.variance_qty}`
                                  : l.variance_qty}{" "}
                                {l.base_uom}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {!isPerson && tab === "output" && canOutputTab && (
          <div className="space-y-4">
            {hasPerm(perms, PERMS.STORE_OUTPUT_CREATE) && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErr("");
                  setMsg("");

                  const payload = {
                    line_id: outLineId,
                    entry_date: outDate,
                    shift: outShift,
                    style_code: outStyle || undefined,
                    batch_no: outBatchNo.trim() || undefined,
                    quantity_produced: Number(outProd),
                    quantity_rejected: Number(outRej),
                  };

                  const queueOffline = async () => {
                    const targetGodownId =
                      selectedLocation !== "ALL"
                        ? Number(selectedLocation)
                        : locations[0]?.id ?? actor?.primary_location_id ?? 0;
                    const lineName =
                      lines.find((l) => l.id === outLineId)?.name ?? "Line";
                    await syncEngine.queueProductionOutput({
                      godownId: targetGodownId,
                      payload,
                      summaryLabel: `Output ${payload.quantity_produced} units on ${lineName}`,
                    });
                    await refreshQueueCounts();
                    await loadLocalQueue();
                    setOutBatchNo("");
                    setMsg(
                      "Production output saved offline — queued to sync automatically.",
                    );
                  };

                  if (!isOnline) {
                    try {
                      await queueOffline();
                    } catch (offlineErr: unknown) {
                      setErr(
                        offlineErr instanceof Error
                          ? offlineErr.message
                          : "Failed to queue offline",
                      );
                    }
                    return;
                  }

                  try {
                    await api.createOutputEntry(payload);
                    setMsg("Production output recorded.");
                    setOutBatchNo("");
                    await loadAll();
                  } catch (e: unknown) {
                    if (!(e instanceof Error && e.name === "ApiError")) {
                      await queueOffline();
                      return;
                    }
                    setErr(e.message || "Failed to save output");
                  }
                }}
                className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-end gap-3"
              >
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Line
                  </label>
                  <select
                    required
                    value={outLineId}
                    onChange={(e) => setOutLineId(e.target.value)}
                    className="border rounded-lg px-3 py-1.5 text-sm"
                  >
                    <option value="">Choose line...</option>
                    {lines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={outDate}
                    onChange={(e) => setOutDate(e.target.value)}
                    className="border rounded-lg px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Shift
                  </label>
                  <select
                    value={outShift}
                    onChange={(e) => setOutShift(e.target.value)}
                    className="border rounded-lg px-3 py-1.5 text-sm"
                  >
                    <option value="day">day</option>
                    <option value="night">night</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Style
                  </label>
                  <input
                    value={outStyle}
                    onChange={(e) => setOutStyle(e.target.value)}
                    placeholder="SHIRT-101"
                    className="border rounded-lg px-3 py-1.5 text-sm w-28"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Batch No (links material cost)
                  </label>
                  <input
                    list="output-batches"
                    value={outBatchNo}
                    onChange={(e) => setOutBatchNo(e.target.value)}
                    placeholder="Pick or type batch..."
                    className="border rounded-lg px-3 py-1.5 text-sm w-44"
                  />
                  <datalist id="output-batches">
                    {batches.map((b) => (
                      <option key={b.batch_no} value={b.batch_no}>
                        {b.items_count} items
                        {canSeePrices ? ` • ₹${b.total_issued_value}` : ""}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Produced
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={outProd}
                    onChange={(e) => setOutProd(e.target.value)}
                    className="border rounded-lg px-3 py-1.5 text-sm w-24"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Rejected
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={outRej}
                    onChange={(e) => setOutRej(e.target.value)}
                    className="border rounded-lg px-3 py-1.5 text-sm w-24"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold"
                >
                  + Record Output
                </button>
              </form>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Line</th>
                    <th className="px-4 py-3 text-left">Batch No</th>
                    <th className="px-4 py-3 text-left">Shift / Style</th>
                    <th className="px-4 py-3 text-right">Produced</th>
                    <th className="px-4 py-3 text-right">Rejected</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {outputs.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-2.5">{o.entry_date}</td>
                      <td className="px-4 py-2.5 font-bold">{o.line_name}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                        {o.batch_no ?? (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {o.shift ?? "—"}{" "}
                        {o.style_code ? `• ${o.style_code}` : ""}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                        {o.quantity_produced}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-red-600">
                        {o.quantity_rejected}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {hasPerm(perms, PERMS.STORE_OUTPUT_CREATE) && (
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() => startEditOutput(o)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "notifications" && (
          <div className="space-y-3">
            <button
              disabled={!isOnline}
              onClick={async () => {
                await api.markAllNotificationsRead();
                await loadAll();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold disabled:opacity-40"
            >
              Mark All Read
            </button>
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {notifications.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  {isOnline
                    ? "No notifications."
                    : "Notifications require an internet connection."}
                </p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    onClick={async () => {
                      if (!n.is_read && isOnline) {
                        await api.markNotificationRead(n.id);
                        await loadAll();
                      }
                    }}
                    className={`p-4 cursor-pointer ${
                      !n.is_read ? "bg-blue-50/60" : ""
                    }`}
                  >
                    <div className="flex justify-between">
                      <span className="font-bold text-sm">{n.title}</span>
                      <span className="text-xs text-slate-400">
                        {new Date(n.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{n.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {!isPerson && tab === "sync_queue" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900">
                Offline Sync Queue &amp; Needs Attention
              </h2>
              <button
                type="button"
                disabled={!isOnline}
                onClick={async () => {
                  await syncNow(false);
                  await loadAll();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold disabled:opacity-40"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Sync Now
              </button>
            </div>

            {rejectedOps.length > 0 && (
              <div className="bg-white rounded-2xl border border-red-200 divide-y divide-red-100">
                <div className="px-4 py-2.5 bg-red-50 text-xs font-extrabold uppercase text-red-700">
                  Rejected by Server ({rejectedOps.length})
                </div>
                {rejectedOps.map((op) => (
                  <div
                    key={op.client_txn_id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-slate-900">
                        {op.summary_label}
                      </div>
                      <div className="text-xs text-red-600 font-semibold mt-0.5">
                        {op.error_code ?? "REJECTED"}:{" "}
                        {op.error_message ?? "Failed to sync"}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {op.op_type} •{" "}
                        {new Date(op.device_timestamp).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await storage.retryRejectedOperation(
                            op.client_txn_id,
                          );
                          await refreshQueueCounts();
                          await loadLocalQueue();
                          if (isOnline) await syncNow(false);
                          await loadLocalQueue();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await storage.dismissRejectedOperation(
                            op.client_txn_id,
                          );
                          await refreshQueueCounts();
                          await loadLocalQueue();
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-bold"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              <div className="px-4 py-2.5 bg-slate-50 text-xs font-extrabold uppercase text-slate-500">
                Pending Upload ({pendingOps.length})
              </div>
              {pendingOps.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  No pending offline entries.
                </p>
              ) : (
                pendingOps.map((op) => (
                  <div
                    key={op.client_txn_id}
                    className="p-4 flex justify-between items-center gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-slate-900">
                        {op.summary_label}
                      </div>
                      <div className="text-xs text-slate-500">
                        {op.op_type} •{" "}
                        {new Date(op.device_timestamp).toLocaleString()}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-xs font-bold uppercase">
                      {op.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Edit Output Modal */}
      {editingOutput && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleUpdateOutput}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h2 className="text-lg font-extrabold">Edit Production Output</h2>
            <p className="text-xs text-slate-500">
              {editingOutput.entry_date} • {editingOutput.line_name}
              {editingOutput.batch_no
                ? ` • Batch ${editingOutput.batch_no}`
                : ""}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Produced
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editProd}
                  onChange={(e) => setEditProd(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Rejected
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editRej}
                  onChange={(e) => setEditRej(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Notes
              </label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Optional note..."
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingOutput(null)}
                className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}