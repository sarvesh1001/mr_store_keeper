import type {
    ActorSummary,
    AuditLogRow,
    AuditLogQuery,
    PlatformCompanyUser,
    UpdatePlatformCompanyUserRequest,
    LoginRequest,
    PaginatedResponse,
    PlatformAdmin,
    PlatformAdminRole,
    PlatformCompany,
    PlatformCompanyLimits,
    PlatformCompanyListResponse,
    PlatformCompanyLocation,
    PlatformCoupon,
    PlatformDevice,
    PlatformInvoice,
    PlatformPayment,
    PlatformPlan,
    PlatformSubscription,
  } from "@mr-store/shared-types";
  import type { MrStoreApiClient } from "./client";
  import { generateUUID } from "./utils/uuid";
  function unwrapItems<T>(res: T[] | { items: T[] } | null | undefined): T[] {
    if (!res) return [];
    if (Array.isArray(res)) return res;
    if ("items" in res && Array.isArray(res.items)) return res.items;
    return [];
  }
  
  export function createPlatformApi(client: MrStoreApiClient) {
    return {
      // Auth
      login: async (body: LoginRequest) => {
        const response = await client.request<{
          tokens: {
            access_token: string;
            refresh_token: string;
            token_type: string;
            expires_in: number;
          };
          actor: ActorSummary;
        }>("/auth/login", {
          method: "POST",
          body,
          skipAuth: true,
        });
      
        if (
          !response.tokens?.access_token ||
          !response.tokens?.refresh_token ||
          !response.actor
        ) {
          throw new Error("Invalid platform login response");
        }
      
        return {
          access_token: response.tokens.access_token,
          refresh_token: response.tokens.refresh_token,
          actor: response.actor,
        };
      },
    me: () => client.request<ActorSummary>("/auth/me"),
      logout: () => client.request<{ logged_out: boolean }>("/auth/logout", { method: "POST" }),
  
      // Companies
      listCompanies: (query?: { status?: string; plan?: string; search?: string; limit?: number; offset?: number }) =>
        client.request<PlatformCompanyListResponse>("/platform/companies", { query }),
      createCompany: (body: Record<string, unknown>) =>
        client.request<PlatformCompany>("/platform/companies", {
          method: "POST",
          body,
          idempotencyKey: generateUUID(),        }),
      getCompany: (companyUuid: string) =>
        client.request<PlatformCompany>(`/platform/companies/${companyUuid}`),
      updateCompany: (companyUuid: string, body: Record<string, unknown>) =>
        client.request<PlatformCompany>(`/platform/companies/${companyUuid}`, { method: "PATCH", body }),
      transitionCompanyStatus: (companyUuid: string, to: string, reason?: string) =>
        client.request<PlatformCompany>(`/platform/companies/${companyUuid}/status`, {
          method: "PATCH",
          body: { to, reason },
        }),
      getCompanyLimits: (companyUuid: string) =>
        client.request<PlatformCompanyLimits>(`/platform/companies/${companyUuid}/limits`),
      updateCompanyLimits: (companyUuid: string, body: Record<string, unknown>) =>
        client.request<PlatformCompanyLimits>(`/platform/companies/${companyUuid}/limits`, {
          method: "PATCH",
          body,
        }),
      resetOwnerPassword: (companyUuid: string, new_password: string, must_change_password = true) =>
        client.request<{ password_reset: boolean }>(`/platform/companies/${companyUuid}/owner/reset-password`, {
          method: "POST",
          body: { new_password, must_change_password },
        }),
        listCompanyUsers: async (companyUuid: string) =>
          unwrapItems(
            await client.request<PlatformCompanyUser[] | { items: PlatformCompanyUser[] }>(
              `/platform/companies/${companyUuid}/users`,
            ),
          ),
        
        updateCompanyUser: (
          companyUuid: string,
          userId: string,
          body: UpdatePlatformCompanyUserRequest,
        ) =>
          client.request<PlatformCompanyUser>(
            `/platform/companies/${companyUuid}/users/${userId}`,
            { method: "PATCH", body },
          ),  
      listCompanyLocations: async (companyUuid: string) =>
        unwrapItems(
          await client.request<PlatformCompanyLocation[] | { items: PlatformCompanyLocation[] }>(
            `/platform/companies/${companyUuid}/locations`,
          ),
        ),
      createCompanyLocation: (companyUuid: string, body: Record<string, unknown>) =>
        client.request<PlatformCompanyLocation>(`/platform/companies/${companyUuid}/locations`, {
          method: "POST",
          body,
        }),
      listCompanyDevices: async (companyUuid: string) =>
        unwrapItems(
          await client.request<PlatformDevice[] | { items: PlatformDevice[] }>(
            `/platform/companies/${companyUuid}/devices`,
          ),
        ),
      revokeDevice: (deviceId: string, reason: string) =>
        client.request<{ revoked: boolean }>(`/platform/devices/${encodeURIComponent(deviceId)}/revoke`, {
          method: "POST",
          body: { reason },
        }),
  
      // Plans, Subscriptions, Coupons, Invoices, Payments
      listPlans: async () =>
        unwrapItems(await client.request<PlatformPlan[] | { items: PlatformPlan[] }>("/platform/plans")),
      getSubscription: (companyUuid: string) =>
        client.request<PlatformSubscription>(`/platform/companies/${companyUuid}/subscription`),
      changePlan: (companyUuid: string, plan: string) =>
        client.request<PlatformSubscription>(`/platform/companies/${companyUuid}/subscription/change-plan`, {
          method: "POST",
          body: { plan },
        }),
      renewSubscription: (companyUuid: string) =>
        client.request<PlatformSubscription>(`/platform/companies/${companyUuid}/subscription/renew`, {
          method: "POST",
          body: {},
        }),
      cancelSubscription: (companyUuid: string, immediate: boolean, reason: string) =>
        client.request<PlatformSubscription>(`/platform/companies/${companyUuid}/subscription/cancel`, {
          method: "POST",
          body: { immediate, reason },
        }),
      reactivateSubscription: (companyUuid: string) =>
        client.request<PlatformSubscription>(`/platform/companies/${companyUuid}/subscription/reactivate`, {
          method: "POST",
          body: {},
        }),
      createCoupon: (body: Record<string, unknown>) =>
        client.request<PlatformCoupon>("/platform/coupons", { method: "POST", body }),
      listCoupons: async (status: "all" | "active" | "inactive" = "all") =>
        unwrapItems(
          await client.request<
            PlatformCoupon[] | { items: PlatformCoupon[] }
          >(`/platform/coupons?status=${status}`)
        ),
      
      updateCouponStatus: (
        couponID: string,
        isActive: boolean
      ) =>
        client.request<PlatformCoupon>(
          `/platform/coupons/${encodeURIComponent(couponID)}/status`,
          {
            method: "PATCH",
            body: { is_active: isActive },
          }
        ),      listInvoices: async (companyUuid: string) =>
        unwrapItems(
          await client.request<PlatformInvoice[] | { items: PlatformInvoice[] }>(
            `/platform/companies/${companyUuid}/invoices`,
            { query: { limit: 50, offset: 0 } },
          ),
        ),
      createInvoice: (companyUuid: string, body: Record<string, unknown>) =>
        client.request<PlatformInvoice>(`/platform/companies/${companyUuid}/invoices`, {
          method: "POST",
          body,
        }),
      listPayments: async (companyUuid: string) =>
        unwrapItems(
          await client.request<PlatformPayment[] | { items: PlatformPayment[] }>(
            `/platform/companies/${companyUuid}/payments`,
            { query: { limit: 50, offset: 0 } },
          ),
        ),
      recordManualPayment: (companyUuid: string, body: Record<string, unknown>) =>
        client.request<PlatformPayment>(`/platform/companies/${companyUuid}/payments/manual`, {
          method: "POST",
          body,
        }),
  
      // Platform Admins & Roles
      listAdminRoles: async () =>
        unwrapItems(
          await client.request<PlatformAdminRole[] | { items: PlatformAdminRole[] }>("/platform/admin-roles"),
        ),
        listAdmins: (query?: {
            search?: string;
            limit?: number;
            offset?: number;
            role_id?: string;
            is_active?: boolean;
          }) =>
            client.request<PaginatedResponse<PlatformAdmin>>("/platform/admins", { query }),
      createAdmin: (body: Record<string, unknown>) =>
        client.request<PlatformAdmin>("/platform/admins", { method: "POST", body }),
      updateAdmin: (adminUuid: string, body: Record<string, unknown>) =>
        client.request<PlatformAdmin>(`/platform/admins/${adminUuid}`, { method: "PATCH", body }),
      resetAdminPassword: (adminUuid: string, new_password: string) =>
        client.request<{ password_reset: boolean }>(`/platform/admins/${adminUuid}/reset-password`, {
          method: "POST",
          body: { new_password, must_change_password: true },
        }),
  
      // Audit Log
      listAuditLogs: async (query?: AuditLogQuery) =>
        client.request<PaginatedResponse<AuditLogRow> | AuditLogRow[]>(
          "/platform/audit",
          {
            query: query ? { ...query } : undefined,
          },
        ),    };
  }
  
  export type PlatformApi = ReturnType<typeof createPlatformApi>;