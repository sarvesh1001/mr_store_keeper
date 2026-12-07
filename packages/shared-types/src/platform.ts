import type { PaginatedResponse } from "./api";

export const PLATFORM_PERMS = {
  COMPANY_VIEW: "platform.company.view",
  COMPANY_CREATE: "platform.company.create",
  COMPANY_UPDATE: "platform.company.update",
  COMPANY_SUSPEND: "platform.company.suspend",
  COMPANY_ACTIVATE: "platform.company.activate",
  COMPANY_CLOSE: "platform.company.close",
  SUBSCRIPTION_VIEW: "platform.subscription.view",
  SUBSCRIPTION_MANAGE: "platform.subscription.manage",
  BILLING_VIEW: "platform.billing.view",
  BILLING_MANAGE: "platform.billing.manage",
  ADMIN_USER_VIEW: "platform.admin_user.view",
  ADMIN_USER_MANAGE: "platform.admin_user.manage",
  DEVICE_REVOKE: "platform.device.revoke",
  AUDIT_VIEW: "platform.audit.view",
} as const;

export interface PlatformCompany {
  id: number;
  company_uuid: string;
  name: string;
  slug: string;
  gstin?: string;
  status: "trial" | "active" | "past_due" | "suspended" | "expired" | "closed";
  plan: "store";
  purchased_locations?: number;
  trial_ends_at?: string;
  contact_name?: string;
  contact_phone?: string;
  contact_email?: string;
  location_count: number;
  role_count: number;
  user_count: number;
  subscription_status?: string;
  current_period_end?: string;
  owner_user_reused?: boolean;
  created_at: string;
  updated_at: string;
}

export type PlatformCompanyListResponse = PaginatedResponse<PlatformCompany>;

export interface PlanFeatures {
  qr_scan: boolean;
  leak_report: boolean;
  reorder_alerts: boolean;
  whatsapp_share: boolean;
  multi_godown: boolean;
  vendor_comparison: boolean;
  stock_take: boolean;
}

export interface PlatformCompanyLimits {
  plan: string;
  plan_name: string;
  max_users: number;
  max_locations: number;
  max_items: number;
  usage: {
    users: number;
    locations: number;
    items: number;
  };
  features: PlanFeatures;
  is_users_override: boolean;
  is_locations_override: boolean;
  is_items_override: boolean;
}

export interface PlatformCompanyLocation {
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
  created_at: string;
}

export interface PlatformDevice {
  id: string;
  company_id: number;
  user_id?: string;
  platform: "android" | "ios" | "web";
  device_name?: string;
  app_version?: string;
  os_version?: string;
  bound_at: string;
  last_seen_at: string;
  revoked_at?: string;
  revoke_reason?: string;
}

export interface PlatformPlan {
  code: "store";
  name: string;
  description?: string;
  pricing_model?: "flat" | "per_location";
  price_monthly_inr: number;
  price_yearly_inr: number;
  max_users: number;
  max_locations: number;
  max_items: number;
  trial_days: number;
  features: PlanFeatures;
  is_active: boolean;
}

export interface PlatformSubscription {
  subscription_id: string;
  plan_code: "store";
  status: "trialing" | "active" | "past_due" | "canceled" | "expired";
  billing_cycle: "monthly" | "yearly";
  duration_days: number;
  period_start: string;
  period_end: string;
  trial_end?: string;
  location_quantity?: number;
  unit_price_locked_in?: number;
  price_locked_in: number;
  currency: string;
  auto_renew: boolean;
  cancel_at_period_end: boolean;
}

export interface PlatformInvoice {
  invoice_id: string;
  invoice_number: string;
  invoice_date: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total: number;
  status: "draft" | "open" | "paid" | "void" | "uncollectible";
  due_at?: string;
  paid_at?: string;
}

export interface PlatformPayment {
  payment_id: string;
  invoice_id?: string;
  amount: number;
  currency: string;
  status: string;
  method?: string;
  reference_number?: string;
  notes?: string;
  paid_at?: string;
  created_at: string;
}

export interface PlatformCoupon {
  coupon_id: string;
  code: string;
  description?: string;
  discount_type: "percent" | "fixed_amount";
  discount_value: number;
  max_redemptions?: number;
  current_redemptions: number;
  applicable_plan_codes?: string[];
  min_billing_cycle?: "monthly" | "yearly";
  is_active: boolean;
}

export interface PlatformAdminRole {
  id: string;
  name: string;
  level: number;
  type: number;
  is_system_role: boolean;
  description?: string;
  permission_count: number;
}

export interface PlatformAdmin {
  id: string;
  username: string;
  full_name: string;
  phone?: string;
  role: {
    id: string;
    name: string;
    type: number;
  };
  is_active: boolean;
  last_login?: string;
  created_at: string;
}

export interface AuditLogRow {
  id: number;
  company_id?: number;
  platform_admin_id?: string;
  company_user_id?: string;
  device_id?: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  before_json?: Record<string, unknown> | null;
  after_json?: Record<string, unknown> | null;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

export interface AuditLogQuery {
  search?: string;
  action?: string;
  entity_type?: string;
  entity_id?: string;
  company_id?: number;
  admin_id?: string;
  user_id?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export interface PlatformCompanyUser {
  user_id: string;
  username: string;
  full_name: string;
  phone: string;
  role_name: string;
  is_active: boolean;
  last_login?: string;
  joined_at: string;
}

export interface UpdatePlatformCompanyUserRequest {
  username?: string;
  full_name?: string;
  phone?: string;
}