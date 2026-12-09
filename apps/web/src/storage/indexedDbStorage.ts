import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { OfflineStorageAdapter, QueuedOperation } from "@mr-store/offline-sync";
import type {
  Category,
  CostCenter,
  Item,
  Person,
  SnapshotResponse,
  StockBalance,
  StockItemSearchResult,
  StoreLocation,
  Vendor,
} from "@mr-store/shared-types";

interface BalanceRecord {
  key: string; // `${godown_id}:${item_id}`
  godown_id: number;
  item_id: string;
  qty_on_hand: number;
  value_on_hand: number;
  reorder_point: number;
  updated_at: string;
}

interface MrStoreIDB extends DBSchema {
  meta: { key: string; value: string };
  locations: { key: number; value: StoreLocation };
  categories: { key: string; value: Category };
  vendors: { key: string; value: Vendor };
  cost_centers: { key: string; value: CostCenter };
  persons: { key: string; value: Person };
  items: { key: string; value: Item };
  balances: { key: string; value: BalanceRecord };
  outbox: { key: string; value: QueuedOperation };
}

const DB_NAME = "mrstore_pwa_offline";
const DB_VERSION = 1;

export class IndexedDbOfflineStorage implements OfflineStorageAdapter {
  private dbPromise: Promise<IDBPDatabase<MrStoreIDB>> | null = null;

  private db(): Promise<IDBPDatabase<MrStoreIDB>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<MrStoreIDB>(DB_NAME, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
          if (!db.objectStoreNames.contains("locations"))
            db.createObjectStore("locations", { keyPath: "id" });
          if (!db.objectStoreNames.contains("categories"))
            db.createObjectStore("categories", { keyPath: "id" });
          if (!db.objectStoreNames.contains("vendors"))
            db.createObjectStore("vendors", { keyPath: "id" });
          if (!db.objectStoreNames.contains("cost_centers"))
            db.createObjectStore("cost_centers", { keyPath: "id" });
          if (!db.objectStoreNames.contains("persons"))
            db.createObjectStore("persons", { keyPath: "id" });
          if (!db.objectStoreNames.contains("items"))
            db.createObjectStore("items", { keyPath: "id" });
          if (!db.objectStoreNames.contains("balances"))
            db.createObjectStore("balances", { keyPath: "key" });
          if (!db.objectStoreNames.contains("outbox"))
            db.createObjectStore("outbox", { keyPath: "client_txn_id" });
        },
      });
    }
    return this.dbPromise;
  }
  async searchStockItems(opts: {
    godownId?: number;
    categoryId?: string;
    q?: string;
    inStockOnly?: boolean;
    limit?: number;
  }): Promise<StockItemSearchResult[]> {
    const db = await this.db();
    const limit = Math.min(Math.max(opts.limit ?? 5, 1), 5);
    const q = (opts.q ?? "").trim().toLowerCase();

    const [items, rawBal] = await Promise.all([
      db.getAll("items"),
      db.getAll("balances"),
    ]);

    const qtyByItem = new Map<string, number>();
    for (const b of rawBal) {
      if (opts.godownId && opts.godownId > 0) {
        if (b.godown_id === opts.godownId) {
          qtyByItem.set(b.item_id, b.qty_on_hand);
        }
      } else {
        qtyByItem.set(b.item_id, (qtyByItem.get(b.item_id) ?? 0) + b.qty_on_hand);
      }
    }

    const matched = items
      .filter((it) => {
        if (!it.is_active) return false;
        if (opts.categoryId && it.category_id !== opts.categoryId) return false;
        const qty = qtyByItem.get(it.id) ?? 0;
        if (opts.inStockOnly && qty <= 0) return false;
        if (!q) return true;
        return (
          it.name.toLowerCase().includes(q) ||
          (it.short_name ?? "").toLowerCase().includes(q) ||
          (it.sku ?? "").toLowerCase().includes(q) ||
          it.qr_token.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (q) {
          const aExact = a.name.toLowerCase() === q ? 0 : a.name.toLowerCase().startsWith(q) ? 1 : 2;
          const bExact = b.name.toLowerCase() === q ? 0 : b.name.toLowerCase().startsWith(q) ? 1 : 2;
          if (aExact !== bExact) return aExact - bExact;
        }
        return a.name.localeCompare(b.name);
      })
      .slice(0, limit);

    return matched.map((it) => ({
      id: it.id,
      name: it.name,
      short_name: it.short_name,
      sku: it.sku,
      qr_token: it.qr_token,
      category_id: it.category_id,
      category_name: it.category_name,
      base_uom: it.base_uom,
      issue_uom: it.issue_uom,
      conversion_factor: it.conversion_factor,
      approval_threshold_qty: it.approval_threshold_qty,
      qty_on_hand: qtyByItem.get(it.id) ?? 0,
    }));
  }
  async clearAll(): Promise<void> {
    if (typeof window === "undefined") return;
    const db = await this.db();
    const stores = [
      "meta",
      "locations",
      "categories",
      "vendors",
      "cost_centers",
      "persons",
      "items",
      "balances",
      "outbox",
    ] as const;
    const tx = db.transaction([...stores], "readwrite");
    for (const s of stores) await tx.objectStore(s).clear();
    await tx.done;
  }

  async getLastSyncCursor(): Promise<string | null> {
    if (typeof window === "undefined") return null;
    const db = await this.db();
    return (await db.get("meta", "last_sync_time")) ?? null;
  }

  async saveSnapshot(snap: SnapshotResponse): Promise<void> {
    if (typeof window === "undefined") return;
    const db = await this.db();
    const tx = db.transaction(
      [
        "meta",
        "locations",
        "categories",
        "vendors",
        "cost_centers",
        "persons",
        "items",
        "balances",
      ],
      "readwrite",
    );

    await tx.objectStore("meta").put(snap.server_time, "last_sync_time");
    await tx.objectStore("meta").put(JSON.stringify(snap.settings), "company_settings");

    await tx.objectStore("locations").clear();
    for (const l of snap.locations) await tx.objectStore("locations").put(l);

    if (!snap.is_delta) {
      await tx.objectStore("categories").clear();
      await tx.objectStore("vendors").clear();
      await tx.objectStore("cost_centers").clear();
      await tx.objectStore("persons").clear();
      await tx.objectStore("items").clear();
      await tx.objectStore("balances").clear();
    }

    for (const c of snap.categories) await tx.objectStore("categories").put(c);
    for (const v of snap.vendors) await tx.objectStore("vendors").put(v);
    for (const cc of snap.cost_centers) await tx.objectStore("cost_centers").put(cc);
    for (const p of snap.persons) await tx.objectStore("persons").put(p);
    for (const it of snap.items) await tx.objectStore("items").put(it);
    for (const b of snap.balances) {
      await tx.objectStore("balances").put({
        key: `${b.godown_id}:${b.item_id}`,
        godown_id: b.godown_id,
        item_id: b.item_id,
        qty_on_hand: b.qty_on_hand,
        value_on_hand: b.value_on_hand,
        reorder_point: b.reorder_point,
        updated_at: b.updated_at,
      });
    }
    await tx.done;
  }

  async applyOptimisticBalanceDelta(
    godownId: number,
    itemId: string,
    deltaBaseQty: number,
  ): Promise<void> {
    if (typeof window === "undefined") return;
    const db = await this.db();
    const key = `${godownId}:${itemId}`;
    const existing = await db.get("balances", key);
    const item = existing ? undefined : await db.get("items", itemId);
    const nextQty = Math.max(0, (existing?.qty_on_hand ?? 0) + deltaBaseQty);
    await db.put("balances", {
      key,
      godown_id: godownId,
      item_id: itemId,
      qty_on_hand: nextQty,
      value_on_hand: existing?.value_on_hand ?? 0,
      reorder_point: existing?.reorder_point ?? item?.reorder_point ?? 0,
      updated_at: new Date().toISOString(),
    });
  }

  async enqueueOperation(op: QueuedOperation): Promise<void> {
    const db = await this.db();
    await db.put("outbox", op);
  }
  async getCategories(): Promise<Category[]> {
    const db = await this.db();
    return (await db.getAll("categories"))
      .filter((c) => c.is_active)
      .sort(
        (a, b) =>
          (a.display_order ?? 100) - (b.display_order ?? 100) ||
          a.name.localeCompare(b.name),
      );
  }

  async retryRejectedOperation(clientTxnId: string): Promise<void> {
    const db = await this.db();
    const row = await db.get("outbox", clientTxnId);
    if (row && row.status === "rejected") {
      await db.put("outbox", {
        ...row,
        status: "pending",
        error_code: undefined,
        error_message: undefined,
      });
    }
  }
  async listPendingOperations(godownId?: number, limit = 100): Promise<QueuedOperation[]> {
    const db = await this.db();
    const all = await db.getAll("outbox");
    return all
      .filter(
        (op) =>
          (op.status === "pending" || op.status === "syncing") &&
          (godownId === undefined || op.godown_id === godownId),
      )
      .sort((a, b) => a.device_timestamp.localeCompare(b.device_timestamp))
      .slice(0, limit);
  }

  async listRejectedOperations(): Promise<QueuedOperation[]> {
    const db = await this.db();
    const all = await db.getAll("outbox");
    return all
      .filter((op) => op.status === "rejected")
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async markOperationsSyncing(clientTxnIds: string[]): Promise<void> {
    if (clientTxnIds.length === 0) return;
    const db = await this.db();
    const tx = db.transaction("outbox", "readwrite");
    for (const id of clientTxnIds) {
      const row = await tx.store.get(id);
      if (row) await tx.store.put({ ...row, status: "syncing" });
    }
    await tx.done;
  }

  async resetOperationsToPending(clientTxnIds: string[]): Promise<void> {
    if (clientTxnIds.length === 0) return;
    const db = await this.db();
    const tx = db.transaction("outbox", "readwrite");
    for (const id of clientTxnIds) {
      const row = await tx.store.get(id);
      if (row && row.status === "syncing") {
        await tx.store.put({
          ...row,
          status: "pending",
          error_code: undefined,
          error_message: undefined,
        });
      }
    }
    await tx.done;
  }

  async markOperationsDone(clientTxnIds: string[]): Promise<void> {
    if (clientTxnIds.length === 0) return;
    const db = await this.db();
    const tx = db.transaction("outbox", "readwrite");
    for (const id of clientTxnIds) await tx.store.delete(id);
    await tx.done;
  }

  async markOperationRejected(
    clientTxnId: string,
    errorCode: string,
    errorMessage: string,
  ): Promise<void> {
    const db = await this.db();
    const row = await db.get("outbox", clientTxnId);
    if (row) {
      await db.put("outbox", {
        ...row,
        status: "rejected",
        error_code: errorCode,
        error_message: errorMessage,
      });
    }
  }

  async dismissRejectedOperation(clientTxnId: string): Promise<void> {
    const db = await this.db();
    await db.delete("outbox", clientTxnId);
  }

  async countQueue(): Promise<{ pending: number; rejected: number }> {
    if (typeof window === "undefined") return { pending: 0, rejected: 0 };
    const db = await this.db();
    const all = await db.getAll("outbox");
    let pending = 0;
    let rejected = 0;
    for (const op of all) {
      if (op.status === "pending" || op.status === "syncing") pending++;
      else if (op.status === "rejected") rejected++;
    }
    return { pending, rejected };
  }

  // ── Offline Read Helpers ──────────────────────────────────────────────────

  async getLocations(): Promise<StoreLocation[]> {
    const db = await this.db();
    return (await db.getAll("locations")).sort((a, b) => a.name.localeCompare(b.name));
  }

  async getItems(): Promise<Item[]> {
    const db = await this.db();
    return (await db.getAll("items"))
      .filter((i) => i.is_active)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getPersons(godownId?: number): Promise<Person[]> {
    const db = await this.db();
    void godownId; // Snapshot already holds company active persons/employees
    return (await db.getAll("persons"))
      .filter((p) => p.is_active)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getCostCenters(): Promise<CostCenter[]> {
    const db = await this.db();
    return (await db.getAll("cost_centers"))
      .filter((c) => c.is_active)
      .sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name));
  }

  async getVendors(): Promise<Vendor[]> {
    const db = await this.db();
    return (await db.getAll("vendors"))
      .filter((v) => v.is_active)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getStockBalances(godownFilter?: string | number): Promise<StockBalance[]> {
    const db = await this.db();
    const [rawBal, items, locs] = await Promise.all([
      db.getAll("balances"),
      db.getAll("items"),
      db.getAll("locations"),
    ]);
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const locMap = new Map(locs.map((l) => [l.id, l]));

    return rawBal
      .filter((b) => {
        if (
          godownFilter !== undefined &&
          godownFilter !== "ALL" &&
          String(b.godown_id) !== String(godownFilter)
        ) {
          return false;
        }
        const it = itemMap.get(b.item_id);
        return !it || it.is_active;
      })
      .map((b) => {
        const it = itemMap.get(b.item_id);
        const loc = locMap.get(b.godown_id);
        const rp = b.reorder_point || it?.reorder_point || 0;
        return {
          company_id: 0,
          godown_id: b.godown_id,
          godown_name: loc?.name ?? `#${b.godown_id}`,
          branch_code: loc?.branch_code,
          godown_code: loc?.code,
          item_id: b.item_id,
          item_name: it?.name ?? b.item_id,
          base_uom: it?.base_uom ?? "pcs",
          qr_token: it?.qr_token ?? "",
          qty_on_hand: b.qty_on_hand,
          value_on_hand: b.value_on_hand,
          reorder_point: rp,
          moving_avg_rate: it?.moving_avg_rate,
          is_low_stock: rp > 0 && b.qty_on_hand <= rp,
          updated_at: b.updated_at,
        };
      })
      .sort((a, b) => a.item_name.localeCompare(b.item_name));
  }
}