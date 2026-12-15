export const PERMS = {
    // Store Catalog & Master
    STORE_ITEM_VIEW: "store.item.view",
    STORE_ITEM_CREATE: "store.item.create",
    STORE_ITEM_UPDATE: "store.item.update",
    STORE_ITEM_DELETE: "store.item.delete",
    STORE_CATEGORY_VIEW: "store.category.view",
    STORE_CATEGORY_MANAGE: "store.category.manage",
    STORE_GODOWN_VIEW: "store.godown.view",
    STORE_GODOWN_MANAGE: "store.godown.manage",
    STORE_DEPARTMENT_VIEW: "store.department.view",
    STORE_DEPARTMENT_MANAGE: "store.department.manage",
  
    // Stock Ledger & Approvals
    STORE_ISSUE_CREATE: "store.issue.create",
    STORE_ISSUE_VIEW_OWN: "store.issue.view_own",
    STORE_ISSUE_VIEW_ALL: "store.issue.view_all",
    STORE_ISSUE_APPROVE: "store.issue.approve",
    STORE_RECEIVE_CREATE: "store.receive.create",
    STORE_RETURN_CREATE: "store.return.create",
    STORE_ADJUSTMENT_CREATE: "store.adjustment.create",
    STORE_ADJUSTMENT_APPROVE: "store.adjustment.approve",
  
    // Stock Takes
    STORE_COUNT_CREATE: "store.count.create",
    STORE_COUNT_VIEW_OWN: "store.count.view_own",
    STORE_COUNT_APPROVE: "store.count.approve",
  
    // Production Output
    STORE_OUTPUT_CREATE: "store.output.create",
    STORE_OUTPUT_VIEW: "store.output.view",
  
    // MIS & Reports
    STORE_CONSUMPTION_VIEW_OWN: "store.consumption.view_own",
    STORE_CONSUMPTION_VIEW_ALL: "store.consumption.view_all",
    STORE_REPORT_LEAK: "store.report.leak",
    STORE_REPORT_CONSUMPTION_PER_UNIT: "store.report.consumption_per_unit",
    STORE_REPORT_DEADSTOCK: "store.report.deadstock",
    STORE_REPORT_EXPORT: "store.report.export",
  
    // Reorder & Vendors
    STORE_REORDER_VIEW: "store.reorder.view",
    STORE_REORDER_MANAGE: "store.reorder.manage",
    STORE_VENDOR_VIEW: "store.vendor.view",
    STORE_VENDOR_MANAGE: "store.vendor.manage",
  
    // Team, Devices & Settings
    STORE_USER_VIEW: "store.user.view",
    STORE_USER_MANAGE: "store.user.manage",
    STORE_DEVICE_VIEW: "store.device.view",
    STORE_DEVICE_REVOKE: "store.device.revoke",
    STORE_SETTINGS_VIEW: "store.settings.view",
    STORE_SETTINGS_MANAGE: "store.settings.manage",
    // BOM & Production Yield Control
    STORE_BOM_VIEW: "store.bom.view",
    STORE_BOM_MANAGE: "store.bom.manage",
    STORE_PRODUCTION_MANAGE: "store.production.manage",
    STORE_PRODUCTION_RESOLVE: "store.production.resolve",
  } as const;
  
  export type StorePermission = (typeof PERMS)[keyof typeof PERMS];