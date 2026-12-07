
import type { StoreApi } from "@mr-store/api-client";
import type { OfflineStorageAdapter, QueuedOperation } from "./types";

const MAX_BATCH_SIZE = 100;
const MAX_POLL_ATTEMPTS = 30;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function generateUUID(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export class OfflineSyncEngine {
  private flushing = false;

  constructor(
    private readonly api: StoreApi,
    private readonly storage: OfflineStorageAdapter,
  ) {}

  async syncSnapshot(forceFull = false): Promise<void> {
    const cursor = forceFull ? null : await this.storage.getLastSyncCursor();
    const snap = await this.api.getSyncSnapshot(cursor ?? undefined);
    await this.storage.saveSnapshot(snap);
  }

  /**
   * Queue an offline stock issue.
   *
   * baseQty is used only for the optimistic local balance delta.
   * The backend derives the base quantity using the item's conversion factor.
   */
  async queueIssue(params: {
    godownId: number;
    itemId: string;
    baseQty: number;
    quantity: number;
    uom?: string;
    issuedToType: string;
    issuedToId?: string;
    issuedToName?: string;
    costCenterId?: string;
    batchNo?: string;
    summaryLabel: string;
  }): Promise<void> {
    const now = new Date().toISOString();

    await this.storage.enqueueOperation({
      client_txn_id: generateUUID(),
      godown_id: params.godownId,
      op_type: "stock.issue",
      device_timestamp: now,
      payload: {
        item_id: params.itemId,
        quantity: params.quantity,
        uom: params.uom,
        issued_to_type: params.issuedToType,
        issued_to_id: params.issuedToId,
        issued_to_name: params.issuedToName,
        cost_center_id: params.costCenterId,
        batch_no: params.batchNo,
      },
      summary_label: params.summaryLabel,
      status: "pending",
      created_at: now,
    });

    await this.storage.applyOptimisticBalanceDelta(
      params.godownId,
      params.itemId,
      -params.baseQty,
    );
  }

  /**
   * Queue an offline stock return.
   * The server validates RETURN_EXCEEDS_ISSUED.
   */
  async queueReturn(params: {
    godownId: number;
    itemId: string;
    baseQty: number;
    quantity: number;
    uom?: string;
    issuedToType?: string;
    issuedToId?: string;
    issuedToName?: string;
    costCenterId?: string;
    reasonCode?: string;
    batchNo?: string;
    summaryLabel: string;
  }): Promise<void> {
    const now = new Date().toISOString();

    await this.storage.enqueueOperation({
      client_txn_id: generateUUID(),
      godown_id: params.godownId,
      op_type: "stock.return",
      device_timestamp: now,
      payload: {
        item_id: params.itemId,
        quantity: params.quantity,
        uom: params.uom,
        issued_to_type: params.issuedToType,
        issued_to_id: params.issuedToId,
        issued_to_name: params.issuedToName,
        cost_center_id: params.costCenterId,
        reason_code: params.reasonCode,
        batch_no: params.batchNo,
      },
      summary_label: params.summaryLabel,
      status: "pending",
      created_at: now,
    });

    await this.storage.applyOptimisticBalanceDelta(
      params.godownId,
      params.itemId,
      params.baseQty,
    );
  }

  async queueReceive(params: {
    godownId: number;
    itemId: string;
    baseQty: number;
    quantity: number;
    uom?: string;
    rate?: number;
    vendorId?: string;
    summaryLabel: string;
  }): Promise<void> {
    const now = new Date().toISOString();

    await this.storage.enqueueOperation({
      client_txn_id: generateUUID(),
      godown_id: params.godownId,
      op_type: "stock.receive",
      device_timestamp: now,
      payload: {
        item_id: params.itemId,
        quantity: params.quantity,
        uom: params.uom,
        rate: params.rate,
        vendor_id: params.vendorId,
      },
      summary_label: params.summaryLabel,
      status: "pending",
      created_at: now,
    });

    await this.storage.applyOptimisticBalanceDelta(
      params.godownId,
      params.itemId,
      params.baseQty,
    );
  }

  async queueAdjust(params: {
    godownId: number;
    itemId: string;
    baseQty: number;
    quantity: number;
    direction: "in" | "out";
    reasonCode: string;
    uom?: string;
    summaryLabel: string;
  }): Promise<void> {
    const now = new Date().toISOString();

    await this.storage.enqueueOperation({
      client_txn_id: generateUUID(),
      godown_id: params.godownId,
      op_type: "stock.adjust",
      device_timestamp: now,
      payload: {
        item_id: params.itemId,
        direction: params.direction,
        quantity: params.quantity,
        uom: params.uom,
        reason_code: params.reasonCode,
      },
      summary_label: params.summaryLabel,
      status: "pending",
      created_at: now,
    });

    await this.storage.applyOptimisticBalanceDelta(
      params.godownId,
      params.itemId,
      params.direction === "in" ? params.baseQty : -params.baseQty,
    );
  }

  async queueOpening(params: {
    godownId: number;
    itemId: string;
    baseQty: number;
    quantity: number;
    uom?: string;
    rate?: number;
    batchNo?: string;
    referenceNo?: string;
    notes?: string;
    summaryLabel: string;
  }): Promise<void> {
    const now = new Date().toISOString();

    await this.storage.enqueueOperation({
      client_txn_id: generateUUID(),
      godown_id: params.godownId,
      op_type: "stock.opening",
      device_timestamp: now,
      payload: {
        item_id: params.itemId,
        quantity: params.quantity,
        uom: params.uom,
        rate: params.rate,
        batch_no: params.batchNo,
        reference_no: params.referenceNo,
        notes: params.notes,
      },
      summary_label: params.summaryLabel,
      status: "pending",
      created_at: now,
    });

    await this.storage.applyOptimisticBalanceDelta(
      params.godownId,
      params.itemId,
      params.baseQty,
    );
  }

  async queueTransfer(params: {
    godownId: number;
    toGodownId: number;
    itemId: string;
    baseQty: number;
    quantity: number;
    uom?: string;
    batchNo?: string;
    referenceNo?: string;
    notes?: string;
    summaryLabel: string;
  }): Promise<void> {
    const now = new Date().toISOString();

    await this.storage.enqueueOperation({
      client_txn_id: generateUUID(),
      godown_id: params.godownId,
      op_type: "stock.transfer",
      device_timestamp: now,
      payload: {
        item_id: params.itemId,
        to_godown_id: params.toGodownId,
        quantity: params.quantity,
        uom: params.uom,
        batch_no: params.batchNo,
        reference_no: params.referenceNo,
        notes: params.notes,
      },
      summary_label: params.summaryLabel,
      status: "pending",
      created_at: now,
    });

    await this.storage.applyOptimisticBalanceDelta(
      params.godownId,
      params.itemId,
      -params.baseQty,
    );

    await this.storage.applyOptimisticBalanceDelta(
      params.toGodownId,
      params.itemId,
      params.baseQty,
    );
  }

  async queueProductionOutput(params: {
    godownId: number;
    payload: Record<string, unknown>;
    summaryLabel: string;
  }): Promise<void> {
    const now = new Date().toISOString();

    await this.storage.enqueueOperation({
      client_txn_id: generateUUID(),
      godown_id: params.godownId,
      op_type: "production.output",
      device_timestamp: now,
      payload: params.payload,
      summary_label: params.summaryLabel,
      status: "pending",
      created_at: now,
    });
  }

  async queueStockTakeSync(params: {
    godownId: number;
    notes?: string;
    preloadItems?: boolean;
    lines: Array<{
      item_id: string;
      counted_qty: number;
      reason_code?: string;
      notes?: string;
    }>;
    submit: boolean;
    summaryLabel: string;
  }): Promise<void> {
    const now = new Date().toISOString();

    await this.storage.enqueueOperation({
      client_txn_id: generateUUID(),
      godown_id: params.godownId,
      op_type: "stock_take.sync",
      device_timestamp: now,
      payload: {
        notes: params.notes,
        preload_items: params.preloadItems ?? false,
        lines: params.lines,
        submit: params.submit,
        device_timestamp: now,
      },
      summary_label: params.summaryLabel,
      status: "pending",
      created_at: now,
    });
  }

  async flushOutbox(): Promise<{ synced: number; rejected: number }> {
    if (this.flushing) {
      return { synced: 0, rejected: 0 };
    }

    this.flushing = true;

    let totalSynced = 0;
    let totalRejected = 0;

    try {
      while (true) {
        const pending = await this.storage.listPendingOperations(
          undefined,
          MAX_BATCH_SIZE,
        );

        if (pending.length === 0) {
          break;
        }

        // Each batch must target one godown/X-Location-ID.
        const firstGodownId = pending[0].godown_id;

        const chunk: QueuedOperation[] = pending
          .filter((op) => op.godown_id === firstGodownId)
          .slice(0, MAX_BATCH_SIZE);

        if (chunk.length === 0) {
          break;
        }

        const clientBatchId = generateUUID();
        const ids = chunk.map((op) => op.client_txn_id);

        // Mark before sending to avoid concurrent flushes processing
        // the same operations.
        await this.storage.markOperationsSyncing(ids);

        try {
          const accepted = await this.api.enqueueSyncBatch(
            {
              client_batch_id: clientBatchId,
              operations: chunk.map((op, idx) => ({
                seq: idx + 1,
                op_type: op.op_type,
                client_txn_id: op.client_txn_id,
                device_timestamp: op.device_timestamp,
                payload: op.payload,
              })),
            },
            firstGodownId,
          );

          let batch = accepted.batch;
          let pollDelay = accepted.poll_after_ms || 1000;

          for (
            let attempt = 0;
            attempt < MAX_POLL_ATTEMPTS;
            attempt++
          ) {
            if (
              batch.status === "completed" ||
              batch.status === "partial" ||
              batch.status === "failed"
            ) {
              break;
            }

            await sleep(pollDelay);

            batch = await this.api.getSyncBatch(batch.id);

            pollDelay = Math.min(3000, pollDelay + 300);
          }

          // The backend is still processing, or polling exhausted.
          // Reset local operations so the next flush can recover them.
          if (
            batch.status === "queued" ||
            batch.status === "processing"
          ) {
            await this.storage.resetOperationsToPending?.(ids);
            break;
          }

          const doneIds: string[] = [];

          for (const resItem of batch.items ?? []) {
            if (
              resItem.status === "synced" ||
              resItem.status === "duplicate"
            ) {
              doneIds.push(resItem.client_txn_id);
              totalSynced++;
            } else if (resItem.status === "rejected") {
              await this.storage.markOperationRejected(
                resItem.client_txn_id,
                resItem.error_code ?? "SYNC_REJECTED",
                resItem.error_message ?? "Could not sync this entry",
              );

              totalRejected++;
            }
          }

          if (doneIds.length > 0) {
            await this.storage.markOperationsDone(doneIds);
          }

          // Important: Any items not returned by the backend must not
          // remain stuck in syncing. Reset unresolved items.
          const resolvedIds = new Set([
            ...doneIds,
            ...(batch.items ?? [])
              .filter((item) => item.status === "rejected")
              .map((item) => item.client_txn_id),
          ]);

          const unresolvedIds = ids.filter(
            (id) => !resolvedIds.has(id),
          );

          if (unresolvedIds.length > 0) {
            await this.storage.resetOperationsToPending?.(unresolvedIds);
          }
        } catch (err) {
          // Network error, request timeout, polling error, or storage
          // processing error: release the operations for another flush.
          await this.storage.resetOperationsToPending?.(ids);

          throw err;
        }
      }

      // Refresh authoritative balances after any successful or rejected
      // operation to reconcile optimistic local balance changes.
      if (totalSynced > 0 || totalRejected > 0) {
        await this.syncSnapshot(false);
      }

      return {
        synced: totalSynced,
        rejected: totalRejected,
      };
    } finally {
      this.flushing = false;
    }
  }
}
