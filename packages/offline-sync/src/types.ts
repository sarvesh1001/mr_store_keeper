
import type { SnapshotResponse, SyncOpType } from "@mr-store/shared-types";

export interface QueuedOperation {
  client_txn_id: string;
  godown_id: number;
  op_type: SyncOpType;
  device_timestamp: string;
  payload: Record<string, unknown>;
  summary_label: string;
  status: "pending" | "syncing" | "rejected";
  error_code?: string;
  error_message?: string;
  created_at: string;
}

export interface OfflineStorageAdapter {
  saveSnapshot(snapshot: SnapshotResponse): Promise<void>;
  getLastSyncCursor(): Promise<string | null>;
  applyOptimisticBalanceDelta(godownId: number, itemId: string, deltaBaseQty: number): Promise<void>;

  enqueueOperation(op: QueuedOperation): Promise<void>;
  listPendingOperations(godownId?: number, limit?: number): Promise<QueuedOperation[]>;
  listRejectedOperations(): Promise<QueuedOperation[]>;
  markOperationsSyncing(clientTxnIds: string[]): Promise<void>;
  resetOperationsToPending?(clientTxnIds: string[]): Promise<void>;
  markOperationsDone(clientTxnIds: string[]): Promise<void>;
  markOperationRejected(clientTxnId: string, errorCode: string, errorMessage: string): Promise<void>;
  dismissRejectedOperation(clientTxnId: string): Promise<void>;
  countQueue(): Promise<{ pending: number; rejected: number }>;
}