"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import type { StoreApi } from "@mr-store/api-client";
import { hasAnyPerm, hasPerm } from "@mr-store/permissions";
import {
  PERMS,
  type BatchChoice,
  type Category,
  type CostCenter,
  type Item,
  type ItemVendor,
  type LedgerExportJob,
  type Person,
  type ReorderRule,
  type StockBalance,
  type StockItemSearchResult,
  type StockTransaction,
  type StoreLocation,
  type TransactionDetail,
  type Vendor,
} from "@mr-store/shared-types";
import { AppShell } from "../../components/AppShell";
import {
  BulkSetupPanel,
  type BulkTemplateColumn,
} from "../../components/BulkSetupPanel";
import { useWebAuth } from "../../context/WebAuthContext";
import type { IndexedDbOfflineStorage } from "../../storage/indexedDbStorage";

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

const currentMonthISO = () => todayISO().slice(0, 7);

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ── Reusable SQL Category + Search Item Picker (Limit 5) ────────────────────

function SqlItemPicker({
  api,
  storage,
  isOnline,
  godownId,
  categories,
  inStockOnly = false,
  selectedItem,
  onSelect,
  placeholder = "Type item name, SKU, or QR...",
  showQty = true,
  compact = false,
}: {
  api: StoreApi;
  storage: IndexedDbOfflineStorage;
  isOnline: boolean;
  godownId?: number | string;
  categories: Category[];
  inStockOnly?: boolean;
  selectedItem: StockItemSearchResult | null;
  onSelect: (item: StockItemSearchResult | null) => void;
  placeholder?: string;
  showQty?: boolean;
  compact?: boolean;
}) {
  const [catId, setCatId] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StockItemSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open && selectedItem) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        let list: StockItemSearchResult[];
        if (!isOnline) {
          const gid =
            godownId && godownId !== "ALL" ? Number(godownId) : undefined;
          list = await storage.searchStockItems({
            godownId: gid,
            categoryId: catId || undefined,
            q: query.trim() || undefined,
            inStockOnly,
            limit: 5,
          });
        } else {
          list = await api.searchStockItems(
            {
              q: query.trim() || undefined,
              category_id: catId || undefined,
              in_stock_only: inStockOnly || undefined,
              limit: 5,
            },
            godownId,
          );
        }
        if (!cancelled) {
          setResults(list);
        }
      } catch {
        if (!cancelled) {
          setResults([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [api, catId, godownId, inStockOnly, isOnline, open, query, selectedItem, storage]);

  if (selectedItem && !open) {
    return (
      <div className="flex items-center justify-between gap-2 border border-blue-200 bg-blue-50/70 rounded-lg px-3 py-2 text-sm">
        <div className="min-w-0">
          <div className="font-bold text-slate-900 truncate">
            {selectedItem.name}
          </div>
          <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-2">
            {selectedItem.category_name && (
              <span>{selectedItem.category_name}</span>
            )}
            <span className="font-mono">{selectedItem.qr_token}</span>
            {showQty && (
              <span className="font-bold text-blue-700">
                Stock: {selectedItem.qty_on_hand} {selectedItem.base_uom}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="px-2 py-1 rounded-md border border-blue-300 bg-white text-xs font-bold text-blue-700 hover:bg-blue-50"
          >
            Change
          </button>
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              setQuery("");
              setOpen(true);
            }}
            aria-label="Clear item"
            className="p-1 rounded-md text-slate-500 hover:text-red-600 hover:bg-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className={`grid ${compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-5"} gap-2`}>
        <select
          value={catId}
          onChange={(e) => {
            setCatId(e.target.value);
            setOpen(true);
          }}
          className={`${compact ? "" : "sm:col-span-2"} border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm bg-white`}
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <div className={`${compact ? "" : "sm:col-span-3"} flex items-center gap-1.5 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white`}>
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder={placeholder}
            className="text-sm outline-none w-full"
          />
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 shrink-0" />}
        </div>
      </div>

      <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white max-h-52 overflow-y-auto">
        {loading && results.length === 0 ? (
          <div className="px-3 py-2.5 text-xs text-slate-500">Searching items...</div>
        ) : results.length === 0 ? (
          <div className="px-3 py-2.5 text-xs text-slate-500">
            {inStockOnly
              ? "No in-stock items match this category/search in the selected godown."
              : "No items match this category/search."}
          </div>
        ) : (
          results.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => {
                onSelect(it);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 hover:bg-blue-50 flex items-center justify-between gap-2 text-xs sm:text-sm transition-colors"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-900 truncate">{it.name}</div>
                <div className="text-[11px] text-slate-500 truncate">
                  {it.category_name ? `${it.category_name} • ` : ""}
                  {it.sku ? `${it.sku} • ` : ""}
                  <span className="font-mono">{it.qr_token}</span>
                </div>
              </div>
              {showQty && (
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-md text-xs font-extrabold ${
                    it.qty_on_hand > 0
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {it.qty_on_hand} {it.base_uom}
                </span>
              )}
            </button>
          ))
        )}
        <div className="px-3 py-1 bg-slate-50 text-[10px] font-semibold text-slate-400 flex justify-between">
          <span>Showing top 5 SQL matches</span>
          {selectedItem && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-blue-600 font-bold hover:underline"
            >
              Keep current
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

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
  const [categories, setCategories] = useState<Category[]>([]);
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
  const [ledgerItem, setLedgerItem] = useState<StockItemSearchResult | null>(null);
  const [ledgerActorUserId, setLedgerActorUserId] = useState("");
  const [ledgerIssuedToId, setLedgerIssuedToId] = useState("");
  const [batchFilter, setBatchFilter] = useState("");
  const [appliedBatchFilter, setAppliedBatchFilter] = useState("");
  const [txnTypeFilter, setTxnTypeFilter] = useState("");

  // Reorder search
  const [ruleSearch, setRuleSearch] = useState("");

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Transaction Detail Modal
  const [detailTxnId, setDetailTxnId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<TransactionDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErr, setDetailErr] = useState("");

  // Worker-based Ledger PDF Export Modal
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportDateMode, setExportDateMode] = useState<"month" | "range">("month");
  const [exportMonth, setExportMonth] = useState(currentMonthISO);
  const [exportFrom, setExportFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [exportTo, setExportTo] = useState(todayISO);
  const [exportItem, setExportItem] = useState<StockItemSearchResult | null>(null);
  const [exportIssuedToId, setExportIssuedToId] = useState("");
  const [exportActorUserId, setExportActorUserId] = useState("");
  const [exportTxnType, setExportTxnType] = useState("");
  const [exportBatchNo, setExportBatchNo] = useState("");
  const [exportSearch, setExportSearch] = useState("");
  const [exportJobs, setExportJobs] = useState<LedgerExportJob[]>([]);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportErr, setExportErr] = useState("");
  const [downloadingJobId, setDownloadingJobId] = useState<string | null>(null);
  const [downloadingBalancesPdf, setDownloadingBalancesPdf] = useState(false);

  // Quick stock action modal
  const [actionMode, setActionMode] = useState<
    "receive" | "issue" | "return" | "adjust" | "transfer" | null
  >(null);
  const [formGodownId, setFormGodownId] = useState<number>(0);
  const [formToGodownId, setFormToGodownId] = useState<number>(0);
  const [selectedActionItem, setSelectedActionItem] =
    useState<StockItemSearchResult | null>(null);
  const [formQty, setFormQty] = useState("1");
  const [formRate, setFormRate] = useState("");
  const [formVendorId, setFormVendorId] = useState("");
  const [receiveItemVendors, setReceiveItemVendors] = useState<ItemVendor[]>([]);
  const [loadingItemVendors, setLoadingItemVendors] = useState(false);
  const [formIssuedToType, setFormIssuedToType] = useState("person");
  const [formIssuedToId, setFormIssuedToId] = useState("");
  const [formCostCenterId, setFormCostCenterId] = useState("");
  const [formRefNo, setFormRefNo] = useState("");
  const [formInvoiceNo, setFormInvoiceNo] = useState("");
  const [formNotes, setFormNotes] = useState("");

  // Always-filled batch date + batch no.
  const [formBatchDate, setFormBatchDate] = useState(todayISO);
  const [formBatchNo, setFormBatchNo] = useState("");

  const [formDirection, setFormDirection] = useState<"in" | "out">("out");
  const [formReason, setFormReason] = useState("damaged");
  const [formReturnReason, setFormReturnReason] = useState("over_issue");

  // Reorder rule form
  const [ruleGodownId, setRuleGodownId] = useState<number>(0);
  const [ruleSelectedItem, setRuleSelectedItem] =
    useState<StockItemSearchResult | null>(null);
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
  const canViewCategories = hasPerm(perms, PERMS.STORE_CATEGORY_VIEW);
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
    setSelectedActionItem(null);
    setFormQty("1");
    setFormBatchDate(todayISO());
    setFormBatchNo("");
    setFormRate("");
    setFormVendorId("");
    setReceiveItemVendors([]);
    setFormIssuedToId("");
    setFormCostCenterId("");
    setFormRefNo("");
    setFormInvoiceNo("");
    setFormNotes("");
    setActionMode(mode);
  };

  const resetQuickActionModal = () => {
    setActionMode(null);
    setSelectedActionItem(null);
    setFormRate("");
    setFormVendorId("");
    setReceiveItemVendors([]);
    setFormBatchDate(todayISO());
    setFormBatchNo("");
    setFormIssuedToId("");
    setFormCostCenterId("");
    setFormRefNo("");
    setFormInvoiceNo("");
    setFormNotes("");
  };

  useEffect(() => {
    const defLoc =
      selectedLocation !== "ALL" ? Number(selectedLocation) : locations[0]?.id ?? 0;
    setFormGodownId(defLoc);
    setRuleGodownId(defLoc);
  }, [locations, selectedLocation]);

  useEffect(() => {
    if (actionMode !== "transfer") return;
    if (formToGodownId === 0 || formToGodownId === formGodownId) {
      setFormToGodownId(transferDestinations[0]?.id ?? 0);
    }
  }, [actionMode, formGodownId, formToGodownId, transferDestinations]);

  const loadOfflineSnapshot = useCallback(async () => {
    const [bal, itList, cats, pers, cc, vend] = await Promise.all([
      storage.getStockBalances(selectedLocation),
      storage.getItems(),
      storage.getCategories(),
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
    setCategories(cats);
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
      const [balRes, trRes, rrRes, itRes, catRes, batchRes] = await Promise.allSettled([
        api.listBalances({ q: search || undefined, low_only: lowOnly }, selectedLocation),
        canViewLedger
          ? api.listTransactions(
              {
                q: appliedLedgerSearch || undefined,
                item_id: ledgerItem?.id || undefined,
                actor_user_id: ledgerActorUserId || undefined,
                issued_to_id: ledgerIssuedToId || undefined,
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
          ? api.listItems({ limit: 50 })
          : Promise.resolve(null),
        canViewCategories
          ? api.listCategories()
          : Promise.resolve([]),
        canViewBatches
          ? api.listBatches()
          : Promise.resolve([]),
      ]);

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

      if (catRes.status === "fulfilled") {
        setCategories(catRes.value);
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
    canViewCategories,
    canViewItems,
    canViewLedger,
    canViewReorder,
    isOnline,
    ledgerActorUserId,
    ledgerIssuedToId,
    ledgerItem,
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
        PERMS.STORE_ISSUE_VIEW_ALL,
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

  // Load ONLY the vendors linked to the selected item in Item Catalog
  const selectedFormItemId = selectedActionItem?.id ?? "";
  useEffect(() => {
    setFormVendorId("");
    if (actionMode !== "receive" || !selectedFormItemId || !canSeeVendors) {
      setReceiveItemVendors([]);
      setLoadingItemVendors(false);
      return;
    }
    if (!isOnline) {
      const offlineItem = items.find((i) => i.id === selectedFormItemId);
      if (offlineItem?.preferred_vendor_id && offlineItem.preferred_vendor_name) {
        setReceiveItemVendors([
          {
            item_id: offlineItem.id,
            vendor_id: offlineItem.preferred_vendor_id,
            vendor_name: offlineItem.preferred_vendor_name,
            last_rate: offlineItem.last_purchase_rate,
            is_preferred: true,
          },
        ]);
      } else {
        setReceiveItemVendors([]);
      }
      return;
    }

    let cancelled = false;
    setLoadingItemVendors(true);
    api
      .listItemVendors(selectedFormItemId)
      .then((list) => {
        if (!cancelled) setReceiveItemVendors(list);
      })
      .catch(() => {
        if (!cancelled) setReceiveItemVendors([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingItemVendors(false);
      });
    return () => {
      cancelled = true;
    };
  }, [actionMode, api, canSeeVendors, isOnline, items, selectedFormItemId]);

  const requiresPositiveStock =
    actionMode === "issue" ||
    actionMode === "transfer" ||
    (actionMode === "adjust" && formDirection === "out");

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
    setLedgerItem(null);
    setLedgerActorUserId("");
    setLedgerIssuedToId("");
    setBatchFilter("");
    setAppliedBatchFilter("");
    setTxnTypeFilter("");
    setTxnOffset(0);
  };

  // ── Transaction Detail Modal ───────────────────────────────────────────────

  const openTransactionDetail = async (txnId: string, fallbackTxn?: StockTransaction) => {
    setDetailTxnId(txnId);
    setDetailErr("");
    setDetailData(
      fallbackTxn
        ? { transaction: fallbackTxn, audit_trail: [] }
        : null,
    );
    if (!isOnline) {
      return;
    }
    setDetailLoading(true);
    try {
      const locOverride =
        selectedLocation === "ALL" && fallbackTxn
          ? fallbackTxn.godown_id
          : selectedLocation;
      const res = await api.getTransactionDetail(txnId, locOverride);
      setDetailData(res);
    } catch (e: unknown) {
      setDetailErr(
        e instanceof Error ? e.message : "Failed to load full transaction details",
      );
    } finally {
      setDetailLoading(false);
    }
  };

  // ── Worker-Based PDF Export ────────────────────────────────────────────────

  const loadExportJobs = useCallback(async () => {
    if (!isOnline || !canViewLedger) return;
    try {
      const jobs = await api.listLedgerExports(selectedLocation);
      setExportJobs(jobs);
    } catch {
      // ignore transient errors
    }
  }, [api, canViewLedger, isOnline, selectedLocation]);

  const openExportModal = () => {
    setExportErr("");
    setExportItem(ledgerItem);
    setExportIssuedToId(ledgerIssuedToId);
    setExportActorUserId(ledgerActorUserId);
    setExportTxnType(txnTypeFilter);
    setExportBatchNo(appliedBatchFilter);
    setExportSearch(appliedLedgerSearch);
    setShowExportModal(true);
    void loadExportJobs();
  };

  const hasPendingExports = useMemo(
    () => exportJobs.some((j) => j.status === "queued" || j.status === "processing"),
    [exportJobs],
  );

  useEffect(() => {
    if (!showExportModal && !hasPendingExports) return;
    if (!isOnline) return;
    const intervalMs = hasPendingExports ? 3000 : 12000;
    const timer = setInterval(() => {
      void loadExportJobs();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [hasPendingExports, isOnline, loadExportJobs, showExportModal]);

  const exportRangeError = useMemo(() => {
    if (exportDateMode !== "range") return "";
    if (!exportFrom || !exportTo) return "Please select both From and To dates.";
    const f = new Date(exportFrom + "T00:00:00");
    const t = new Date(exportTo + "T00:00:00");
    if (t < f) return "To date must be on or after From date.";
    const diffDays = (t.getTime() - f.getTime()) / (1000 * 60 * 60 * 24) + 1;
    if (diffDays > 366) return "Maximum allowed export range is 1 year (366 days).";
    return "";
  }, [exportDateMode, exportFrom, exportTo]);

  const handleCreateExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (exportRangeError) {
      setExportErr(exportRangeError);
      return;
    }
    setExportErr("");
    setExportBusy(true);
    try {
      await api.createLedgerExport(
        {
          ...(exportDateMode === "month"
            ? { month: exportMonth }
            : { from: exportFrom, to: exportTo }),
          item_id: exportItem?.id || undefined,
          issued_to_id: exportIssuedToId || undefined,
          actor_user_id: exportActorUserId || undefined,
          txn_type: exportTxnType || undefined,
          batch_no: exportBatchNo.trim() || undefined,
          q: exportSearch.trim() || undefined,
        },
        selectedLocation,
      );
      await loadExportJobs();
    } catch (e: unknown) {
      setExportErr(
        e instanceof Error ? e.message : "Failed to queue ledger PDF export",
      );
    } finally {
      setExportBusy(false);
    }
  };

  const handleDownloadExport = async (job: LedgerExportJob) => {
    setExportErr("");
    setDownloadingJobId(job.id);
    try {
      const { blob, filename } = await api.downloadLedgerExport(
        job.id,
        job.godown_id ?? selectedLocation,
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename || job.file_name || "stock-ledger.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await loadExportJobs();
    } catch (e: unknown) {
      setExportErr(
        e instanceof Error ? e.message : "Failed to download PDF",
      );
      await loadExportJobs();
    } finally {
      setDownloadingJobId(null);
    }
  };

  const handleDownloadBalancesPdf = async () => {
    if (!isOnline) {
      setErr("Downloading current stock PDF requires an internet connection.");
      return;
    }
    setErr("");
    setDownloadingBalancesPdf(true);
    try {
      const { blob, filename } = await api.downloadBalancesPDF(
        { q: search.trim() || undefined, low_only: lowOnly || undefined },
        selectedLocation,
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename || `current-stock-${todayISO()}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e: unknown) {
      setErr(
        e instanceof Error ? e.message : "Failed to download current stock PDF",
      );
    } finally {
      setDownloadingBalancesPdf(false);
    }
  };

  // ── Quick Stock Action Submit ──────────────────────────────────────────────

  const queueOfflineAction = async (
    item: StockItemSearchResult,
    resolvedBatch?: string,
  ) => {
    const qty = Number(formQty);
    const itemName = item.name;
    const uom = item.base_uom;

    if (actionMode === "receive") {
      await syncEngine.queueReceive({
        godownId: formGodownId,
        itemId: item.id,
        baseQty: qty,
        quantity: qty,
        uom,
        rate: formRate ? Number(formRate) : undefined,
        vendorId: formVendorId || undefined,
        summaryLabel: `Receive ${qty} ${uom} ${itemName}`,
      });
    } else if (actionMode === "issue") {
      const recipientObj =
        formIssuedToType === "person"
          ? persons.find((p) => p.id === formIssuedToId)
          : costCenters.find((c) => c.id === formIssuedToId);

      await syncEngine.queueIssue({
        godownId: formGodownId,
        itemId: item.id,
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
        summaryLabel: `Issue ${qty} ${uom} ${itemName}`,
      });
    } else if (actionMode === "return") {
      const recipientObj =
        formIssuedToType === "person"
          ? persons.find((p) => p.id === formIssuedToId)
          : costCenters.find((c) => c.id === formIssuedToId);

      await syncEngine.queueReturn({
        godownId: formGodownId,
        itemId: item.id,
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
        summaryLabel: `Return ${qty} ${uom} ${itemName}`,
      });
    } else if (actionMode === "adjust") {
      await syncEngine.queueAdjust({
        godownId: formGodownId,
        itemId: item.id,
        baseQty: qty,
        quantity: qty,
        direction: formDirection,
        reasonCode: formReason,
        uom,
        summaryLabel: `Adjust (${formDirection}) ${qty} ${uom} ${itemName}`,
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

    if (!selectedActionItem) {
      setErr("Please search and select an item.");
      return;
    }

    const resolvedBatch = buildBatchCode(formBatchDate, formBatchNo);

    if (!isOnline) {
      try {
        await queueOfflineAction(selectedActionItem, resolvedBatch);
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
            item_id: selectedActionItem.id,
            quantity: Number(formQty),
            rate: formRate ? Number(formRate) : undefined,
            vendor_id: formVendorId || undefined,
            invoice_no: formInvoiceNo.trim() || undefined,
          },
          formGodownId,
        );
        setMsg("Stock received.");
      } else if (actionMode === "issue") {
        await api.issueStock(
          {
            item_id: selectedActionItem.id,
            quantity: Number(formQty),
            issued_to_type: formIssuedToType,
            issued_to_id: formIssuedToId || undefined,
            cost_center_id:
              formIssuedToType === "person" && formCostCenterId
                ? formCostCenterId
                : undefined,
            batch_no: resolvedBatch,
            invoice_no: formInvoiceNo.trim() || undefined,
          },
          formGodownId,
        );
        setMsg("Stock issued.");
      } else if (actionMode === "return") {
        await api.returnStock(
          {
            item_id: selectedActionItem.id,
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
            invoice_no: formInvoiceNo.trim() || undefined,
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
            item_id: selectedActionItem.id,
            to_godown_id: formToGodownId,
            quantity: Number(formQty),
            reference_no: formRefNo.trim() || undefined,
            invoice_no: formInvoiceNo.trim() || undefined,
            notes: formNotes.trim() || undefined,
          },
          formGodownId,
        );
        setMsg("Stock transferred between godowns.");
      } else if (actionMode === "adjust") {
        await api.adjustStock(
          {
            item_id: selectedActionItem.id,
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
          await queueOfflineAction(selectedActionItem, resolvedBatch);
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
      setErr(e instanceof Error ? e.message : "Transaction failed");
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
    if (!ruleSelectedItem) {
      setErr("Please search and select an item for the reorder rule.");
      return;
    }
    try {
      await api.upsertReorderRule(
        {
          item_id: ruleSelectedItem.id,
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
    setRuleSelectedItem({
      id: r.item_id,
      name: r.item_name ?? r.item_id,
      qr_token: "",
      base_uom: "",
      issue_uom: "",
      conversion_factor: 1,
      qty_on_hand: 0,
    });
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

        <div className="flex flex-wrap items-center justify-between gap-2">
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

          {tab === "ledger" && canViewLedger && isOnline && (
            <button
              type="button"
              onClick={openExportModal}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5"
            >
              <FileText className="w-4 h-4" /> Export PDF (Max 1 Yr)
            </button>
          )}
        </div>

        {!isPerson && tab === "balances" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
              <div className="flex flex-wrap items-center gap-3">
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
              {isOnline && (
                <button
                  type="button"
                  disabled={downloadingBalancesPdf}
                  onClick={() => void handleDownloadBalancesPdf()}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {downloadingBalancesPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  Download PDF
                </button>
              )}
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
              className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 border border-slate-300 rounded-lg px-3 py-1.5 flex-1 min-w-52">
                  <Search className="w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="SQL Search item, QR, done by, recipient, batch, or ref..."
                    className="text-sm outline-none w-full"
                  />
                </div>
                <select
                  value={txnTypeFilter}
                  onChange={(e) => {
                    setTxnTypeFilter(e.target.value);
                    setTxnOffset(0);
                  }}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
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
                <select
                  value={ledgerActorUserId}
                  onChange={(e) => {
                    setLedgerActorUserId(e.target.value);
                    setTxnOffset(0);
                  }}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
                >
                  <option value="">Done By: Anyone</option>
                  {persons.map((p) => (
                    <option key={p.id} value={p.id}>
                      Done By: {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={ledgerIssuedToId}
                  onChange={(e) => {
                    setLedgerIssuedToId(e.target.value);
                    setTxnOffset(0);
                  }}
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
                >
                  <option value="">Received By: Anyone</option>
                  <optgroup label="Team / Persons">
                    {persons.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                  {costCenters.length > 0 && (
                    <optgroup label="Lines / Machines / Departments">
                      {costCenters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.type})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <input
                  type="text"
                  list="recent-batches"
                  value={batchFilter}
                  onChange={(e) => setBatchFilter(e.target.value)}
                  placeholder="Filter Batch"
                  className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm w-36"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-sm font-bold"
                >
                  Search
                </button>
                {(appliedLedgerSearch ||
                  appliedBatchFilter ||
                  ledgerItem ||
                  ledgerActorUserId ||
                  ledgerIssuedToId ||
                  txnTypeFilter) && (
                  <button
                    type="button"
                    onClick={clearLedgerFilters}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-bold"
                  >
                    Clear
                  </button>
                )}
              </div>

              {canViewItems && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    Filter by Item (SQL Search, max 5)
                  </label>
                  <SqlItemPicker
                    api={api}
                    storage={storage}
                    isOnline={isOnline}
                    godownId={selectedLocation}
                    categories={categories}
                    selectedItem={ledgerItem}
                    onSelect={(it) => {
                      setLedgerItem(it);
                      setTxnOffset(0);
                    }}
                    placeholder="Filter ledger by item..."
                    showQty={false}
                    compact
                  />
                </div>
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
                    <th className="px-3 py-3 text-left">Done By</th>
                    <th className="px-3 py-3 text-left">To / Batch / Ref</th>
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {txns.length === 0 ? (
                    <tr>
                      <td colSpan={canSeePrices ? 9 : 8} className="px-4 py-8 text-center text-slate-500">
                        No transactions match your filters.
                      </td>
                    </tr>
                  ) : (
                    txns.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => void openTransactionDetail(t.id, t)}
                        className="hover:bg-blue-50/50 cursor-pointer transition-colors"
                        title="Click to view full transaction details"
                      >
                        <td className="px-3 py-2 text-slate-500 whitespace-nowrap">
                          {new Date(t.server_timestamp).toLocaleString()}
                        </td>
                        <td className="px-3 py-2">{t.godown_name}</td>
                        <td className="px-3 py-2 font-bold uppercase whitespace-nowrap">
                          {t.txn_type.replace("_", " ")}
                          {t.reversal_of && (
                            <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                              REV
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-bold text-slate-900">{t.item_name}</td>
                        <td
                          className={`px-3 py-2 text-right font-bold whitespace-nowrap ${
                            t.direction === "in" ? "text-emerald-700" : "text-blue-700"
                          }`}
                        >
                          {t.direction === "in" ? "+" : "-"}
                          {t.quantity} {t.uom}
                        </td>
                        {canSeePrices && (
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {t.value != null ? `₹${t.value}` : "Unpriced"}
                          </td>
                        )}
                        <td className="px-3 py-2">
                          <span className="font-semibold text-slate-800">
                            {t.user_name || t.user_username || "—"}
                          </span>
                          {t.user_name && t.user_username && t.user_name !== t.user_username && (
                            <span className="block text-[10px] text-slate-400">
                              @{t.user_username}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {t.issued_to_name ?? t.reference_no ?? "—"}{" "}
                          {t.cost_center_name ? `[${t.cost_center_name}] ` : ""}
                          {t.batch_no ? `(${t.batch_no}) ` : ""}
                          {t.invoice_no ? `Inv:${t.invoice_no}` : ""}
                        </td>
                        <td
                          className="px-3 py-2 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void openTransactionDetail(t.id, t)}
                              className="inline-flex items-center gap-1 text-blue-600 font-bold hover:underline"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </button>
                            {!t.reversal_of &&
                              hasAnyPerm(perms, [PERMS.STORE_ADJUSTMENT_APPROVE, PERMS.STORE_ADJUSTMENT_CREATE]) && (
                                <button
                                  type="button"
                                  onClick={() => handleReverse(t)}
                                  className="inline-flex items-center gap-1 text-red-600 font-bold hover:underline"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" /> Reverse
                                </button>
                              )}
                          </div>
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
              <form onSubmit={handleUpsertRule} className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-end gap-3">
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
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">Item (SQL Search, max 5)</label>
                  <SqlItemPicker
                    api={api}
                    storage={storage}
                    isOnline={isOnline}
                    godownId={ruleGodownId}
                    categories={categories}
                    selectedItem={ruleSelectedItem}
                    onSelect={setRuleSelectedItem}
                    placeholder="Search item for reorder rule..."
                    compact
                  />
                </div>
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

      {/* ================================================================== */}
      {/* TRANSACTION DETAIL MODAL (WHO DID, WHAT WAS DONE, FULL INFO)       */}
      {/* ================================================================== */}
      {detailTxnId && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Transaction Details
                </h2>
                <p className="text-xs font-mono text-slate-400">{detailTxnId}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailTxnId(null);
                  setDetailData(null);
                }}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading full audit &amp; approval info...
              </div>
            )}
            {detailErr && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {detailErr}
              </div>
            )}

            {detailData?.transaction && (() => {
              const t = detailData.transaction;
              return (
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">Action</div>
                      <div className="font-extrabold uppercase text-slate-900">
                        {t.txn_type.replace("_", " ")} ({t.direction})
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">Quantity</div>
                      <div
                        className={`font-extrabold ${
                          t.direction === "in" ? "text-emerald-700" : "text-blue-700"
                        }`}
                      >
                        {t.direction === "in" ? "+" : "-"}
                        {t.quantity} {t.uom}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">Godown</div>
                      <div className="font-bold text-slate-800">{t.godown_name}</div>
                    </div>
                    <div className="col-span-2 sm:col-span-2">
                      <div className="text-[11px] font-bold uppercase text-slate-400">Item</div>
                      <div className="font-bold text-slate-900">{t.item_name}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {t.item_qr_token ?? ""}
                        {t.item_sku ? ` • SKU: ${t.item_sku}` : ""}
                      </div>
                    </div>
                    {canSeePrices && (
                      <div>
                        <div className="text-[11px] font-bold uppercase text-slate-400">Rate / Value</div>
                        <div className="font-bold text-slate-900">
                          {t.value != null ? `₹${t.value.toLocaleString("en-IN")}` : "Unpriced"}
                        </div>
                        {t.rate != null && (
                          <div className="text-xs text-slate-500">@ ₹{t.rate}/{t.uom}</div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-slate-200 rounded-xl p-3.5">
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">
                        Done By (Actor)
                      </div>
                      <div className="font-bold text-slate-900">
                        {t.user_name || t.user_username || t.user_id}
                      </div>
                      <div className="text-xs text-slate-500">
                        {t.user_username ? `@${t.user_username}` : ""}
                        {detailData.actor_role ? ` • ${detailData.actor_role}` : ""}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">
                        To / Vendor / Line
                      </div>
                      <div className="font-bold text-slate-900">
                        {t.issued_to_name ?? "—"}
                      </div>
                      <div className="text-xs text-slate-500 capitalize">
                        {t.issued_to_type ? t.issued_to_type.replace("_", " ") : ""}
                        {t.cost_center_name ? ` • ${t.cost_center_name}` : ""}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">
                        Server Time
                      </div>
                      <div className="text-xs font-semibold text-slate-800">
                        {new Date(t.server_timestamp).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">
                        Device Time &amp; ID
                      </div>
                      <div className="text-xs text-slate-700">
                        {new Date(t.device_timestamp).toLocaleString()}
                      </div>
                      {t.device_id && (
                        <div className="text-[11px] font-mono text-slate-400 truncate">
                          {t.device_id}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">
                        Batch / Reference / Invoice
                      </div>
                      <div className="text-xs font-semibold text-slate-800">
                        {t.batch_no ? `Batch: ${t.batch_no}` : "No batch"}
                        {t.reference_no ? ` • Ref: ${t.reference_no}` : ""}
                        {t.invoice_no ? ` • Inv: ${t.invoice_no}` : ""}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">
                        Reason / Sync Status
                      </div>
                      <div className="text-xs text-slate-800 capitalize">
                        {t.reason_code ? t.reason_code.replace("_", " ") : "—"} • {t.sync_status ?? "synced"}
                      </div>
                    </div>
                    {t.notes && (
                      <div className="sm:col-span-2">
                        <div className="text-[11px] font-bold uppercase text-slate-400">
                          Notes
                        </div>
                        <div className="text-xs text-slate-800 bg-slate-50 p-2 rounded-lg mt-0.5">
                          {t.notes}
                        </div>
                      </div>
                    )}
                  </div>

                  {(t.reversal_of || detailData.reversed_by_id) && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-amber-900">
                        {t.reversal_of
                          ? "This entry is a reversal of an earlier transaction."
                          : "This transaction has been reversed."}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void openTransactionDetail(
                            (t.reversal_of ?? detailData.reversed_by_id)!,
                          )
                        }
                        className="font-bold text-amber-900 underline"
                      >
                        View Linked Transaction
                      </button>
                    </div>
                  )}

                  {detailData.approval && (
                    <div className="border border-slate-200 rounded-xl p-3.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold uppercase text-slate-500">
                          Approval ({detailData.approval.request_type.replace("_", " ")})
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-bold uppercase">
                          {detailData.approval.status}
                        </span>
                      </div>
                      <div>
                        Requested by{" "}
                        <strong>{detailData.approval.requested_by_name || detailData.approval.requested_by}</strong>{" "}
                        at {new Date(detailData.approval.requested_at).toLocaleString()}
                      </div>
                      {detailData.approval.reviewed_by && (
                        <div>
                          Reviewed by{" "}
                          <strong>{detailData.approval.reviewed_by_name || detailData.approval.reviewed_by}</strong>{" "}
                          {detailData.approval.reviewed_at
                            ? `at ${new Date(detailData.approval.reviewed_at).toLocaleString()}`
                            : ""}
                        </div>
                      )}
                      {detailData.approval.rejection_reason && (
                        <div className="text-red-700 font-semibold">
                          Rejection reason: {detailData.approval.rejection_reason}
                        </div>
                      )}
                    </div>
                  )}

                  {canSeePrices && detailData.audit_trail.length > 0 && (
                    <div className="border border-slate-200 rounded-xl p-3.5 space-y-2">
                      <div className="text-xs font-extrabold uppercase text-slate-500">
                        Audit Log History
                      </div>
                      <div className="space-y-2">
                        {detailData.audit_trail.map((a) => (
                          <div
                            key={a.id}
                            className="text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100"
                          >
                            <div className="flex flex-wrap justify-between gap-1 font-bold text-slate-800">
                              <span>{a.action}</span>
                              <span className="text-slate-500 font-normal">
                                {new Date(a.created_at).toLocaleString()}
                              </span>
                            </div>
                            <div className="text-slate-600">
                              Actor: {a.actor_name || a.actor_username || "System"}
                              {a.ip_address ? ` • IP: ${a.ip_address}` : ""}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* WORKER-BASED LEDGER PDF EXPORT MODAL                               */}
      {/* ================================================================== */}
      {showExportModal && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Export Ledger PDF (Background Worker)
                </h2>
                <p className="text-xs text-slate-500">
                  Generates a PDF in the background (max 1 year range) and deletes it from the server right after you download it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {exportErr && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {exportErr}
              </div>
            )}

            <form onSubmit={handleCreateExport} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setExportDateMode("month")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      exportDateMode === "month"
                        ? "bg-slate-900 text-white"
                        : "bg-white border border-slate-300 text-slate-700"
                    }`}
                  >
                    Particular Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportDateMode("range")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      exportDateMode === "range"
                        ? "bg-slate-900 text-white"
                        : "bg-white border border-slate-300 text-slate-700"
                    }`}
                  >
                    Date Range (Max 1 Year)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const end = new Date();
                    const start = new Date();
                    start.setFullYear(end.getFullYear() - 1);
                    start.setDate(start.getDate() + 1);
                    setExportDateMode("range");
                    setExportFrom(start.toISOString().slice(0, 10));
                    setExportTo(todayISO());
                  }}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  Last 1 Year (All Data)
                </button>
              </div>

              {exportDateMode === "month" ? (
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Month
                  </label>
                  <input
                    type="month"
                    required
                    value={exportMonth}
                    onChange={(e) => setExportMonth(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">From</label>
                    <input
                      type="date"
                      required
                      value={exportFrom}
                      onChange={(e) => setExportFrom(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">To</label>
                    <input
                      type="date"
                      required
                      value={exportTo}
                      onChange={(e) => setExportTo(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                    />
                  </div>
                  {exportRangeError && (
                    <p className="col-span-2 text-xs font-semibold text-red-600">
                      {exportRangeError}
                    </p>
                  )}
                </div>
              )}

              {canViewItems && (
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Particular Item (optional)
                  </label>
                  <SqlItemPicker
                    api={api}
                    storage={storage}
                    isOnline={isOnline}
                    godownId={selectedLocation}
                    categories={categories}
                    selectedItem={exportItem}
                    onSelect={setExportItem}
                    placeholder="All items (or search to filter)..."
                    showQty={false}
                    compact
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Person Received / Recipient (optional)
                  </label>
                  <select
                    value={exportIssuedToId}
                    onChange={(e) => setExportIssuedToId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">All Recipients</option>
                    <optgroup label="Team / Persons">
                      {persons.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                    {costCenters.length > 0 && (
                      <optgroup label="Lines / Machines / Departments">
                        {costCenters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.type})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Person Gave / Done By (optional)
                  </label>
                  <select
                    value={exportActorUserId}
                    onChange={(e) => setExportActorUserId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">All Staff</option>
                    {persons.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Transaction Type (optional)
                  </label>
                  <select
                    value={exportTxnType}
                    onChange={(e) => setExportTxnType(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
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
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Batch No (optional)
                  </label>
                  <input
                    type="text"
                    list="recent-batches"
                    value={exportBatchNo}
                    onChange={(e) => setExportBatchNo(e.target.value)}
                    placeholder="All batches"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={exportBusy || Boolean(exportRangeError)}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {exportBusy ? "Queueing PDF Job..." : "Generate PDF Report"}
              </button>
            </form>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase text-slate-500">
                  Recent PDF Exports
                </h3>
                <button
                  type="button"
                  onClick={() => void loadExportJobs()}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  Refresh Status
                </button>
              </div>

              {exportJobs.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center border border-dashed rounded-xl">
                  No PDF export jobs yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {exportJobs.map((job) => (
                    <div
                      key={job.id}
                      className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">
                          {job.filters.month
                            ? `Month: ${job.filters.month}`
                            : `${job.filters.from.slice(0, 10)} to ${job.filters.to.slice(0, 10)}`}
                        </div>
                        <div className="text-slate-500">
                          Created {new Date(job.created_at).toLocaleString()}
                          {job.status === "ready" || job.status === "downloaded"
                            ? ` • ${job.row_count} rows • ${formatBytes(job.file_size)}`
                            : ""}
                        </div>
                        {job.error_message && (
                          <div className="text-red-600 font-semibold">
                            {job.error_message}
                          </div>
                        )}
                      </div>

                      <div className="shrink-0">
                        {(job.status === "queued" || job.status === "processing") && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-bold">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            {job.status === "queued" ? "Queued..." : "Generating PDF..."}
                          </span>
                        )}
                        {job.status === "ready" && (
                          <button
                            type="button"
                            disabled={downloadingJobId === job.id}
                            onClick={() => void handleDownloadExport(job)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
                          >
                            {downloadingJobId === job.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            Download PDF
                          </button>
                        )}
                        {job.status === "downloaded" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Downloaded (Deleted)
                          </span>
                        )}
                        {job.status === "expired" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 font-bold">
                            <Clock className="w-3.5 h-3.5" />
                            Expired
                          </span>
                        )}
                        {job.status === "failed" && (
                          <span className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold">
                            Failed
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* QUICK ACTION MODAL (SQL CATEGORY + SEARCH LIMIT 5 & LINKED VENDORS)*/}
      {/* ================================================================== */}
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
                  setSelectedActionItem(null);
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
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Item (Filter by Category &amp; Search, top 5)
              </label>
              <SqlItemPicker
                api={api}
                storage={storage}
                isOnline={isOnline}
                godownId={formGodownId}
                categories={categories}
                inStockOnly={requiresPositiveStock}
                selectedItem={selectedActionItem}
                onSelect={setSelectedActionItem}
                placeholder="Type e.g. gr for grinder..."
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Quantity {selectedActionItem ? `(${selectedActionItem.base_uom})` : ""}
              </label>
              <input
                type="number"
                step="any"
                min="0.0001"
                required
                value={formQty}
                onChange={(e) => setFormQty(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
              {actionMode === "issue" && selectedActionItem?.approval_threshold_qty != null && (
                <p className="text-xs text-slate-500 mt-1">
                  {selectedActionItem.approval_threshold_qty === 0
                    ? "This item is exempt from qty-based large issue approval."
                    : `Large issue approval triggers at ≥ ${selectedActionItem.approval_threshold_qty} ${selectedActionItem.base_uom}.`}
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
                    <label className="block text-xs font-bold text-slate-500 mb-1">
                      Vendor (linked in Item Catalog)
                    </label>
                    <select
                      disabled={!selectedActionItem || loadingItemVendors}
                      value={formVendorId}
                      onChange={(e) => {
                        const vid = e.target.value;
                        setFormVendorId(vid);
                        const matched = receiveItemVendors.find((iv) => iv.vendor_id === vid);
                        if (matched?.last_rate != null && formRate === "") {
                          setFormRate(String(matched.last_rate));
                        }
                      }}
                      className="w-full border rounded-lg px-3 py-2 text-sm disabled:bg-slate-50"
                    >
                      {!selectedActionItem ? (
                        <option value="">Select an item first...</option>
                      ) : loadingItemVendors ? (
                        <option value="">Loading item vendors...</option>
                      ) : receiveItemVendors.length === 0 ? (
                        <option value="">No vendors linked to this item in Catalog</option>
                      ) : (
                        <>
                          <option value="">None (optional)</option>
                          {receiveItemVendors.map((iv) => (
                            <option key={iv.vendor_id} value={iv.vendor_id}>
                              {iv.vendor_name}
                              {canSeePrices && iv.last_rate != null ? ` (Last: ₹${iv.last_rate})` : ""}
                              {iv.is_preferred ? " ★ Preferred" : ""}
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                    {selectedActionItem && !loadingItemVendors && receiveItemVendors.length === 0 && (
                      <p className="text-[11px] text-amber-600 mt-1">
                        Only vendors added to this item in Catalog appear here. Link a vendor in Catalog → Items → Vendors.
                      </p>
                    )}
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
                      No team members assigned to this godown. Add them in Team &amp; Settings.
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
                      if (dir === "out" && selectedActionItem && selectedActionItem.qty_on_hand <= 0) {
                        setSelectedActionItem(null);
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

            {(actionMode === "issue" ||
              actionMode === "receive" ||
              actionMode === "return" ||
              actionMode === "transfer") && (
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Invoice No (optional)
                </label>
                <input
                  type="text"
                  value={formInvoiceNo}
                  onChange={(e) => setFormInvoiceNo(e.target.value)}
                  placeholder="e.g. INV-2026-001"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button type="button" onClick={resetQuickActionModal} className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-sm">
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
