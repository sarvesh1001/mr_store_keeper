"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import { hasAnyPerm, hasPerm } from "@mr-store/permissions";
import {
  PERMS,
  type BatchChoice,
  type CostCenter,
  type Item,
  type ItemVendor,
  type Person,
  type ReorderRule,
  type StockBalance,
  type StockTransaction,
  type StoreLocation,
  type Vendor,
} from "@mr-store/shared-types";
import { AppShell } from "../../components/AppShell";
import {
  BulkSetupPanel,
  type BulkTemplateColumn,
} from "../../components/BulkSetupPanel";
import { useWebAuth } from "../../context/WebAuthContext";

const PAGE_SIZE = 50;
const PRICE_VENDOR_ROLES = new Set(["owner", "admin", "supervisor"]);

type StockTab = "balances" | "ledger" | "reorder";

const todayISO = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export default function StockPage() {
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
  const canSeeVendors = PRICE_VENDOR_ROLES.has(roleName);

  const [tab, setTab] = useState<StockTab>(isPerson ? "ledger" : "balances");
  const [balances, setBalances] = useState<StockBalance[]>([]);
  const [txns, setTxns] = useState<StockTransaction[]>([]);
  const [txnTotal, setTxnTotal] = useState(0);
  const [txnHasNext, setTxnHasNext] = useState(false);
  const [txnHasPrev, setTxnHasPrev] = useState(false);
  const [txnOffset, setTxnOffset] = useState(0);

  const [rules, setRules] = useState<ReorderRule[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [persons, setPersons] = useState<Person[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [allLocations, setAllLocations] = useState<StoreLocation[]>([]);
  const [batches, setBatches] = useState<BatchChoice[]>([]);

  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);

  // SQL-backed Ledger filters
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [appliedLedgerSearch, setAppliedLedgerSearch] = useState("");
  const [ledgerItemId, setLedgerItemId] = useState("");
  const [batchFilter, setBatchFilter] = useState("");
  const [appliedBatchFilter, setAppliedBatchFilter] = useState("");
  const [txnTypeFilter, setTxnTypeFilter] = useState("");

  // Reorder search
  const [ruleSearch, setRuleSearch] = useState("");

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Quick stock action modal
  const [actionMode, setActionMode] = useState<
    "receive" | "issue" | "return" | "adjust" | "transfer" | null
  >(null);
  const [formGodownId, setFormGodownId] = useState<number>(0);
  const [formToGodownId, setFormToGodownId] = useState<number>(0);
  const [formItemId, setFormItemId] = useState("");
  const [formQty, setFormQty] = useState("1");
  const [formRate, setFormRate] = useState("");
  const [formVendorId, setFormVendorId] = useState("");
  const [receiveItemVendors, setReceiveItemVendors] = useState<ItemVendor[]>([]);
  const [modalBalances, setModalBalances] = useState<StockBalance[]>([]);
  const [formIssuedToType, setFormIssuedToType] = useState("person");
  const [formIssuedToId, setFormIssuedToId] = useState("");
  const [formCostCenterId, setFormCostCenterId] = useState("");
  const [formRefNo, setFormRefNo] = useState("");
  const [formNotes, setFormNotes] = useState("");

  // Always-filled batch date + batch no.
  const [formBatchDate, setFormBatchDate] = useState(todayISO);
  const [formBatchNo, setFormBatchNo] = useState("");

  const [formDirection, setFormDirection] = useState<"in" | "out">("out");
  const [formReason, setFormReason] = useState("damaged");
  const [formReturnReason, setFormReturnReason] = useState("over_issue");

  // Reorder rule form
  const [ruleGodownId, setRuleGodownId] = useState<number>(0);
  const [ruleItemId, setRuleItemId] = useState("");
  const [rulePoint, setRulePoint] = useState("10");
  const [ruleMax, setRuleMax] = useState("");
  const [ruleLead, setRuleLead] = useState("");

  const perms = actor?.permissions;
  const canViewLedger = hasAnyPerm(perms, [
    PERMS.STORE_ISSUE_VIEW_ALL,
    PERMS.STORE_ISSUE_VIEW_OWN,
  ]);
  const canViewReorder = hasPerm(perms, PERMS.STORE_REORDER_VIEW);
  const canViewItems = hasPerm(perms, PERMS.STORE_ITEM_VIEW);
  const canViewBatches = hasPerm(perms, PERMS.STORE_OUTPUT_VIEW);

  const visibleTabs = useMemo<StockTab[]>(() => {
    if (isPerson) return ["ledger"];
    const list: StockTab[] = ["balances"];
    if (canViewLedger) list.push("ledger");
    if (canViewReorder) list.push("reorder");
    return list;
  }, [isPerson, canViewLedger, canViewReorder]);

  useEffect(() => {
    if (isPerson) {
      if (tab !== "ledger") {
        setTab("ledger");
      }
      return;
    }
    if (!visibleTabs.includes(tab)) {
      setTab("balances");
    }
  }, [isPerson, tab, visibleTabs]);

  const destinationLocations = useMemo(
    () => (allLocations.length > 0 ? allLocations : locations),
    [allLocations, locations],
  );

  const transferDestinations = useMemo(
    () => destinationLocations.filter((l) => l.id !== formGodownId),
    [destinationLocations, formGodownId],
  );

  const buildBatchCode = (dateStr: string, rawCode: string): string | undefined => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return undefined;
    if (/^(B-\d{8}-|BATCH)/i.test(code)) {
      return code;
    }
    const ymd = (dateStr || todayISO()).replaceAll("-", "");
    return `B-${ymd}-${code}`;
  };

  const openActionModal = (
    mode: "receive" | "issue" | "return" | "adjust" | "transfer",
  ) => {
    const defFrom =
      selectedLocation !== "ALL"
        ? Number(selectedLocation)
        : locations[0]?.id ?? 0;
    const destList = (allLocations.length > 0 ? allLocations : locations).filter(
      (l) => l.id !== defFrom,
    );

    setFormGodownId(defFrom);
    setFormToGodownId(destList[0]?.id ?? 0);
    setFormItemId("");
    setFormBatchDate(todayISO());
    setFormBatchNo("");
    setFormRate("");
    setFormVendorId("");
    setFormIssuedToId("");
    setFormCostCenterId("");
    setFormRefNo("");
    setFormNotes("");
    setActionMode(mode);
  };

  const resetQuickActionModal = () => {
    setActionMode(null);
    setFormRate("");
    setFormVendorId("");
    setFormBatchDate(todayISO());
    setFormBatchNo("");
    setFormIssuedToId("");
    setFormCostCenterId("");
    setFormRefNo("");
    setFormNotes("");
  };

  useEffect(() => {
    const defLoc =
      selectedLocation !== "ALL" ? Number(selectedLocation) : locations[0]?.id ?? 0;
    setFormGodownId(defLoc);
    setRuleGodownId(defLoc);
  }, [locations, selectedLocation]);

  // Keep To Godown valid when From Godown changes in Transfer modal
  useEffect(() => {
    if (actionMode !== "transfer") return;
    if (formToGodownId === 0 || formToGodownId === formGodownId) {
      setFormToGodownId(transferDestinations[0]?.id ?? 0);
    }
  }, [actionMode, formGodownId, formToGodownId, transferDestinations]);

  const loadOfflineSnapshot = useCallback(async () => {
    const [bal, itList, pers, cc, vend] = await Promise.all([
      storage.getStockBalances(selectedLocation),
      storage.getItems(),
      storage.getPersons(),
      storage.getCostCenters(),
      canSeeVendors ? storage.getVendors() : Promise.resolve([]),
    ]);
    const q = search.trim().toLowerCase();
    const filteredBal = bal.filter((b) => {
      if (lowOnly && !b.is_low_stock) return false;
      if (!q) return true;
      return (
        b.item_name.toLowerCase().includes(q) ||
        (b.qr_token ?? "").toLowerCase().includes(q)
      );
    });
    setBalances(filteredBal);
    setItems(itList);
    setPersons(pers);
    setCostCenters(cc);
    setVendors(vend);
  }, [canSeeVendors, lowOnly, search, selectedLocation, storage]);

  const loadData = useCallback(async () => {
    if (!actor) return;
    setErr("");

    if (!isOnline) {
      await loadOfflineSnapshot();
      return;
    }

    const isNetworkError = (reason: unknown) =>
      !(reason instanceof Error && reason.name === "ApiError");

    try {
      const [balRes, trRes, rrRes, itRes, batchRes] = await Promise.allSettled([
        api.listBalances({ q: search || undefined, low_only: lowOnly }, selectedLocation),
        canViewLedger
          ? api.listTransactions(
              {
                q: appliedLedgerSearch || undefined,
                item_id: ledgerItemId || undefined,
                batch_no: appliedBatchFilter || undefined,
                txn_type: txnTypeFilter || undefined,
                limit: PAGE_SIZE,
                offset: txnOffset,
              },
              selectedLocation,
            )
          : Promise.resolve(null),
        canViewReorder
          ? api.listReorderRules(selectedLocation)
          : Promise.resolve([]),
        canViewItems
          ? api.listItems({ limit: 200 })
          : Promise.resolve(null),
        canViewBatches
          ? api.listBatches()
          : Promise.resolve([]),
      ]);

      // If network dropped mid-load, fall back to IndexedDB snapshot
      if (balRes.status === "rejected" && isNetworkError(balRes.reason)) {
        await loadOfflineSnapshot();
        return;
      }

      const errors: string[] = [];

      if (balRes.status === "fulfilled") {
        setBalances(balRes.value);
      } else {
        errors.push(
          balRes.reason instanceof Error
            ? balRes.reason.message
            : "Failed to load balances",
        );
      }

      if (trRes.status === "fulfilled" && trRes.value) {
        setTxns(trRes.value.items);
        setTxnTotal(trRes.value.total);
        setTxnHasNext(trRes.value.has_next);
        setTxnHasPrev(trRes.value.has_previous);
      } else if (trRes.status === "rejected") {
        errors.push(
          trRes.reason instanceof Error
            ? trRes.reason.message
            : "Failed to load ledger",
        );
      }

      if (rrRes.status === "fulfilled") {
        setRules(rrRes.value);
      } else if (tab === "reorder") {
        errors.push(
          rrRes.reason instanceof Error
            ? rrRes.reason.message
            : "Failed to load reorder rules",
        );
      }

      if (itRes.status === "fulfilled" && itRes.value) {
        setItems(itRes.value.items);
      }

      if (batchRes.status === "fulfilled") {
        setBatches(batchRes.value);
      }

      if (errors.length > 0) {
        setErr(errors[0]);
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load stock data");
    }
  }, [
    actor,
    api,
    appliedBatchFilter,
    appliedLedgerSearch,
    canViewBatches,
    canViewItems,
    canViewLedger,
    canViewReorder,
    isOnline,
    ledgerItemId,
    loadOfflineSnapshot,
    lowOnly,
    search,
    selectedLocation,
    tab,
    txnOffset,
    txnTypeFilter,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!actor || !isOnline) return;
    const locFilter = selectedLocation !== "ALL" ? Number(selectedLocation) : undefined;

    if (
      hasAnyPerm(perms, [
        PERMS.STORE_ISSUE_CREATE,
        PERMS.STORE_RETURN_CREATE,
        PERMS.STORE_USER_VIEW,
      ])
    ) {
      api.listPersons(undefined, locFilter).then(setPersons).catch(() => {});
    }
    if (hasPerm(perms, PERMS.STORE_DEPARTMENT_VIEW)) {
      api.listCostCenters().then(setCostCenters).catch(() => {});
    }
    if (canSeeVendors && hasPerm(perms, PERMS.STORE_VENDOR_VIEW)) {
      api.listVendors().then(setVendors).catch(() => {});
    } else {
      setVendors([]);
    }
    if (hasPerm(perms, PERMS.STORE_GODOWN_VIEW)) {
      api.listLocations().then(setAllLocations).catch(() => {});
    }
  }, [actor, api, canSeeVendors, isOnline, perms, selectedLocation]);

  // Reload persons scoped to the selected godown when issuing/returning
  useEffect(() => {
    if ((actionMode !== "issue" && actionMode !== "return") || !formGodownId) {
      return;
    }
    if (!isOnline) {
      storage
        .getPersons()
        .then(setPersons)
        .catch(() => setPersons([]));
      return;
    }
    api
      .listPersons(undefined, formGodownId)
      .then(setPersons)
      .catch(() => setPersons([]));
  }, [actionMode, api, formGodownId, isOnline, storage]);

  useEffect(() => {
    if (actionMode !== "receive" || !formItemId || !isOnline || !canSeeVendors) {
      setReceiveItemVendors([]);
      return;
    }
    api
      .listItemVendors(formItemId)
      .then(setReceiveItemVendors)
      .catch(() => setReceiveItemVendors([]));
  }, [actionMode, api, canSeeVendors, formItemId, isOnline]);

  useEffect(() => {
    if (!actionMode || !formGodownId) {
      setModalBalances([]);
      return;
    }
    if (!isOnline) {
      storage
        .getStockBalances(formGodownId)
        .then(setModalBalances)
        .catch(() => setModalBalances([]));
      return;
    }
    api
      .listBalances(undefined, formGodownId)
      .then(setModalBalances)
      .catch(() => setModalBalances([]));
  }, [actionMode, api, formGodownId, isOnline, storage]);

  const modalQtyByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of modalBalances) {
      map.set(b.item_id, b.qty_on_hand);
    }
    return map;
  }, [modalBalances]);

  const requiresPositiveStock =
    actionMode === "issue" ||
    actionMode === "transfer" ||
    (actionMode === "adjust" && formDirection === "out");

  const modalItems = useMemo(() => {
    if (!requiresPositiveStock) return items;
    return items.filter((i) => (modalQtyByItem.get(i.id) ?? 0) > 0);
  }, [items, modalQtyByItem, requiresPositiveStock]);

  const recentBatches = useMemo(() => {
    const set = new Set<string>();
    for (const t of txns) {
      if (t.batch_no) set.add(t.batch_no);
    }
    for (const b of batches) {
      if (b.batch_no) set.add(b.batch_no);
    }
    return Array.from(set).sort();
  }, [txns, batches]);

  const fillNextBatchSuffix = () => {
    const ymd = (formBatchDate || todayISO()).replaceAll("-", "");
    const prefix = `B-${ymd}-`;
    let maxSeq = 0;
    for (const b of recentBatches) {
      if (b.startsWith(prefix)) {
        const n = Number.parseInt(b.slice(prefix.length), 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
    setFormBatchNo(String(maxSeq + 1).padStart(2, "0"));
  };

  const filteredRules = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    if (!q) return rules;
    return rules.filter(
      (r) =>
        (r.item_name ?? "").toLowerCase().includes(q) ||
        (r.godown_name ?? "").toLowerCase().includes(q),
    );
  }, [rules, ruleSearch]);

  const selectedFormItem = items.find((i) => i.id === formItemId);

  const selectedModalQty: number | null = formItemId
    ? modalQtyByItem.get(formItemId) ?? 0
    : null;

  const stockBulkColumns: BulkTemplateColumn[] = [
    { key: "godown", required: true, example: locations[0]?.name ?? "Main Godown", enumValues: locations.map((l) => l.name) },
    { key: "txn_type", required: true, example: "opening", enumValues: ["opening", "receipt", "issue"] },
    { key: "item", required: true, example: items[0]?.name ?? "Cotton Thread White", notes: "Item Name, SKU, or QR Token" },
    { key: "quantity", required: true, example: "50", notes: "Must be > 0" },
    { key: "uom", example: items[0]?.base_uom ?? "pcs", notes: "Optional (defaults to item base_uom)" },
    { key: "rate", example: "120", notes: "Optional rate ₹ (opening / receipt)" },
    { key: "vendor", example: vendors[0]?.name ?? "", notes: "Optional vendor name (receipt)" },
    { key: "issued_to_type", example: "person", enumValues: ["person", "line", "machine", "department"], notes: "For issue" },
    { key: "recipient", example: persons[0]?.username ?? persons[0]?.name ?? "", notes: "Username/Full Name (person) or Line/Machine name" },
    { key: "batch_no", example: "B-20260401-01", notes: "Optional batch tag" },
    { key: "reference_no", example: "OPEN-01" },
    { key: "notes", example: "Initial stock" },
  ];

  const stockRefSheet: string[][] = [
    ["Godowns", "Items (Name / QR)", "Team Recipients (username)", "Lines / Machines", "Vendors"],
    ...Array.from(
      { length: Math.max(locations.length, items.length, persons.length, costCenters.length, vendors.length, 1) },
      (_, i) => [
        locations[i]?.name ?? "",
        items[i] ? `${items[i].name} (${items[i].qr_token})` : "",
        persons[i] ? `${persons[i].username ?? persons[i].name}` : "",
        costCenters[i] ? `${costCenters[i].name} (${costCenters[i].type})` : "",
        vendors[i]?.name ?? "",
      ],
    ),
  ];

  const applyLedgerSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    setTxnOffset(0);
    setAppliedLedgerSearch(ledgerSearch.trim());
    setAppliedBatchFilter(batchFilter.trim());
  };

  const clearLedgerFilters = () => {
    setLedgerSearch("");
    setAppliedLedgerSearch("");
    setLedgerItemId("");
    setBatchFilter("");
    setAppliedBatchFilter("");
    setTxnTypeFilter("");
    setTxnOffset(0);
  };

  const queueOfflineAction = async (resolvedBatch?: string) => {
    const qty = Number(formQty);
    const item = items.find((i) => i.id === formItemId);
    const itemName = item?.name ?? formItemId;
    const uom = item?.base_uom;

    if (actionMode === "receive") {
      await syncEngine.queueReceive({
        godownId: formGodownId,
        itemId: formItemId,
        baseQty: qty,
        quantity: qty,
        uom,
        rate: formRate ? Number(formRate) : undefined,
        vendorId: formVendorId || undefined,
        summaryLabel: `Receive ${qty} ${uom ?? ""} ${itemName}`,
      });
    } else if (actionMode === "issue") {
      const recipientObj =
        formIssuedToType === "person"
          ? persons.find((p) => p.id === formIssuedToId)
          : costCenters.find((c) => c.id === formIssuedToId);

      await syncEngine.queueIssue({
        godownId: formGodownId,
        itemId: formItemId,
        baseQty: qty,
        quantity: qty,
        uom,
        issuedToType: formIssuedToType,
        issuedToId: formIssuedToId || undefined,
        issuedToName: recipientObj?.name,
        costCenterId:
          formIssuedToType === "person" && formCostCenterId
            ? formCostCenterId
            : undefined,
        batchNo: resolvedBatch,
        summaryLabel: `Issue ${qty} ${uom ?? ""} ${itemName}`,
      });
    } else if (actionMode === "return") {
      const recipientObj =
        formIssuedToType === "person"
          ? persons.find((p) => p.id === formIssuedToId)
          : costCenters.find((c) => c.id === formIssuedToId);

      await syncEngine.queueReturn({
        godownId: formGodownId,
        itemId: formItemId,
        baseQty: qty,
        quantity: qty,
        uom,
        issuedToType: formIssuedToId ? formIssuedToType : undefined,
        issuedToId: formIssuedToId || undefined,
        issuedToName: recipientObj?.name,
        costCenterId:
          formIssuedToType === "person" && formCostCenterId
            ? formCostCenterId
            : undefined,
        reasonCode: formReturnReason || undefined,
        batchNo: resolvedBatch,
        summaryLabel: `Return ${qty} ${uom ?? ""} ${itemName}`,
      });
    } else if (actionMode === "adjust") {
      await syncEngine.queueAdjust({
        godownId: formGodownId,
        itemId: formItemId,
        baseQty: qty,
        quantity: qty,
        direction: formDirection,
        reasonCode: formReason,
        uom,
        summaryLabel: `Adjust (${formDirection}) ${qty} ${uom ?? ""} ${itemName}`,
      });
    } else if (actionMode === "transfer") {
      throw new Error("Transfers require an internet connection.");
    }

    await refreshQueueCounts();
    await loadOfflineSnapshot();
    setMsg("Saved offline — queued to sync automatically when online.");
  };

  const submitQuickAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const resolvedBatch = buildBatchCode(formBatchDate, formBatchNo);

    if (!isOnline) {
      try {
        await queueOfflineAction(resolvedBatch);
        resetQuickActionModal();
      } catch (e: unknown) {
        setErr(e instanceof Error ? e.message : "Failed to save offline");
      }
      return;
    }

    try {
      if (actionMode === "receive") {
        await api.receiveStock(
          {
            item_id: formItemId,
            quantity: Number(formQty),
            rate: formRate ? Number(formRate) : undefined,
            vendor_id: formVendorId || undefined,
          },
          formGodownId,
        );
        setMsg("Stock received.");
      } else if (actionMode === "issue") {
        await api.issueStock(
          {
            item_id: formItemId,
            quantity: Number(formQty),
            issued_to_type: formIssuedToType,
            issued_to_id: formIssuedToId || undefined,
            cost_center_id:
              formIssuedToType === "person" && formCostCenterId
                ? formCostCenterId
                : undefined,
            batch_no: resolvedBatch,
          },
          formGodownId,
        );
        setMsg("Stock issued.");
      } else if (actionMode === "return") {
        await api.returnStock(
          {
            item_id: formItemId,
            quantity: Number(formQty),
            ...(formIssuedToId
              ? {
                  issued_to_type: formIssuedToType,
                  issued_to_id: formIssuedToId,
                }
              : {}),
            cost_center_id:
              formIssuedToType === "person" && formCostCenterId
                ? formCostCenterId
                : undefined,
            reason_code: formReturnReason || undefined,
            batch_no: resolvedBatch,
          },
          formGodownId,
        );
        setMsg("Stock returned.");
      } else if (actionMode === "transfer") {
        if (!formToGodownId || formToGodownId === formGodownId) {
          setErr("Please choose a different destination godown.");
          return;
        }
        await api.transferStock(
          {
            item_id: formItemId,
            to_godown_id: formToGodownId,
            quantity: Number(formQty),
            reference_no: formRefNo.trim() || undefined,
            notes: formNotes.trim() || undefined,
          },
          formGodownId,
        );
        setMsg("Stock transferred between godowns.");
      } else if (actionMode === "adjust") {
        await api.adjustStock(
          {
            item_id: formItemId,
            direction: formDirection,
            quantity: Number(formQty),
            reason_code: formReason,
          },
          formGodownId,
        );
        setMsg("Stock adjusted.");
      }
      resetQuickActionModal();
      await loadData();
    } catch (e: unknown) {
      if (!(e instanceof Error && e.name === "ApiError")) {
        try {
          await queueOfflineAction(resolvedBatch);
          resetQuickActionModal();
          return;
        } catch (offlineErr: unknown) {
          setErr(
            offlineErr instanceof Error
              ? offlineErr.message
              : "Transaction failed",
          );
          return;
        }
      }
      setErr(e.message || "Transaction failed");
    }
  };

  const handleReverse = async (t: StockTransaction) => {
    if (!confirm(`Reverse ${t.txn_type} of ${t.quantity} ${t.uom} for ${t.item_name}?`)) return;
    setErr("");
    try {
      await api.reverseTransaction(t.id, t.godown_id);
      setMsg("Transaction reversed.");
      await loadData();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Reverse failed");
    }
  };

  const handleUpsertRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await api.upsertReorderRule(
        {
          item_id: ruleItemId,
          reorder_point: Number(rulePoint),
          max_level: ruleMax ? Number(ruleMax) : undefined,
          lead_time_days: ruleLead ? Number(ruleLead) : undefined,
          alert_enabled: true,
        },
        ruleGodownId,
      );
      setMsg("Reorder rule saved.");
      await loadData();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save rule");
    }
  };

  const handleEditRule = (r: ReorderRule) => {
    setRuleGodownId(r.godown_id);
    setRuleItemId(r.item_id);
    setRulePoint(String(r.reorder_point));
    setRuleMax(r.max_level != null ? String(r.max_level) : "");
    setRuleLead(r.lead_time_days != null ? String(r.lead_time_days) : "");
    setMsg(`Editing rule for ${r.item_name} (${r.godown_name}). Update fields above and click Save Rule.`);
  };

  void syncNow;

  return (
    <AppShell>
      <datalist id="recent-batches">
        {recentBatches.map((b) => (
          <option key={b} value={b} />
        ))}
      </datalist>

      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-extrabold text-slate-900">
            {isPerson ? "My Ledger" : "Stock & Ledger"}
          </h1>
          <div className="flex flex-wrap gap-2">
            {hasPerm(perms, PERMS.STORE_RECEIVE_CREATE) && (
              <button
                onClick={() => openActionModal("receive")}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Receive Stock
              </button>
            )}
            {hasPerm(perms, PERMS.STORE_ISSUE_CREATE) && (
              <button
                onClick={() => openActionModal("issue")}
                className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Issue Stock
              </button>
            )}
            {hasPerm(perms, PERMS.STORE_RETURN_CREATE) && (
              <button
                onClick={() => openActionModal("return")}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" /> Return Stock
              </button>
            )}
            {hasAnyPerm(perms, [PERMS.STORE_ISSUE_CREATE, PERMS.STORE_ADJUSTMENT_CREATE]) &&
              destinationLocations.length > 1 && (
                <button
                  onClick={() => openActionModal("transfer")}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-sm font-bold flex items-center gap-1.5"
                >
                  <ArrowLeftRight className="w-4 h-4" /> Transfer Stock
                </button>
              )}
            {hasPerm(perms, PERMS.STORE_ADJUSTMENT_CREATE) && (
              <button
                onClick={() => openActionModal("adjust")}
                className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-sm font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Adjust Stock
              </button>
            )}
          </div>
        </div>

        {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">{err}</div>}

        {hasAnyPerm(perms, [PERMS.STORE_RECEIVE_CREATE, PERMS.STORE_ISSUE_CREATE, PERMS.STORE_ADJUSTMENT_CREATE]) && (
          <BulkSetupPanel
            title="Bulk Stock Entry (Opening / Receive / Issue)"
            description="Upload or paste opening stock, vendor receipts, or initial issues to team members/lines. Runs through the ledger, triggers approvals & notifications."
            fileNamePrefix="mr-store-stock"
            columns={stockBulkColumns}
            extraReferenceRows={stockRefSheet}
            onSubmitCsv={(csv) => api.bulkImportStock(csv)}
            onPollJob={(id) => api.getBulkSetupJob(id)}
            onCompleted={loadData}
          />
        )}

        <div className="flex gap-2">
          {visibleTabs.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-xl text-sm font-bold capitalize ${
                tab === t ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {t === "reorder" ? "Reorder Rules" : t}
            </button>
          ))}
        </div>

        {!isPerson && tab === "balances" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 bg-white p-4 rounded-2xl border border-slate-200">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item or QR..."
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm w-64"
              />
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
                Low Stock Only
              </label>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Godown</th>
                    <th className="px-4 py-3 text-left">Item</th>
                    <th className="px-4 py-3 text-right">Qty On Hand</th>
                    <th className="px-4 py-3 text-right">Reorder Pt</th>
                    {canSeePrices && <th className="px-4 py-3 text-right">Value (₹)</th>}
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {balances.map((b) => (
                    <tr key={`${b.godown_id}-${b.item_id}`} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-slate-600">{b.godown_name}</td>
                      <td className="px-4 py-2.5 font-bold text-slate-900">{b.item_name}</td>
                      <td className="px-4 py-2.5 text-right font-bold">
                        {b.qty_on_hand} {b.base_uom}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600">{b.reorder_point}</td>
                      {canSeePrices && (
                        <td className="px-4 py-2.5 text-right">₹{b.value_on_hand.toLocaleString("en-IN")}</td>
                      )}
                      <td className="px-4 py-2.5">
                        {b.is_low_stock ? (
                          <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-700 text-xs font-bold">LOW</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-xs font-bold">OK</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {b.qty_on_hand === 0 &&
                          hasAnyPerm(perms, [PERMS.STORE_REORDER_MANAGE, PERMS.STORE_ADJUSTMENT_CREATE]) && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm(`Remove ${b.item_name} from ${b.godown_name}?`)) return;
                                setErr("");
                                try {
                                  await api.removeGodownItem(b.item_id, b.godown_id);
                                  setMsg(`${b.item_name} removed from ${b.godown_name}.`);
                                  await loadData();
                                } catch (e: unknown) {
                                  setErr(e instanceof Error ? e.message : "Failed to remove item");
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100"
                            >
                              Remove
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

        {tab === "ledger" && canViewLedger && (
          <div className="space-y-4">
            <form
              onSubmit={applyLedgerSearch}
              className="flex flex-wrap items-center gap-3 bg-white p-4 rounded-2xl border border-slate-200"
            >
              <div className="flex items-center gap-2 border border-slate-300 rounded-lg px-3 py-1.5 flex-1 min-w-52">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="SQL Search item, QR, recipient, batch, or ref..."
                  className="text-sm outline-none w-full"
                />
              </div>
              <select
                value={ledgerItemId}
                onChange={(e) => {
                  setLedgerItemId(e.target.value);
                  setTxnOffset(0);
                }}
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              >
                <option value="">All Items</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name}
                  </option>
                ))}
              </select>
              <select
                value={txnTypeFilter}
                onChange={(e) => {
                  setTxnTypeFilter(e.target.value);
                  setTxnOffset(0);
                }}
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              >
                <option value="">All Types</option>
                <option value="receipt">Receipt</option>
                <option value="issue">Issue</option>
                <option value="return">Return</option>
                <option value="transfer_out">Transfer Out</option>
                <option value="transfer_in">Transfer In</option>
                <option value="adjustment">Adjustment</option>
                <option value="opening">Opening</option>
              </select>
              <input
                type="text"
                list="recent-batches"
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                placeholder="Filter Batch (e.g. BATCH-112)"
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-sm font-bold"
              >
                Search
              </button>
              {(appliedLedgerSearch || appliedBatchFilter || ledgerItemId || txnTypeFilter) && (
                <button
                  type="button"
                  onClick={clearLedgerFilters}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-bold"
                >
                  Clear
                </button>
              )}
            </form>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-3 text-left">Time</th>
                    <th className="px-3 py-3 text-left">Godown</th>
                    <th className="px-3 py-3 text-left">Type</th>
                    <th className="px-3 py-3 text-left">Item</th>
                    <th className="px-3 py-3 text-right">Qty</th>
                    {canSeePrices && <th className="px-3 py-3 text-right">Value</th>}
                    <th className="px-3 py-3 text-left">To / Batch / Ref</th>
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {txns.length === 0 ? (
                    <tr>
                      <td colSpan={canSeePrices ? 8 : 7} className="px-4 py-8 text-center text-slate-500">
                        No transactions match your filters.
                      </td>
                    </tr>
                  ) : (
                    txns.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-slate-500">{new Date(t.server_timestamp).toLocaleString()}</td>
                        <td className="px-3 py-2">{t.godown_name}</td>
                        <td className="px-3 py-2 font-bold uppercase">{t.txn_type.replace("_", " ")}</td>
                        <td className="px-3 py-2 font-bold text-slate-900">{t.item_name}</td>
                        <td className={`px-3 py-2 text-right font-bold ${t.direction === "in" ? "text-emerald-700" : "text-blue-700"}`}>
                          {t.direction === "in" ? "+" : "-"}
                          {t.quantity} {t.uom}
                        </td>
                        {canSeePrices && (
                          <td className="px-3 py-2 text-right">{t.value != null ? `₹${t.value}` : "Unpriced"}</td>
                        )}
                        <td className="px-3 py-2">
                          {t.issued_to_name ?? t.reference_no ?? "—"}{" "}
                          {t.cost_center_name ? `[${t.cost_center_name}] ` : ""}
                          {t.batch_no ? `(${t.batch_no})` : ""}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {!t.reversal_of &&
                            hasAnyPerm(perms, [PERMS.STORE_ADJUSTMENT_APPROVE, PERMS.STORE_ADJUSTMENT_CREATE]) && (
                              <button
                                onClick={() => handleReverse(t)}
                                className="inline-flex items-center gap-1 text-red-600 font-bold hover:underline"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> Reverse
                              </button>
                            )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {txnTotal > 0 && (
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>
                  Showing {txnOffset + 1}–{Math.min(txnOffset + txns.length, txnTotal)} of {txnTotal} transactions
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!txnHasPrev}
                    onClick={() => setTxnOffset((o) => Math.max(0, o - PAGE_SIZE))}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={!txnHasNext}
                    onClick={() => setTxnOffset((o) => o + PAGE_SIZE)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {!isPerson && tab === "reorder" && canViewReorder && (
          <div className="space-y-4">
            {hasPerm(perms, PERMS.STORE_REORDER_MANAGE) && (
              <form onSubmit={handleUpsertRule} className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Godown</label>
                  <select
                    value={ruleGodownId}
                    onChange={(e) => setRuleGodownId(Number(e.target.value))}
                    className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>{l.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Item</label>
                  <select
                    required
                    value={ruleItemId}
                    onChange={(e) => setRuleItemId(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                  >
                    <option value="">Select item...</option>
                    {items.map((i) => (
                      <option key={i.id} value={i.id}>{i.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Reorder Point</label>
                  <input type="number" step="any" min="0" required value={rulePoint} onChange={(e) => setRulePoint(e.target.value)} className="w-28 border border-slate-300 rounded-lg px-3 py-1.5 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Max Level</label>
                  <input type="number" step="any" min="0" value={ruleMax} onChange={(e) => setRuleMax(e.target.value)} className="w-28 border border-slate-300 rounded-lg px-3 py-1.5 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Lead Days</label>
                  <input type="number" min="0" value={ruleLead} onChange={(e) => setRuleLead(e.target.value)} className="w-24 border border-slate-300 rounded-lg px-3 py-1.5 text-sm" />
                </div>
                <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold">
                  Save Rule
                </button>
              </form>
            )}

            <div className="bg-white p-3 rounded-2xl border border-slate-200 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 ml-1" />
              <input
                type="text"
                value={ruleSearch}
                onChange={(e) => setRuleSearch(e.target.value)}
                placeholder="Search reorder rules by item or godown..."
                className="text-sm outline-none w-full"
              />
              {ruleSearch && (
                <button
                  type="button"
                  onClick={() => setRuleSearch("")}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Godown</th>
                    <th className="px-4 py-3 text-left">Item</th>
                    <th className="px-4 py-3 text-right">Reorder Point</th>
                    <th className="px-4 py-3 text-right">Max Level</th>
                    <th className="px-4 py-3 text-right">Lead Time (Days)</th>
                    <th className="px-4 py-3 text-left">Last Alerted</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRules.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        No reorder rules match your search.
                      </td>
                    </tr>
                  ) : (
                    filteredRules.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">{r.godown_name}</td>
                        <td className="px-4 py-2.5 font-bold">{r.item_name}</td>
                        <td className="px-4 py-2.5 text-right">{r.reorder_point}</td>
                        <td className="px-4 py-2.5 text-right">{r.max_level ?? "—"}</td>
                        <td className="px-4 py-2.5 text-right">{r.lead_time_days ?? "—"}</td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">
                          {r.last_alerted_at ? new Date(r.last_alerted_at).toLocaleString() : "Never"}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {hasPerm(perms, PERMS.STORE_REORDER_MANAGE) && (
                            <button
                              type="button"
                              onClick={() => handleEditRule(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
                            >
                              <Pencil className="w-3.5 h-3.5" /> Edit
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Quick Action Modal */}
      {actionMode && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form onSubmit={submitQuickAction} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-extrabold capitalize">
              {actionMode === "transfer" ? "Transfer Stock Between Godowns" : `${actionMode} Stock`}
            </h2>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                {actionMode === "transfer" ? "From Godown" : "Godown"}
              </label>
              <select
                value={formGodownId}
                onChange={(e) => {
                  setFormGodownId(Number(e.target.value));
                  setFormItemId("");
                  setFormIssuedToId("");
                }}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>

            {actionMode === "transfer" && (
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  To Godown
                </label>
                <select
                  required
                  value={formToGodownId}
                  onChange={(e) => setFormToGodownId(Number(e.target.value))}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                >
                  {transferDestinations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Item</label>
              <select
                required
                value={formItemId}
                onChange={(e) => setFormItemId(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="">
                  {modalItems.length === 0 && requiresPositiveStock
                    ? "No items in stock in this godown"
                    : "Choose item..."}
                </option>
                {modalItems.map((i) => {
                  const qty = modalQtyByItem.get(i.id) ?? 0;
                  return (
                    <option key={i.id} value={i.id}>
                      {i.name} — {qty} {i.base_uom}
                    </option>
                  );
                })}
              </select>
              {selectedFormItem && selectedModalQty !== null && (
                <p className="text-xs mt-1 font-semibold text-slate-500">
                  Stock in selected godown: {selectedModalQty} {selectedFormItem.base_uom}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Quantity</label>
              <input type="number" step="any" min="0.0001" required value={formQty} onChange={(e) => setFormQty(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
              {actionMode === "issue" && selectedFormItem?.approval_threshold_qty != null && (
                <p className="text-xs text-slate-500 mt-1">
                  {selectedFormItem.approval_threshold_qty === 0
                    ? "This item is exempt from qty-based large issue approval."
                    : `Large issue approval triggers at ≥ ${selectedFormItem.approval_threshold_qty} ${selectedFormItem.base_uom}.`}
                </p>
              )}
            </div>

            {actionMode === "transfer" && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Reference No (optional)</label>
                  <input
                    type="text"
                    value={formRefNo}
                    onChange={(e) => setFormRefNo(e.target.value)}
                    placeholder="e.g. XFER-001"
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Notes (optional)</label>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Reason for transfer"
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </>
            )}

            {actionMode === "receive" && (
              <>
                {canSeePrices && (
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Rate (₹, optional)</label>
                    <input type="number" step="any" value={formRate} onChange={(e) => setFormRate(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
                  </div>
                )}
                {canSeeVendors && (
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Vendor (optional)</label>
                    <select
                      value={formVendorId}
                      onChange={(e) => {
                        const vid = e.target.value;
                        setFormVendorId(vid);
                        const matched = receiveItemVendors.find((iv) => iv.vendor_id === vid);
                        if (matched?.last_rate != null && formRate === "") {
                          setFormRate(String(matched.last_rate));
                        }
                      }}
                      className="w-full border rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="">None</option>
                      {receiveItemVendors.length > 0 && (
                        <optgroup label="Linked Vendors for this Item">
                          {receiveItemVendors.map((iv) => (
                            <option key={iv.vendor_id} value={iv.vendor_id}>
                              {iv.vendor_name}
                              {canSeePrices && iv.last_rate != null ? ` (Last: ₹${iv.last_rate})` : ""}
                              {iv.is_preferred ? " ★ Preferred" : ""}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="All Other Vendors">
                        {vendors
                          .filter((v) => !receiveItemVendors.some((iv) => iv.vendor_id === v.id))
                          .map((v) => (
                            <option key={v.id} value={v.id}>{v.name}</option>
                          ))}
                      </optgroup>
                    </select>
                  </div>
                )}
              </>
            )}

            {(actionMode === "issue" || actionMode === "return") && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    {actionMode === "return" ? "Returned By Type" : "Issued To Type"}
                  </label>
                  <select
                    value={formIssuedToType}
                    onChange={(e) => {
                      setFormIssuedToType(e.target.value);
                      setFormIssuedToId("");
                      setFormCostCenterId("");
                    }}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="person">Person (Team Member / Thekedar)</option>
                    <option value="line">Line</option>
                    <option value="machine">Machine</option>
                    <option value="department">Department</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    {actionMode === "return" ? "Returned By (optional)" : "Recipient"}
                  </label>
                  <select
                    required={actionMode === "issue"}
                    value={formIssuedToId}
                    onChange={(e) => setFormIssuedToId(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="">
                      {actionMode === "return" ? "Optional..." : "Select recipient..."}
                    </option>
                    {(formIssuedToType === "person"
                      ? persons
                      : costCenters.filter((c) => c.type === formIssuedToType)
                    ).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {"cost_center_name" in r && r.cost_center_name
                          ? ` (${r.cost_center_name})`
                          : ""}
                      </option>
                    ))}
                  </select>
                  {formIssuedToType === "person" && persons.length === 0 && (
                    <p className="text-xs text-amber-600 mt-1">
                      No team members assigned to this godown. Add them in Team & Settings.
                    </p>
                  )}
                </div>
                {formIssuedToType === "person" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      For Line / Machine (optional — links Cost / Unit)
                    </label>
                    <select
                      value={formCostCenterId}
                      onChange={(e) => setFormCostCenterId(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="">None (Person only)</option>
                      {costCenters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.type})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-500">
                      Batch Date &amp; No (optional)
                    </label>
                    <button
                      type="button"
                      onClick={fillNextBatchSuffix}
                      className="text-[11px] font-bold text-blue-600 hover:underline"
                    >
                      Auto Next #
                    </button>
                  </div>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setFormBatchNo(e.target.value);
                    }}
                    className="w-full border rounded-lg px-2.5 py-1.5 text-xs bg-slate-50"
                  >
                    <option value="">Pick recent batch (if already created)...</option>
                    {batches.map((b) => (
                      <option key={b.batch_no} value={b.batch_no}>
                        {b.batch_no} • {b.items_count} item(s)
                        {canSeePrices ? ` • ₹${b.total_issued_value.toLocaleString("en-IN")}` : ""}
                        {b.total_produced > 0 ? ` • ${b.total_produced} produced` : ""}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={formBatchDate}
                      onChange={(e) => setFormBatchDate(e.target.value)}
                      className="border rounded-lg px-2.5 py-2 text-sm"
                    />
                    <input
                      type="text"
                      list="recent-batches"
                      value={formBatchNo}
                      onChange={(e) => setFormBatchNo(e.target.value)}
                      placeholder="e.g. 01 or pick..."
                      className="border rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  {formBatchNo.trim() !== "" && (
                    <p className="text-[11px] text-slate-500 font-mono">
                      Batch tag: <strong>{buildBatchCode(formBatchDate, formBatchNo)}</strong>
                    </p>
                  )}
                </div>
                {actionMode === "return" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Return Reason</label>
                    <select value={formReturnReason} onChange={(e) => setFormReturnReason(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">
                      <option value="over_issue">Over Issue (Unused)</option>
                      <option value="wrong_item">Wrong Item</option>
                      <option value="correction">Correction</option>
                      <option value="sample_use">Sample Use Return</option>
                    </select>
                  </div>
                )}
              </>
            )}

            {actionMode === "adjust" && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Direction</label>
                  <select
                    value={formDirection}
                    onChange={(e) => {
                      const dir = e.target.value as "in" | "out";
                      setFormDirection(dir);
                      if (dir === "out" && formItemId && (modalQtyByItem.get(formItemId) ?? 0) <= 0) {
                        setFormItemId("");
                      }
                    }}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="out">Out (Loss / Damage)</option>
                    <option value="in">In (Found / Surplus)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Reason</label>
                  <select value={formReason} onChange={(e) => setFormReason(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">
                    <option value="damaged">Damaged</option>
                    <option value="expired">Expired</option>
                    <option value="scrap">Scrap</option>
                    <option value="correction">Correction</option>
                    <option value="unrecorded_issue">Unrecorded Issue</option>
                    <option value="unrecorded_receipt">Unrecorded Receipt</option>
                  </select>
                </div>
              </>
            )}

            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setActionMode(null)} className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-sm">
                Cancel
              </button>
              <button type="submit" className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}