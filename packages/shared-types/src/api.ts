export interface ApiSuccessEnvelope<T> {
    success: true;
    data: T;
  }
  
  export interface ApiErrorEnvelope {
    success: false;
    error: {
      code: string;
      message: string;
    };
  }
  
  export interface PaginatedResponse<T> {
    items: T[];
    total: number;
    limit: number;
    offset: number;
    has_next: boolean;
    has_previous: boolean;
  }
  
  // ── Auth ─────────────────────────────────────────────────────────────────────
  
  export interface DevicePayload {
    device_id: string;
    platform: "android" | "ios" | "web";
    device_name?: string;
    app_version?: string;
    os_version?: string;
  }
  
  export interface LoginRequest {
    identifier: string;
    password: string;
    actor_type?: "company_user" | "platform_admin";
    company_uuid?: string;
    device?: DevicePayload;
  }
  
  export interface ActorSummary {
    actor_type: string;
    id: string;
    username: string;
    role_name: string;
    company_uuid?: string;
    primary_location_id: number;
    location_scope: "all" | "primary" | "selected";
    permissions: string[];
  }
  
  export interface CompanyChoice {
    company_uuid: string;
    company_name: string;
    company_slug: string;
    role_name: string;
  }
  
  export interface LoginResponse {
    requires_company_selection?: boolean;
    selection_token?: string;
    companies?: CompanyChoice[];
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    must_change_password?: boolean;
    actor?: ActorSummary;
  }
  
  // ── Store Locations, Roles, Employees ────────────────────────────────────────
  
  export interface StoreLocation {
    id: number;
    company_id: number;
    name: string;
    branch_code?: string;
    code?: string;
    type: "godown" | "factory" | "office" | "warehouse";
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    is_default: boolean;
    active: boolean;
    access_level?: "view" | "manage";
  }
  
  export interface CompanyRole {
    role_id: string;
    company_id: number;
    role_name: string;
    role_level: number;
    is_system_role: boolean;
    description?: string;
    permissions: string[];
  }
  
  export interface LocationGrant {
    location_id: number;
    access_level: "view" | "manage";
  }
  
  export interface Employee {
    user_id: string;
    company_id: number;
    username: string;
    full_name: string;
    phone: string;
    role_id: string;
    role_name: string;
    role_level: number;
    employee_code?: string;
    primary_location_id?: number;
    location_access_scope: "all" | "primary" | "selected";
    location_grants?: LocationGrant[];
    is_active: boolean;
    joined_at: string;
    last_login?: string;
  }
  
  // ── Catalog ──────────────────────────────────────────────────────────────────
  
  export interface Category {
    id: string;
    company_id: number;
    name: string;
    parent_id?: string;
    default_item_class?: string;
    default_issue_mode?: string;
    display_order: number;
    is_active: boolean;
  }
  
  export interface Vendor {
    id: string;
    company_id: number;
    name: string;
    phone?: string;
    gstin?: string;
    address?: string;
    is_active: boolean;
  }
  
  export interface CostCenter {
    id: string;
    company_id: number;
    name: string;
    code?: string;
    type: "department" | "line" | "machine" | "shift" | "office" | "maintenance";
    parent_id?: string;
    display_order: number;
    is_active: boolean;
  }
  
  export interface Person {
    id: string;
    company_id: number;
    name: string;
    employee_code?: string;
    cost_center_id?: string;
    cost_center_name?: string;
    user_id?: string;
    username?: string;
    is_active: boolean;
  }
  
  export interface Item {
    id: string;
    company_id: number;
    qr_token: string;
    sku?: string;
    name: string;
    short_name?: string;
    category_id?: string;
    category_name?: string;
    item_class: "intensity" | "cadence" | "continuous" | "batch" | "overhead";
    default_issue_mode: "person" | "line" | "machine" | "department";
    item_type: "consumable" | "raw_material" | "semi_finished" | "finished_good" | "spare_part";
    base_uom: string;
    issue_uom: string;
    conversion_factor: number;
    reorder_point: number;
    approval_threshold_qty?: number;
    min_level?: number;
    max_level?: number;
    safety_stock?: number;
    lead_time_days?: number;
    preferred_vendor_id?: string;
    preferred_vendor_name?: string;
    last_purchase_rate?: number;
    moving_avg_rate?: number;
    default_qty?: number;
    photo_url?: string;
    notes?: string;
    is_active: boolean;
  }  
  // ── Ledger & Reorder Rules ───────────────────────────────────────────────────
  
  export type IssuedToType =
    | "person"
    | "line"
    | "machine"
    | "department"
    | "shift"
    | "supervisor"
    | "sample_room"
    | "maintenance"
    | "office"
    | "project"
    | "vendor"
    | "scrap";
  
  export type ReasonCode =
    | "damaged"
    | "expired"
    | "over_issue"
    | "unknown"
    | "scrap"
    | "correction"
    | "return_to_vendor"
    | "wrong_item"
    | "unrecorded_issue"
    | "unrecorded_receipt"
    | "sample_use";
  

    export interface StockTransaction {
      id: string;
      company_id: number;
      godown_id: number;
      godown_name?: string;
      item_id: string;
      item_name?: string;
      item_qr_token?: string;
      item_sku?: string;
      txn_type: "opening" | "receipt" | "issue" | "return" | "adjustment" | "transfer_out" | "transfer_in" | "production_in";
      direction: "in" | "out";
      quantity: number;
      uom: string;
      rate?: number;
      value?: number;
      issued_to_type?: IssuedToType;
      issued_to_id?: string;
      issued_to_name?: string;
      cost_center_id?: string;
      cost_center_name?: string;
      reason_code?: ReasonCode;
      batch_no?: string;
      reference_no?: string;
      invoice_no?: string;
      photo_url?: string;
      notes?: string;
      device_timestamp: string;
      server_timestamp: string;
      user_id: string;
      user_name?: string;
      user_username?: string;
      device_id?: string;
      reversal_of?: string;
      sync_status?: string;
      created_at?: string;
    }


    export interface StockBalance {
    company_id: number;
    godown_id: number;
    godown_name: string;
    branch_code?: string;
    godown_code?: string;
    item_id: string;
    item_name: string;
    base_uom: string;
    qr_token: string;
    qty_on_hand: number;
    value_on_hand: number;
    reorder_point: number;
    moving_avg_rate?: number;
    is_low_stock: boolean;
    updated_at: string;
  }
  
  export interface LowStockItem {
    godown_id: number;
    godown_name: string;
    item_id: string;
    item_name: string;
    base_uom: string;
    qty_on_hand: number;
    reorder_point: number;
    deficit: number;
    preferred_vendor_name?: string;
    last_purchase_rate?: number;
  }
  
  export interface ReorderRule {
    id: string;
    company_id: number;
    item_id: string;
    item_name?: string;
    godown_id: number;
    godown_name?: string;
    reorder_point: number;
    max_level?: number;
    safety_stock?: number;
    lead_time_days?: number;
    alert_enabled: boolean;
    last_alerted_at?: string;
  }
  
  // ── Notifications, Approvals, Stock Take, Production ─────────────────────────
  
  export interface StoreNotification {
    id: string;
    company_id: number;
    recipient_user_id?: string;
    type:
      | "reorder"
      | "stock_out_risk"
      | "approval_request"
      | "approval_result"
      | "weekly_summary"
      | "variance_alert"
      | "expiry_alert"
      | "sync_failure"
      |"production_alert"
      | "item_issued";
    title: string;
    body: string;
    payload: Record<string, unknown>;
    is_read: boolean;
    read_at?: string;
    created_at: string;
  }
  
  export interface NotificationListResponse extends PaginatedResponse<StoreNotification> {
    unread_count: number;
  }
  
  export interface ApprovalRequest {
    id: string;
    company_id: number;
    request_type: "large_issue" | "adjustment" | "stock_take";
    reference_type: "stock_transaction" | "stock_take_session";
    reference_id: string;
    requested_by: string;
    requested_by_name?: string;
    requested_at: string;
    status: "pending" | "approved" | "rejected" | "cancelled";
    reviewed_by?: string;
    reviewed_by_name?: string;
    reviewed_at?: string;
    rejection_reason?: string;
    notes?: string;
    godown_id?: number;
    godown_name?: string;
    item_name?: string;
    quantity?: number;
    value?: number;
  }
  
  export interface CompanySettings {
    company_id: number;
    timezone: string;
    currency: string;
    locale: string;
    fy_start_month: number;
    approval_threshold_amount?: number;
    approval_threshold_qty?: number;
  }
  
  export interface StockTakeLine {
    id: string;
    session_id: string;
    item_id: string;
    item_name?: string;
    base_uom?: string;
    expected_qty: number;
    counted_qty: number;
    variance_qty: number;
    reason_code?: ReasonCode;
    photo_url?: string;
    notes?: string;
    adjustment_txn_id?: string;
  }
  
  export interface StockTakeSession {
    id: string;
    company_id: number;
    godown_id: number;
    godown_name?: string;
    started_by: string;
    started_by_name?: string;
    started_at: string;
    submitted_at?: string;
    status: "open" | "submitted" | "approved" | "rejected";
    rejection_reason?: string;
    notes?: string;
    total_items: number;
    variance_items: number;
    lines?: StockTakeLine[];
  }
  
  export interface OutputEntry {
    id: string;
    company_id: number;
    line_id: string;
    line_name?: string;
    entry_date: string;
    shift?: string;
    style_code?: string;
    batch_no?: string;
    quantity_produced: number;
    quantity_rejected: number;
    notes?: string;
    entered_by: string;
    entered_by_name?: string;
  }  
  export interface OutputListResponse extends PaginatedResponse<OutputEntry> {
    total_produced: number;
    total_rejected: number;
  }
  
  // ── Reports & Pricing Honesty ────────────────────────────────────────────────
  
  export interface PricingHonesty {
    priced_qty: number;
    unpriced_qty: number;
    unpriced_pct: number;
    unpriced_item_count: number;
    has_unpriced_data: boolean;
    warning?: string;
  }
  
  export interface DateRange {
    from: string;
    to: string;
    timezone: string;
  }
  
  // ── Sync API ─────────────────────────────────────────────────────────────────
  
  export type SyncOpType =
    | "stock.opening"
    | "stock.receive"
    | "stock.issue"
    | "stock.return"
    | "stock.adjust"
    | "stock.transfer"
    | "production.output"
    | "stock_take.sync";
  
  export interface SyncBatchItem {
    id: string;
    batch_id: string;
    seq: number;
    op_type: SyncOpType;
    client_txn_id: string;
    device_timestamp: string;
    status: "pending" | "synced" | "duplicate" | "rejected";
    result_id?: string;
    error_code?: string;
    error_message?: string;
  }
  
  export interface SyncBatch {
    id: string;
    company_id: number;
    godown_id: number;
    user_id: string;
    client_batch_id: string;
    status: "queued" | "processing" | "completed" | "partial" | "failed";
    total_items: number;
    synced_count: number;
    duplicate_count: number;
    rejected_count: number;
    completed_at?: string;
    created_at: string;
    items?: SyncBatchItem[];
  }
  
  export interface SnapshotResponse {
    server_time: string;
    is_delta: boolean;
    actor: {
      user_id: string;
      username: string;
      role_name: string;
      company_uuid: string;
      primary_location_id: number;
      location_scope: "all" | "primary" | "selected";
      permissions: string[];
    };
    settings: CompanySettings;
    locations: StoreLocation[];
    categories: Category[];
    vendors: Vendor[];
    cost_centers: CostCenter[];
    persons: Person[];
    items: Item[];
    reorder_rules: ReorderRule[];
    balances: Array<{
      godown_id: number;
      item_id: string;
      qty_on_hand: number;
      value_on_hand: number;
      reorder_point: number;
      updated_at: string;
    }>;
  }

  export interface ItemVendor {
    item_id: string;
    item_name?: string;
    base_uom?: string;
    vendor_id: string;
    vendor_name?: string;
    last_rate?: number;
    last_purchase_at?: string;
    lead_time_days?: number;
    is_preferred: boolean;
  }


  export interface BatchChoice {
    batch_no: string;
    last_activity_at: string;
    items_count: number;
    total_issued_value: number;
    total_produced: number;
  }

  export interface BulkSetupRowError {
    row: number;
    code: string;
    message: string;
  }
  
  export interface BulkSetupJob {
    id: string;
    company_id: number;
    created_by: string;
    kind: "locations" | "employees" | "categories" | "vendors" | "items" | "stock";
    status: "queued" | "processing" | "completed" | "failed";
    total_rows: number;
    inserted_count: number;
    skipped_count: number;
    failed_count: number;
    errors: BulkSetupRowError[];
    summary_message: string;
    started_at?: string;
    completed_at?: string;
    created_at: string;
  }

  export interface TransactionApprovalInfo {
    id: string;
    request_type: string;
    status: "pending" | "approved" | "rejected" | "cancelled";
    requested_by: string;
    requested_by_name?: string;
    requested_at: string;
    reviewed_by?: string;
    reviewed_by_name?: string;
    reviewed_at?: string;
    rejection_reason?: string;
    notes?: string;
  }

  export interface TransactionAuditEntry {
    id: number;
    action: string;
    actor_name?: string;
    actor_username?: string;
    before_json?: unknown;
    after_json?: unknown;
    ip_address?: string;
    created_at: string;
  }

  export interface TransactionDetail {
    transaction: StockTransaction;
    actor_role?: string;
    reversed_by_id?: string;
    approval?: TransactionApprovalInfo;
    audit_trail: TransactionAuditEntry[];
  }

  export interface StockItemSearchResult {
    id: string;
    name: string;
    short_name?: string;
    sku?: string;
    qr_token: string;
    category_id?: string;
    category_name?: string;
    base_uom: string;
    issue_uom: string;
    conversion_factor: number;
    approval_threshold_qty?: number;
    qty_on_hand: number;
  }

  export interface CreateLedgerExportRequest {
    month?: string;
    from?: string;
    to?: string;
    item_id?: string;
    issued_to_id?: string;
    actor_user_id?: string;
    txn_type?: string;
    batch_no?: string;
    q?: string;
  }

  export interface LedgerExportJob {
    id: string;
    company_id: number;
    created_by: string;
    godown_id?: number;
    status: "queued" | "processing" | "ready" | "downloaded" | "expired" | "failed";
    filters: {
      month?: string;
      from: string;
      to: string;
      item_id?: string;
      issued_to_id?: string;
      actor_user_id?: string;
      txn_type?: string;
      batch_no?: string;
      q?: string;
    };
    include_prices: boolean;
    file_name?: string;
    file_size: number;
    row_count: number;
    error_message?: string;
    started_at?: string;
    completed_at?: string;
    downloaded_at?: string;
    expires_at?: string;
    created_at: string;
  }

  // ── BOM, ATP, Holds & Line Production Runs ─────────────────────────────────

  export interface BOMInput {
    id: string;
    bom_id: string;
    item_id: string;
    item_name?: string;
    item_uom?: string;
    item_type?: string;
    quantity: number;
    sort_order: number;
  }

  export interface BOMCoOutput {
    id: string;
    bom_id: string;
    item_id: string;
    item_name?: string;
    item_uom?: string;
    quantity: number;
  }

  export interface BOMHeader {
    id: string;
    company_id: number;
    product_item_id: string;
    product_name?: string;
    product_uom?: string;
    product_type?: string;
    name: string;
    output_qty: number;
    is_default: boolean;
    is_active: boolean;
    notes?: string;
    inputs: BOMInput[];
    co_outputs: BOMCoOutput[];
    created_at: string;
    updated_at: string;
  }
// packages/shared-types/src/index.ts
export interface UpdateBOMRequest {
  product_item_id?: string;
  name?: string;
  output_qty?: number;
  is_default?: boolean;
  is_active?: boolean;
  notes?: string;
  inputs?: Array<{ item_id: string; quantity: number; sort_order?: number }>;
  co_outputs?: Array<{ item_id: string; quantity: number }>;
}
  export interface ATPItemBreakdown {
    item_id: string;
    item_name: string;
    item_type: string;
    uom: string;
    level: number;
    has_child_bom: boolean;
    qty_on_hand: number;
    qty_on_hold: number;
    qty_available: number;
    needed_for_target: number;
    shortage_for_target: number;
  }

  export interface ATPResult {
    godown_id: number;
    godown_name: string;
    product_item_id: string;
    product_name: string;
    product_uom: string;
    bom_id: string;
    bom_name: string;
    bom_output_qty: number;
    max_from_ready_semi_finished: number;
    max_total_producible: number;
    bottleneck_item_id?: string;
    bottleneck_item_name?: string;
    target_qty?: number;
    can_produce_target?: boolean;
    breakdown: ATPItemBreakdown[];
  }

  export interface GodownStockAvailability {
    godown_id: number;
    godown_name: string;
    item_id: string;
    item_name: string;
    item_type: string;
    base_uom: string;
    qr_token: string;
    qty_on_hand: number;
    qty_on_hold: number;
    qty_available: number;
  }

  export interface HoldAllocation {
    item_id: string;
    item_name?: string;
    item_uom?: string;
    reserved_qty: number;
    status: string;
  }

  export interface ProductionHold {
    id: string;
    company_id: number;
    godown_id: number;
    godown_name?: string;
    product_item_id: string;
    product_name?: string;
    product_uom?: string;
    bom_id: string;
    bom_name?: string;
    hold_qty: number;
    status: "active" | "released" | "consumed";
    reference_no?: string;
    notes?: string;
    created_by: string;
    created_by_name?: string;
    released_by?: string;
    released_by_name?: string;
    released_at?: string;
    consumed_run_id?: string;
    allocations: HoldAllocation[];
    created_at: string;
  }

  export interface RunMaterial {
    item_id: string;
    item_name?: string;
    item_uom?: string;
    issued_qty: number;
    returned_qty: number;
  }

  export interface RunOutputLog {
    id: string;
    run_id: string;
    item_id: string;
    item_name?: string;
    item_uom?: string;
    good_qty: number;
    wastage_qty: number;
    wastage_reason?: string;
    notes?: string;
    entered_by: string;
    entered_by_name?: string;
    created_at: string;
  }

  export interface ProductionRun {
    id: string;
    company_id: number;
    godown_id: number;
    godown_name?: string;
    line_id: string;
    line_name?: string;
    product_item_id: string;
    product_name?: string;
    product_uom?: string;
    product_type?: string;
    bom_id: string;
    bom_name?: string;
    hold_id?: string;
    run_date: string;
    shift?: string;
    batch_no: string;
    expected_output: number;
    actual_good_qty: number;
    reported_wastage_qty: number;
    approved_wastage_qty: number;
    wastage_reason?: string;
    yield_status: "in_progress" | "red_shortage" | "green_ok" | "yellow_excess";
    owner_resolved: boolean;
    resolved_by?: string;
    resolved_by_name?: string;
    resolved_at?: string;
    resolution_notes?: string;
    notes?: string;
    started_by: string;
    started_by_name?: string;
    materials: RunMaterial[];
    output_logs: RunOutputLog[];
    created_at: string;
    updated_at: string;
  }