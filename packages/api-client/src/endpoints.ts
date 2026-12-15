import type {
  ActorSummary,
  ApprovalRequest,
  BatchChoice,
  BulkSetupJob,
  Category,
  CompanyRole,
  CompanySettings,
  CostCenter,
  Employee,
  Item,
  ItemVendor,
  LoginRequest,
  LoginResponse,
  LowStockItem,
  NotificationListResponse,
  OutputEntry,
  OutputListResponse,
  PaginatedResponse,
  Person,
  ReorderRule,
  SnapshotResponse,
  StockBalance,
  StockTakeSession,
  StockTransaction,
  StoreLocation,
  StoreNotification,
  SyncBatch,
  CreateLedgerExportRequest,
  LedgerExportJob,
  StockItemSearchResult,
  TransactionDetail,
  SyncOpType,
  Vendor,
  ATPResult,
  BOMHeader, GodownStockAvailability, ProductionHold, ProductionRun
} from "@mr-store/shared-types";
import type { MrStoreApiClient } from "./client";

export function createStoreApi(client: MrStoreApiClient) {
  return {
    // Auth
    login: (body: LoginRequest) =>
      client.request<LoginResponse>("/auth/login", { method: "POST", body, skipAuth: true }),
    selectCompany: (selection_token: string, company_uuid: string) =>
      client.request<LoginResponse>("/auth/select-company", {
        method: "POST",
        body: { selection_token, company_uuid },
        skipAuth: true,
      }),
    me: () => client.request<ActorSummary>("/auth/me"),
    logout: () => client.request<{ logged_out: boolean }>("/auth/logout", { method: "POST" }),
    changePassword: (current_password: string, new_password: string) =>
      client.request<{ password_changed: boolean }>("/auth/password/change", {
        method: "POST",
        body: { current_password, new_password },
      }),

    // Locations, Roles, Employees, Settings
    resetEmployeePassword: (
      userId: string,
      body: { new_password: string; must_change_password?: boolean },
    ) =>
      client.request<{ password_reset: boolean; user_id: string }>(
        `/store/users/${userId}/reset-password`,
        { method: "POST", body },
      ),
    myLocations: () => client.request<StoreLocation[]>("/store/my-locations"),
    listLocations: (status: "active" | "inactive" | "all" = "active") =>
      client.request<StoreLocation[]>("/store/locations", { query: { status } }),
    createLocation: (body: Partial<StoreLocation> & { name: string; branch_code: string; code: string }) =>
      client.request<StoreLocation>("/store/locations", { method: "POST", body }),
    updateLocation: (locationId: number, body: Partial<StoreLocation>) =>
      client.request<StoreLocation>(`/store/locations/${locationId}`, { method: "PATCH", body }),
    listRoles: () => client.request<CompanyRole[]>("/store/roles"),
    createRole: (body: { role_name: string; role_level: number; description?: string; permissions: string[] }) =>
      client.request<CompanyRole>("/store/roles", { method: "POST", body }),
    updateRolePermissions: (roleId: string, permissions: string[]) =>
      client.request<CompanyRole>(`/store/roles/${roleId}/permissions`, { method: "PATCH", body: { permissions } }),
    listEmployees: (query?: {
      q?: string;
      status?: "active" | "inactive" | "all";
    }) =>
      client.request<Employee[]>("/store/users", {
        query,
      }),
    createEmployee: (body: Record<string, unknown>) =>
      client.request<Employee>("/store/users", { method: "POST", body }),
    updateEmployee: (userId: string, body: Record<string, unknown>) =>
      client.request<Employee>(`/store/users/${userId}`, { method: "PATCH", body }),
    getSettings: () => client.request<CompanySettings>("/store/settings"),
    updateSettings: (body: Partial<CompanySettings> & { clear_threshold_amount?: boolean; clear_threshold_qty?: boolean }) =>
      client.request<CompanySettings>("/store/settings", { method: "PUT", body }),
    listItemVendors: (itemId: string) =>
      client.request<ItemVendor[]>(`/store/items/${itemId}/vendors`),
    upsertItemVendor: (
      itemId: string,
      vendorId: string,
      body: { last_rate?: number; lead_time_days?: number; is_preferred: boolean },
    ) =>
      client.request<{ updated: boolean }>(`/store/items/${itemId}/vendors/${vendorId}`, {
        method: "PUT",
        body,
      }),
    deleteItemVendor: (itemId: string, vendorId: string) =>
      client.request<{ deleted: boolean }>(`/store/items/${itemId}/vendors/${vendorId}`, {
        method: "DELETE",
      }),
    listVendorItems: (vendorId: string) =>
      client.request<ItemVendor[]>(`/store/vendors/${vendorId}/items`),

    // Catalog
    listCategories: () => client.request<Category[]>("/store/categories"),
    createCategory: (body: Partial<Category> & { name: string }) =>
      client.request<Category>("/store/categories", { method: "POST", body }),
    updateCategory: (id: string, body: Partial<Category>) =>
      client.request<Category>(`/store/categories/${id}`, { method: "PATCH", body }),
    listVendors: (q?: string) => client.request<Vendor[]>("/store/vendors", { query: { q } }),
    createVendor: (body: Partial<Vendor> & { name: string }) =>
      client.request<Vendor>("/store/vendors", { method: "POST", body }),
    updateVendor: (id: string, body: Partial<Vendor>) =>
      client.request<Vendor>(`/store/vendors/${id}`, { method: "PATCH", body }),
    listCostCenters: (type?: string) => client.request<CostCenter[]>("/store/cost-centers", { query: { type } }),
    createCostCenter: (body: Partial<CostCenter> & { name: string; type: string }) =>
      client.request<CostCenter>("/store/cost-centers", { method: "POST", body }),
    updateCostCenter: (id: string, body: Partial<CostCenter>) =>
      client.request<CostCenter>(`/store/cost-centers/${id}`, { method: "PATCH", body }),
    listPersons: (q?: string, godownId?: number) =>
      client.request<Person[]>("/store/persons", {
        query: { q, godown_id: godownId },
      }),

    listItems: (query?: { q?: string; category_id?: string; limit?: number; offset?: number }) =>
      client.request<PaginatedResponse<Item>>("/store/items", { query }),
    getItemByQR: (qrToken: string) =>
      client.request<Item>(`/store/items/qr/${encodeURIComponent(qrToken)}`),
    createItem: (body: Partial<Item> & { name: string; base_uom: string }) =>
      client.request<Item>("/store/items", { method: "POST", body }),
    updateItem: (
      id: string,
      body: Partial<Item> & { clear_approval_threshold_qty?: boolean },
    ) =>
      client.request<Item>(`/store/items/${id}`, { method: "PATCH", body }),
    listBalances: (query?: { q?: string; low_only?: boolean }, locationOverride?: string | number) =>
      client.request<StockBalance[]>("/store/stock/balance", { query, locationOverride }),
    removeGodownItem: (itemId: string, locationOverride?: string | number) =>
      client.request<{ removed: boolean }>(`/store/stock/balance/${itemId}`, {
        method: "DELETE",
        locationOverride,
      }),
    listLowStock: (locationOverride?: string | number) =>
      client.request<LowStockItem[]>("/store/stock/low-stock", { locationOverride }),
    listTransactions: (query?: Record<string, string | number | undefined>, locationOverride?: string | number) =>
      client.request<PaginatedResponse<StockTransaction>>("/store/stock/transactions", { query, locationOverride }),
    getTransactionDetail: (id: string, locationOverride?: string | number) =>
      client.request<TransactionDetail>(`/store/stock/transactions/${id}`, {
        locationOverride,
      }),
    searchStockItems: (
      query?: {
        q?: string;
        category_id?: string;
        in_stock_only?: boolean;
        limit?: number;
      },
      locationOverride?: string | number,
    ) =>
      client.request<StockItemSearchResult[]>("/store/stock/items-search", {
        query,
        locationOverride,
      }),
    createLedgerExport: (
      body: CreateLedgerExportRequest,
      locationOverride?: string | number,
    ) =>
      client.request<LedgerExportJob>("/store/stock/exports", {
        method: "POST",
        body,
        locationOverride,
      }),
    listLedgerExports: (locationOverride?: string | number) =>
      client.request<LedgerExportJob[]>("/store/stock/exports", {
        locationOverride,
      }),
    getLedgerExport: (jobId: string, locationOverride?: string | number) =>
      client.request<LedgerExportJob>(`/store/stock/exports/${jobId}`, {
        locationOverride,
      }),
    downloadLedgerExport: (jobId: string, locationOverride?: string | number) =>
      client.requestBlob(`/store/stock/exports/${jobId}/download`, {
        locationOverride,
        timeoutMs: 30000,
      }),
    receiveStock: (body: Record<string, unknown>, locationOverride?: string | number) =>
      client.request<StockTransaction>("/store/stock/receive", { method: "POST", body, locationOverride }),
    issueStock: (body: Record<string, unknown>, locationOverride?: string | number) =>
      client.request<StockTransaction>("/store/stock/issue", { method: "POST", body, locationOverride }),
    returnStock: (body: Record<string, unknown>, locationOverride?: string | number) =>
      client.request<StockTransaction>("/store/stock/return", { method: "POST", body, locationOverride }),
    adjustStock: (body: Record<string, unknown>, locationOverride?: string | number) =>
      client.request<StockTransaction>("/store/stock/adjust", { method: "POST", body, locationOverride }),
    transferStock: (body: Record<string, unknown>, locationOverride?: string | number) =>
      client.request<{ transfer_out: StockTransaction; transfer_in: StockTransaction }>("/store/stock/transfer", {
        method: "POST",
        body,
        locationOverride,
      }),
    reverseTransaction: (id: string, locationOverride?: string | number) =>
      client.request<StockTransaction>(`/store/stock/transactions/${id}/reverse`, { method: "POST", locationOverride }),
    listReorderRules: (locationOverride?: string | number) =>
      client.request<ReorderRule[]>("/store/stock/reorder-rules", { locationOverride }),
    upsertReorderRule: (body: Record<string, unknown>, locationOverride?: string | number) =>
      client.request<ReorderRule>("/store/stock/reorder-rules", { method: "PUT", body, locationOverride }),

    // Store Owner Plan & Billing (Razorpay — Per-Godown Location Pricing)
    getStoreBillingOverview: () =>
      client.request<{
        limits: {
          Plan: string;
          PlanName: string;
          MaxUsers: number;
          MaxLocations: number;
          MaxItems: number;
          PurchasedLocations?: number;
        };
        usage: { users: number; locations: number; items: number };
        subscription: {
          subscription_id: string;
          plan_code: string;
          status: string;
          billing_cycle: string;
          period_end: string;
          location_quantity?: number;
          unit_price_locked_in?: number;
          price_locked_in?: number;
          days_remaining: number;
          is_in_trial: boolean;
          is_usable: boolean;
        } | null;
        plans: Array<{
          code: string;
          name: string;
          description?: string;
          pricing_model?: string;
          price_monthly_inr: number;
          price_yearly_inr: number;
          max_users: number;
          max_locations: number;
          max_items: number;
          features: Record<string, boolean>;
        }>;
      }>("/store/billing/overview"),
    listStoreInvoices: () =>
      client.request<{
        items: Array<{
          invoice_id: string;
          invoice_number: string;
          invoice_date: string;
          total: number;
          status: string;
        }>;
      }>("/store/billing/invoices"),
    previewStoreCoupon: (body: {
      code: string;
      plan_code: string;
      billing_cycle: string;
      base_amount: number;
    }) =>
      client.request<{
        base_amount: number;
        discount_amount: number;
        final_amount: number;
      }>("/store/billing/coupons/preview", { method: "POST", body }),
    createStoreCheckout: (body: {
      plan_code: string;
      billing_cycle: string;
      location_quantity?: number;
      coupon_code?: string;
    }) =>
      client.request<{
        free_activation: boolean;
        key_id?: string;
        order_id?: string;
        amount_paise: number;
        currency: string;
        invoice_id: string;
        invoice_number: string;
        total: number;
      }>("/store/billing/checkout", { method: "POST", body }),
    verifyStoreRazorpay: (body: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }) =>
      client.request<{ payment_id: string; status: string }>(
        "/store/billing/verify",
        { method: "POST", body },
      ),

    bulkImportCategories: (csv_text: string) =>
      client.request<BulkSetupJob>("/store/categories/bulk", {
        method: "POST",
        body: { csv_text },
      }),
    bulkImportVendors: (csv_text: string) =>
      client.request<BulkSetupJob>("/store/vendors/bulk", {
        method: "POST",
        body: { csv_text },
      }),
    bulkImportItems: (csv_text: string) =>
      client.request<BulkSetupJob>("/store/items/bulk", {
        method: "POST",
        body: { csv_text },
      }),
    bulkImportStock: (csv_text: string) =>
      client.request<BulkSetupJob>("/store/stock/bulk", {
        method: "POST",
        body: { csv_text },
      }),
    bulkImportLocations: (csv_text: string) =>
      client.request<BulkSetupJob>("/store/locations/bulk", {
        method: "POST",
        body: { csv_text },
      }),
    bulkImportEmployees: (csv_text: string) =>
      client.request<BulkSetupJob>("/store/users/bulk", {
        method: "POST",
        body: { csv_text },
      }),
    getBulkSetupJob: (jobId: string) =>
      client.request<BulkSetupJob>(`/store/bulk-setup/${jobId}`),
    listBulkSetupJobs: () =>
      client.request<BulkSetupJob[]>("/store/bulk-setup"),
    // BOM, ATP Calculator, Holds & Line Production Runs
    listBOMs: (product_item_id?: string, locationOverride?: string | number) =>
      client.request<BOMHeader[]>("/store/bom", {
        query: { product_item_id },
        locationOverride,
      }),
    createBOM: (
      body: {
        product_item_id: string;
        name: string;
        output_qty: number;
        is_default?: boolean;
        notes?: string;
        inputs: Array<{ item_id: string; quantity: number }>;
        co_outputs?: Array<{ item_id: string; quantity: number }>;
      },
      locationOverride?: string | number,
    ) =>
      client.request<BOMHeader>("/store/bom", {
        method: "POST",
        body,
        locationOverride,
      }),
      updateBOM: (
        id: string,
        body: {
          product_item_id?: string;
          name?: string;
          output_qty?: number;
          is_default?: boolean;
          is_active?: boolean;
          notes?: string;
          inputs?: Array<{ item_id: string; quantity: number; sort_order?: number }>;
          co_outputs?: Array<{ item_id: string; quantity: number }>;
        },
        locationOverride?: string | number,
      ) =>
        client.request<BOMHeader>(`/store/bom/${id}`, {
          method: "PATCH",
          body,
          locationOverride,
        }),
    deleteBOM: (id: string, locationOverride?: string | number) =>
      client.request<{ deleted: boolean }>(`/store/bom/${id}`, {
        method: "DELETE",
        locationOverride,
      }),
    calculateATP: (
      body: { product_item_id: string; bom_id?: string; target_qty?: number },
      locationOverride?: string | number,
    ) =>
      client.request<ATPResult>("/store/bom/calculate", {
        method: "POST",
        body,
        locationOverride,
      }),
    listStockAvailability: (
      query?: { q?: string; item_type?: string },
      locationOverride?: string | number,
    ) =>
      client.request<GodownStockAvailability[]>("/store/bom/stock-availability", {
        query,
        locationOverride,
      }),
    listHolds: (
      status: "active" | "released" | "consumed" | "all" = "active",
      locationOverride?: string | number,
    ) =>
      client.request<ProductionHold[]>("/store/production/holds", {
        query: { status },
        locationOverride,
      }),
    createHold: (
      body: {
        product_item_id: string;
        bom_id?: string;
        hold_qty: number;
        reference_no?: string;
        notes?: string;
      },
      locationOverride?: string | number,
    ) =>
      client.request<ProductionHold>("/store/production/holds", {
        method: "POST",
        body,
        locationOverride,
      }),
    releaseHold: (id: string, locationOverride?: string | number) =>
      client.request<ProductionHold>(`/store/production/holds/${id}/release`, {
        method: "POST",
        locationOverride,
      }),
    listRuns: (
      query?: { yield_status?: string; run_date?: string },
      locationOverride?: string | number,
    ) =>
      client.request<ProductionRun[]>("/store/production/runs", {
        query,
        locationOverride,
      }),
    startRun: (
      body: {
        line_id: string;
        product_item_id: string;
        bom_id?: string;
        hold_id?: string;
        run_date?: string;
        shift?: string;
        batch_no?: string;
        target_output?: number;
        expected_output?: number;
        materials?: Array<{ item_id: string; quantity: number }>;
        notes?: string;
      },
      locationOverride?: string | number,
    ) =>
      client.request<ProductionRun>("/store/production/runs", {
        method: "POST",
        body,
        locationOverride,
      }),
    addRunMaterial: (
      runId: string,
      body: {
        item_id: string;
        quantity: number;
        add_expected_output?: number;
        notes?: string;
      },
      locationOverride?: string | number,
    ) =>
      client.request<ProductionRun>(`/store/production/runs/${runId}/materials`, {
        method: "POST",
        body,
        locationOverride,
      }),
    recordRunOutput: (
      runId: string,
      body: {
        good_qty: number;
        wastage_qty: number;
        wastage_reason?: string;
        co_outputs?: Array<{ item_id: string; quantity: number }>;
        notes?: string;
      },
      locationOverride?: string | number,
    ) =>
      client.request<ProductionRun>(`/store/production/runs/${runId}/output`, {
        method: "POST",
        body,
        locationOverride,
      }),
    resolveRun: (
      runId: string,
      body: {
        action: "accept_wastage" | "reject_wastage" | "accept_excess";
        approved_wastage_qty?: number;
        notes?: string;
      },
      locationOverride?: string | number,
    ) =>
      client.request<ProductionRun>(`/store/production/runs/${runId}/resolve`, {
        method: "POST",
        body,
        locationOverride,
      }),
    // Notifications
    listNotifications: (query?: { unread_only?: boolean; limit?: number; offset?: number }) =>
      client.request<NotificationListResponse>("/store/notifications", { query }),
    unreadCount: () => client.request<{ unread_count: number }>("/store/notifications/unread-count"),
    markNotificationRead: (id: string) =>
      client.request<StoreNotification>(`/store/notifications/${id}/read`, { method: "POST" }),
    markAllNotificationsRead: () =>
      client.request<{ marked_read: number }>("/store/notifications/read-all", { method: "POST" }),
    registerPushToken: (push_token: string) =>
      client.request<{ registered: boolean }>("/store/notifications/push-token", {
        method: "PUT",
        body: { push_token },
      }),

    // Approvals
    listApprovals: (query?: { status?: string; request_type?: string; limit?: number; offset?: number }) =>
      client.request<PaginatedResponse<ApprovalRequest>>("/store/approvals", { query }),
    approveRequest: (id: string, notes?: string) =>
      client.request<ApprovalRequest>(`/store/approvals/${id}/approve`, { method: "POST", body: { notes } }),
    rejectRequest: (id: string, rejection_reason: string, notes?: string) =>
      client.request<ApprovalRequest>(`/store/approvals/${id}/reject`, {
        method: "POST",
        body: { rejection_reason, notes },
      }),

    // Stock Takes
    listStockTakes: (query?: { status?: string; limit?: number; offset?: number }, locationOverride?: string | number) =>
      client.request<PaginatedResponse<StockTakeSession>>("/store/stock-takes", { query, locationOverride }),
    startStockTake: (body: { uuid?: string; notes?: string; preload_items?: boolean }, locationOverride?: string | number) =>
      client.request<StockTakeSession>("/store/stock-takes", { method: "POST", body, locationOverride }),
    getStockTake: (id: string, locationOverride?: string | number) =>
      client.request<StockTakeSession>(`/store/stock-takes/${id}`, { locationOverride }),
    upsertStockTakeLines: (id: string, lines: Array<Record<string, unknown>>, locationOverride?: string | number) =>
      client.request<StockTakeSession>(`/store/stock-takes/${id}/lines`, {
        method: "PUT",
        body: { lines },
        locationOverride,
      }),
    submitStockTake: (id: string, notes?: string, locationOverride?: string | number) =>
      client.request<StockTakeSession>(`/store/stock-takes/${id}/submit`, {
        method: "POST",
        body: { notes },
        locationOverride,
      }),
    approveStockTake: (id: string, locationOverride?: string | number) =>
      client.request<StockTakeSession>(`/store/stock-takes/${id}/approve`, { method: "POST", locationOverride }),
    rejectStockTake: (id: string, rejection_reason: string, locationOverride?: string | number) =>
      client.request<StockTakeSession>(`/store/stock-takes/${id}/reject`, {
        method: "POST",
        body: { rejection_reason },
        locationOverride,
      }),
      downloadBalancesPDF: (
        query?: { q?: string; low_only?: boolean },
        locationOverride?: string | number,
      ) =>
        client.requestBlob("/store/stock/balance/pdf", {
          query,
          locationOverride,
          timeoutMs: 30000,
        }),  
    // Production Output
    listBatches: (q?: string) =>
      client.request<BatchChoice[]>("/store/production/batches", { query: { q } }),
    updateOutputEntry: (
      id: string,
      body: { quantity_produced?: number; quantity_rejected?: number; notes?: string },
    ) =>
      client.request<OutputEntry>(`/store/production/output/${id}`, {
        method: "PATCH",
        body,
      }),
    listOutputEntries: (query?: Record<string, string | number | undefined>) =>
      client.request<OutputListResponse>("/store/production/output", { query }),
    createOutputEntry: (body: Record<string, unknown>) =>
      client.request<OutputEntry>("/store/production/output", { method: "POST", body }),

    // MIS Reports & CSV Export
    getReport: <T = Record<string, unknown>>(
      reportKey: string,
      query?: Record<string, string | number | boolean | undefined>,
      locationOverride?: string | number,
    ) => client.request<T>(`/store/reports/${reportKey}`, { query, locationOverride }),
    exportReportCSV: (
      reportKey: string,
      query?: Record<string, string | number | boolean | undefined>,
      locationOverride?: string | number,
    ) =>
      client.requestRawText(`/store/reports/${reportKey}`, {
        query: { ...query, format: "csv" },
        locationOverride,
      }),

    // Offline Sync API
    getSyncSnapshot: (updated_after?: string) =>
      client.request<SnapshotResponse>("/store/sync/snapshot", {
        query: { updated_after },
        timeoutMs: 30000,
      }),
    enqueueSyncBatch: (
      body: {
        client_batch_id: string;
        operations: Array<{
          seq: number;
          op_type: SyncOpType;
          client_txn_id: string;
          device_timestamp: string;
          payload: Record<string, unknown>;
        }>;
      },
      locationId: number,
    ) =>
      client.request<{ batch: SyncBatch; poll_after_ms: number }>("/store/sync/batch", {
        method: "POST",
        body,
        locationOverride: locationId,
      }),
    getSyncBatch: (batchId: string) => client.request<SyncBatch>(`/store/sync/batch/${batchId}`),
    listSyncBatches: (query?: { status?: string; limit?: number; offset?: number }) =>
      client.request<PaginatedResponse<SyncBatch>>("/store/sync/batches", { query }),
  };
}

export type StoreApi = ReturnType<typeof createStoreApi>;