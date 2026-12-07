import React from "react";
import { PERMS, type StorePermission } from "@mr-store/shared-types";

export function hasPerm(perms: readonly string[] | undefined, perm: StorePermission | string): boolean {
  if (!perms) return false;
  return perms.includes(perm);
}

export function hasAnyPerm(perms: readonly string[] | undefined, required: readonly (StorePermission | string)[]): boolean {
  if (!perms) return false;
  return required.some((p) => perms.includes(p));
}

export function hasAllPerms(perms: readonly string[] | undefined, required: readonly (StorePermission | string)[]): boolean {
  if (!perms) return false;
  return required.every((p) => perms.includes(p));
}

export interface PermissionGateProps {
  permissions: readonly string[] | undefined;
  require?: StorePermission | string;
  requireAny?: readonly (StorePermission | string)[];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function PermissionGate({ permissions, require, requireAny, fallback = null, children }: PermissionGateProps) {
  let ok = true;
  if (require) ok = ok && hasPerm(permissions, require);
  if (requireAny && requireAny.length > 0) ok = ok && hasAnyPerm(permissions, requireAny);
  return ok ? React.createElement(React.Fragment, null, children) : React.createElement(React.Fragment, null, fallback);
}

export type HomeTileKey =
  | "issue"
  | "receive"
  | "return"
  | "adjust"
  | "stock_take"
  | "output"
  | "balance"
  | "low_stock"
  | "approvals"
  | "my_history";

export function getVisibleHomeTiles(perms: readonly string[] | undefined): HomeTileKey[] {
  const tiles: HomeTileKey[] = [];
  if (hasPerm(perms, PERMS.STORE_ISSUE_CREATE)) tiles.push("issue");
  if (hasPerm(perms, PERMS.STORE_RECEIVE_CREATE)) tiles.push("receive");
  if (hasPerm(perms, PERMS.STORE_RETURN_CREATE)) tiles.push("return");
  if (hasPerm(perms, PERMS.STORE_ADJUSTMENT_CREATE)) tiles.push("adjust");
  if (hasPerm(perms, PERMS.STORE_COUNT_CREATE)) tiles.push("stock_take");
  if (hasPerm(perms, PERMS.STORE_OUTPUT_CREATE)) tiles.push("output");
  if (hasPerm(perms, PERMS.STORE_ITEM_VIEW)) tiles.push("balance");
  if (hasAnyPerm(perms, [PERMS.STORE_REORDER_VIEW, PERMS.STORE_ITEM_VIEW])) tiles.push("low_stock");
  if (hasAnyPerm(perms, [PERMS.STORE_ISSUE_APPROVE, PERMS.STORE_ADJUSTMENT_APPROVE, PERMS.STORE_COUNT_APPROVE])) {
    tiles.push("approvals");
  }
  if (hasAnyPerm(perms, [PERMS.STORE_ISSUE_VIEW_OWN, PERMS.STORE_ISSUE_VIEW_ALL])) tiles.push("my_history");
  return tiles;
}

export type ReportKey =
  | "leak"
  | "consumption-per-unit"
  | "valuation"
  | "consumption"
  | "deadstock"
  | "abc-consumption"
  | "stock-movement"
  | "vendor-comparison"
  | "reorder-status"
  | "approvals"
  | "by-person"
  | "by-batch"
  | "missing-prices";

export function getVisibleReports(perms: readonly string[] | undefined): ReportKey[] {
  const out: ReportKey[] = [];
  if (hasAnyPerm(perms, [PERMS.STORE_REPORT_LEAK, PERMS.STORE_CONSUMPTION_VIEW_ALL])) out.push("leak");
  if (hasAnyPerm(perms, [PERMS.STORE_REPORT_CONSUMPTION_PER_UNIT, PERMS.STORE_CONSUMPTION_VIEW_ALL])) out.push("consumption-per-unit");
  if (hasAnyPerm(perms, [PERMS.STORE_CONSUMPTION_VIEW_ALL, PERMS.STORE_ITEM_VIEW])) out.push("valuation");
  if (hasPerm(perms, PERMS.STORE_CONSUMPTION_VIEW_ALL)) out.push("consumption", "abc-consumption");
  if (hasAnyPerm(perms, [PERMS.STORE_REPORT_DEADSTOCK, PERMS.STORE_CONSUMPTION_VIEW_ALL])) out.push("deadstock");
  if (hasAnyPerm(perms, [PERMS.STORE_CONSUMPTION_VIEW_ALL, PERMS.STORE_ITEM_VIEW])) out.push("stock-movement", "missing-prices");
  if (hasAnyPerm(perms, [PERMS.STORE_VENDOR_VIEW, PERMS.STORE_CONSUMPTION_VIEW_ALL])) out.push("vendor-comparison");
  if (hasAnyPerm(perms, [PERMS.STORE_REORDER_VIEW, PERMS.STORE_ITEM_VIEW])) out.push("reorder-status");
  if (hasAnyPerm(perms, [PERMS.STORE_ISSUE_APPROVE, PERMS.STORE_ADJUSTMENT_APPROVE, PERMS.STORE_COUNT_APPROVE, PERMS.STORE_CONSUMPTION_VIEW_ALL])) {
    out.push("approvals");
  }
  if (hasAnyPerm(perms, [PERMS.STORE_CONSUMPTION_VIEW_ALL, PERMS.STORE_CONSUMPTION_VIEW_OWN])) out.push("by-person");
  if (hasAnyPerm(perms, [PERMS.STORE_CONSUMPTION_VIEW_ALL, PERMS.STORE_ISSUE_VIEW_ALL])) out.push("by-batch");
  return out;
}