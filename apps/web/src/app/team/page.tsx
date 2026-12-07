"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { hasPerm } from "@mr-store/permissions";
import {
  PERMS,
  type CompanyRole,
  type CompanySettings,
  type Employee,
  type StoreLocation,
} from "@mr-store/shared-types";
import { AppShell } from "../../components/AppShell";
import {
  BulkSetupPanel,
  type BulkTemplateColumn,
} from "../../components/BulkSetupPanel";
import { useWebAuth } from "../../context/WebAuthContext";

const ALL_STORE_PERMS = Object.values(PERMS);

type TeamTab = "employees" | "roles" | "locations" | "settings" | "billing";
type EmployeeStatus = "active" | "inactive" | "all";
type LocationStatus = "active" | "inactive" | "all";
type EmployeeLocationScope = "all" | "primary" | "selected";
type EmployeeGrant = { location_id: number; access_level: "view" | "manage" };

export default function TeamPage() {
  const { api, actor, storage, isOnline } = useWebAuth();

  const [tab, setTab] = useState<TeamTab>("employees");

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roles, setRoles] = useState<CompanyRole[]>([]);
  const [locations, setLocations] = useState<StoreLocation[]>([]);
  const [settings, setSettings] = useState<CompanySettings | null>(null);

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Employee list/search
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employeeStatus, setEmployeeStatus] =
    useState<EmployeeStatus>("active");
  const [employeeLoading, setEmployeeLoading] = useState(false);

  // Employee create form
  const [empUsername, setEmpUsername] = useState("");
  const [empName, setEmpName] = useState("");
  const [empPhone, setEmpPhone] = useState("");
  const [empPass, setEmpPass] = useState("");
  const [empRoleId, setEmpRoleId] = useState("");
  const [empScope, setEmpScope] =
    useState<EmployeeLocationScope>("primary");
  const [empLocId, setEmpLocId] = useState("");
  const [empGrants, setEmpGrants] = useState<EmployeeGrant[]>([]);
  const [creatingEmployee, setCreatingEmployee] = useState(false);

  // Employee edit form
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(
    null
  );
  const [editUsername, setEditUsername] = useState("");
  const [editFullName, setEditFullName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRoleId, setEditRoleId] = useState("");
  const [editScope, setEditScope] =
    useState<EmployeeLocationScope>("primary");
  const [editLocId, setEditLocId] = useState("");
  const [editGrants, setEditGrants] = useState<EmployeeGrant[]>([]);
  const [savingEmployee, setSavingEmployee] = useState(false);

  // Employee status action
  const [updatingEmployeeId, setUpdatingEmployeeId] = useState<string | null>(
    null
  );

  // Employee password reset
  const [resettingEmployee, setResettingEmployee] = useState<Employee | null>(
    null
  );
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [resetMustChange, setResetMustChange] = useState(true);
  const [resettingPwd, setResettingPwd] = useState(false);

  // Location create form
  const [locName, setLocName] = useState("");
  const [locBranch, setLocBranch] = useState("");
  const [locCode, setLocCode] = useState("");
  const [locType, setLocType] = useState<
    "godown" | "factory" | "office" | "warehouse"
  >("godown");
  const [locAddress, setLocAddress] = useState("");
  const [locCity, setLocCity] = useState("");
  const [locState, setLocState] = useState("");
  const [locPincode, setLocPincode] = useState("");

  // Location filter + edit
  const [locationStatus, setLocationStatus] =
    useState<LocationStatus>("active");
  const [editingLocation, setEditingLocation] =
    useState<StoreLocation | null>(null);
  const [editLocName, setEditLocName] = useState("");
  const [editLocBranch, setEditLocBranch] = useState("");
  const [editLocCode, setEditLocCode] = useState("");
  const [editLocType, setEditLocType] = useState<
    "godown" | "factory" | "office" | "warehouse"
  >("godown");
  const [editLocAddress, setEditLocAddress] = useState("");
  const [editLocCity, setEditLocCity] = useState("");
  const [editLocState, setEditLocState] = useState("");
  const [editLocPincode, setEditLocPincode] = useState("");
  const [savingLocation, setSavingLocation] = useState(false);
  const [togglingLocationId, setTogglingLocationId] = useState<
    number | null
  >(null);

  // Settings form
  const [tz, setTz] = useState("Asia/Kolkata");
  const [threshQty, setThreshQty] = useState("");
  const [threshAmt, setThreshAmt] = useState("");

  // Role edit
  const [editingRole, setEditingRole] = useState<CompanyRole | null>(null);
  const [rolePerms, setRolePerms] = useState<string[]>([]);

  // Plan & Billing
  const [billingOverview, setBillingOverview] = useState<Awaited<
    ReturnType<typeof api.getStoreBillingOverview>
  > | null>(null);
  const [invoices, setInvoices] = useState<
    Array<{
      invoice_id: string;
      invoice_number: string;
      invoice_date: string;
      total: number;
      status: string;
    }>
  >([]);
  const [billCycle, setBillCycle] = useState<"monthly" | "yearly">("monthly");
  const [billGodowns, setBillGodowns] = useState<number>(1);
  const [billCoupon, setBillCoupon] = useState("");
  const [payingPlan, setPayingPlan] = useState<string | null>(null);

  const perms = actor?.permissions;
  const canUsers = hasPerm(perms, PERMS.STORE_USER_VIEW);
  const canGodowns = hasPerm(perms, PERMS.STORE_GODOWN_VIEW);
  const canSettings = hasPerm(perms, PERMS.STORE_SETTINGS_VIEW);

  const visibleTabs = useMemo(() => {
    const list: Array<readonly [TeamTab, string]> = [];
    if (canUsers) {
      list.push(["employees", "Employees"]);
      list.push(["roles", "Roles & Permissions"]);
    }
    if (canGodowns) {
      list.push(["locations", "Godowns / Locations"]);
    }
    if (canSettings) {
      list.push(["settings", "Approval & Timezone Settings"]);
      list.push(["billing", "Plan & Billing"]);
    }
    return list;
  }, [canGodowns, canSettings, canUsers]);

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some(([k]) => k === tab)) {
      setTab(visibleTabs[0][0]);
    }
  }, [tab, visibleTabs]);

  // --------------------------------------------------
  // Load employees with search and status filters
  // --------------------------------------------------

  const loadEmployees = useCallback(async () => {
    if (!actor || !isOnline) return;
    if (!canUsers) {
      setEmployees([]);
      return;
    }

    setEmployeeLoading(true);

    try {
      const result = await api.listEmployees({
        q: employeeSearch.trim() || undefined,
        status: employeeStatus,
      });

      setEmployees(result);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load employees");
    } finally {
      setEmployeeLoading(false);
    }
  }, [actor, api, canUsers, employeeSearch, employeeStatus, isOnline]);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  // --------------------------------------------------
  // Load roles, locations, settings and billing
  // --------------------------------------------------

  const loadAll = useCallback(async () => {
    if (!actor) return;

    setErr("");

    if (!isOnline) {
      try {
        const locs = await storage.getLocations();
        setLocations(locs);
      } catch {
        // ignore cache read failure
      }
      return;
    }

    try {
      const [rlsRes, locsRes, stRes, boRes, invRes] = await Promise.allSettled([
        canUsers ? api.listRoles() : Promise.resolve([]),
        canGodowns ? api.listLocations("all") : api.myLocations(),
        canSettings ? api.getSettings() : Promise.resolve(null),
        canSettings ? api.getStoreBillingOverview() : Promise.resolve(null),
        canSettings ? api.listStoreInvoices() : Promise.resolve(null),
      ]);

      if (rlsRes.status === "fulfilled") setRoles(rlsRes.value);
      if (locsRes.status === "fulfilled") setLocations(locsRes.value);

      if (stRes.status === "fulfilled" && stRes.value) {
        const st = stRes.value;
        setSettings(st);
        setTz(st.timezone);

        setThreshQty(
          st.approval_threshold_qty != null
            ? String(st.approval_threshold_qty)
            : ""
        );

        setThreshAmt(
          st.approval_threshold_amount != null
            ? String(st.approval_threshold_amount)
            : ""
        );
      }

      if (boRes.status === "fulfilled" && boRes.value) {
        const bo = boRes.value;
        setBillingOverview(bo);
        const minAllowed = Math.max(1, bo.usage.locations || 1);
        const currentPurchased =
          bo.limits.PurchasedLocations ??
          (bo.limits.MaxLocations > 0 ? bo.limits.MaxLocations : minAllowed);
        setBillGodowns(Math.max(minAllowed, currentPurchased));
      }
      if (invRes.status === "fulfilled" && invRes.value) {
        setInvoices(invRes.value.items);
      }

      const failed = [rlsRes, locsRes, stRes].find(
        (r): r is PromiseRejectedResult => r.status === "rejected"
      );
      if (failed) {
        setErr(
          failed.reason instanceof Error
            ? failed.reason.message
            : "Failed to load team data"
        );
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load team data");
    }
  }, [actor, api, canGodowns, canSettings, canUsers, isOnline, storage]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // --------------------------------------------------
  // Derived helpers (active godowns + branch groups)
  // --------------------------------------------------

  const activeLocations = locations.filter((l) => l.active);

  const branchGroups = activeLocations.reduce<
    Record<string, StoreLocation[]>
  >((acc, l) => {
    const b = (l.branch_code || "DEFAULT").toUpperCase();
    acc[b] = acc[b] ? [...acc[b], l] : [l];
    return acc;
  }, {});

  const displayedLocations =
    locationStatus === "all"
      ? locations
      : locationStatus === "active"
        ? locations.filter((l) => l.active)
        : locations.filter((l) => !l.active);

  const toggleGrantLocation = (
    setList: React.Dispatch<React.SetStateAction<EmployeeGrant[]>>,
    locId: number
  ) => {
    setList((prev) =>
      prev.some((g) => g.location_id === locId)
        ? prev.filter((g) => g.location_id !== locId)
        : [...prev, { location_id: locId, access_level: "manage" }]
    );
  };

  const setGrantAccessLevel = (
    setList: React.Dispatch<React.SetStateAction<EmployeeGrant[]>>,
    locId: number,
    level: "view" | "manage"
  ) => {
    setList((prev) =>
      prev.map((g) =>
        g.location_id === locId ? { ...g, access_level: level } : g
      )
    );
  };

  const selectWholeBranch = (
    setList: React.Dispatch<React.SetStateAction<EmployeeGrant[]>>,
    branchCode: string,
    level: "view" | "manage" = "manage"
  ) => {
    const ids = (branchGroups[branchCode] ?? []).map((l) => l.id);
    setList((prev) => {
      const existing = new Map(prev.map((g) => [g.location_id, g]));
      for (const id of ids) {
        existing.set(id, { location_id: id, access_level: level });
      }
      return Array.from(existing.values());
    });
  };

  // --------------------------------------------------
  // Dynamic bulk columns & reference sheet
  // --------------------------------------------------

  const assignableRoleNames = roles
    .filter((r) => r.role_name !== "owner")
    .map((r) => r.role_name);

  const firstGodownName = activeLocations[0]?.name ?? "Main Godown";

  const locationBulkColumns: BulkTemplateColumn[] = [
    {
      key: "name",
      required: true,
      example: "Secondary Godown",
      notes: "2-255 chars, unique",
    },
    {
      key: "branch_code",
      required: true,
      example: "HQ",
      notes: "2-30 uppercase A-Z, 0-9, -, _",
    },
    {
      key: "code",
      required: true,
      example: "1002",
      notes: "1-30 uppercase A-Z, 0-9, -, _",
    },
    {
      key: "type",
      example: "godown",
      enumValues: ["godown", "factory", "office", "warehouse"],
      notes: "Defaults to godown if blank",
    },
    { key: "address", example: "Plot 12 Industrial Area" },
    { key: "city", example: "Yamunanagar" },
    { key: "state", example: "Haryana" },
    { key: "pincode", example: "135001" },
  ];

  const employeeBulkColumns: BulkTemplateColumn[] = [
    {
      key: "username",
      required: true,
      example: "ramesh_sk",
      notes: "3-100 chars, unique",
    },
    { key: "full_name", required: true, example: "Ramesh Kumar" },
    {
      key: "phone",
      required: true,
      example: "+919876543210",
      notes: "10-digit India mobile or +91...",
    },
    {
      key: "password",
      required: true,
      example: "Store@1234",
      notes: "Min 8 chars, user changes on next login",
    },
    {
      key: "role_name",
      required: true,
      example: assignableRoleNames[0] ?? "storekeeper",
      enumValues:
        assignableRoleNames.length > 0
          ? assignableRoleNames
          : ["admin", "supervisor", "purchase_manager", "storekeeper"],
    },
    {
      key: "location_access_scope",
      required: true,
      example: "primary",
      enumValues: ["primary", "selected", "branch", "all"],
      notes:
        "'primary' (1 godown), 'selected' (multiple via |), 'branch' (branch code), or 'all'",
    },
    {
      key: "godown",
      example: firstGodownName,
      enumValues: activeLocations.map(
        (l) => `${l.name} (${l.branch_code}-${l.code})`
      ),
      notes:
        "Use Godown Name/Code; for multiple use | (e.g. Main Godown|fdsg); for branch use BRANCH:HQ",
    },
  ];

  const employeeReferenceSheet: string[][] = [
    [
      "Valid Roles (role_name)",
      "Valid Scope",
      "Godown Name",
      "Godown Code",
    ],
    ...Array.from(
      {
        length: Math.max(
          assignableRoleNames.length,
          activeLocations.length,
          4
        ),
      },
      (_, i) => [
        assignableRoleNames[i] ?? "",
        ["primary", "selected", "branch", "all"][i] ?? "",
        activeLocations[i]?.name ?? "",
        activeLocations[i]
          ? `${activeLocations[i].branch_code}-${activeLocations[i].code}`
          : "",
      ]
    ),
  ];

  // --------------------------------------------------
  // Create employee
  // --------------------------------------------------

  const handleCreateEmployee = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }

    if (empScope === "selected" && empGrants.length === 0) {
      setErr("Select at least one godown for 'Multiple / Branch Godowns'.");
      return;
    }

    setErr("");
    setCreatingEmployee(true);

    try {
      await api.createEmployee({
        username: empUsername.trim(),
        full_name: empName.trim(),
        phone: empPhone.trim(),
        password: empPass,
        role_id: empRoleId,
        location_access_scope: empScope,
        primary_location_id:
          empScope === "primary" ? Number(empLocId) : undefined,
        location_grants:
          empScope === "selected" ? empGrants : undefined,
      } as Parameters<typeof api.createEmployee>[0]);

      setEmpUsername("");
      setEmpName("");
      setEmpPhone("");
      setEmpPass("");
      setEmpRoleId("");
      setEmpScope("primary");
      setEmpLocId("");
      setEmpGrants([]);

      setMsg("Employee added successfully.");

      await loadEmployees();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create employee");
    } finally {
      setCreatingEmployee(false);
    }
  };

  // --------------------------------------------------
  // Open employee edit form
  // --------------------------------------------------

  const openEmployeeEdit = (employee: Employee) => {
    setEditingEmployee(employee);
    setEditUsername(employee.username);
    setEditFullName(employee.full_name);
    setEditPhone(employee.phone ?? "");
    setEditRoleId(employee.role_id);

    const scope = employee.location_access_scope as
      | "all"
      | "primary"
      | "selected"
      | undefined;
    setEditScope(
      scope === "all" ? "all" : scope === "selected" ? "selected" : "primary"
    );
    setEditLocId(
      employee.primary_location_id != null
        ? String(employee.primary_location_id)
        : ""
    );
    setEditGrants(
      (employee as Employee & { location_grants?: EmployeeGrant[] })
        .location_grants ?? []
    );

    setErr("");
    setMsg("");
  };

  // --------------------------------------------------
  // Update employee
  // --------------------------------------------------

  const handleUpdateEmployee = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (!editingEmployee) return;
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }

    if (editScope === "selected" && editGrants.length === 0) {
      setErr("Select at least one godown for 'Multiple / Branch Godowns'.");
      return;
    }

    setErr("");
    setSavingEmployee(true);

    try {
      await api.updateEmployee(editingEmployee.user_id, {
        ...(editUsername.trim() !== editingEmployee.username
          ? { username: editUsername.trim() }
          : {}),
        ...(editFullName.trim() !== editingEmployee.full_name
          ? { full_name: editFullName.trim() }
          : {}),
        ...(editPhone.trim() !== "" &&
        editPhone.trim() !== (editingEmployee.phone ?? "")
          ? { phone: editPhone.trim() }
          : {}),
        role_id: editRoleId,
        location_access_scope: editScope,
        ...(editScope === "primary"
          ? { primary_location_id: Number(editLocId) }
          : {}),
        ...(editScope === "selected"
          ? { location_grants: editGrants }
          : {}),
      } as Parameters<typeof api.updateEmployee>[1]);

      setEditingEmployee(null);

      setMsg("Employee details updated successfully.");

      await loadEmployees();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update employee");
    } finally {
      setSavingEmployee(false);
    }
  };

  // --------------------------------------------------
  // Activate / deactivate employee
  // --------------------------------------------------

  const handleEmployeeStatus = async (employee: Employee) => {
    if (!isOnline) {
      setMsg("");
      setErr("This action requires an internet connection.");
      return;
    }

    if (employee.role_name === "owner") {
      setErr("The owner account cannot be deactivated or modified here.");
      return;
    }

    const nextStatus = !employee.is_active;

    const action = nextStatus ? "activate" : "deactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${employee.full_name}?`
    );

    if (!confirmed) return;

    setErr("");
    setMsg("");
    setUpdatingEmployeeId(employee.user_id);

    try {
      await api.updateEmployee(employee.user_id, {
        is_active: nextStatus,
      });

      setMsg(
        nextStatus
          ? "Employee activated successfully."
          : "Employee deactivated successfully."
      );

      await loadEmployees();
    } catch (e: unknown) {
      setErr(
        e instanceof Error ? e.message : `Failed to ${action} employee`
      );
    } finally {
      setUpdatingEmployeeId(null);
    }
  };

  // --------------------------------------------------
  // Reset employee password
  // --------------------------------------------------

  const handleResetEmployeePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingEmployee) return;
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    setResettingPwd(true);
    try {
      await api.resetEmployeePassword(resettingEmployee.user_id, {
        new_password: resetPasswordVal,
        must_change_password: resetMustChange,
      });
      setMsg(
        `Password reset for ${resettingEmployee.full_name} (${resettingEmployee.username}).`
      );
      setResettingEmployee(null);
      setResetPasswordVal("");
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to reset password");
    } finally {
      setResettingPwd(false);
    }
  };

  // --------------------------------------------------
  // Create location
  // --------------------------------------------------

  const handleCreateLocation = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");

    try {
      await api.createLocation({
        name: locName,
        branch_code: locBranch,
        code: locCode,
        type: locType,
        address: locAddress.trim() || undefined,
        city: locCity.trim() || undefined,
        state: locState.trim() || undefined,
        pincode: locPincode.trim() || undefined,
      });

      setLocName("");
      setLocBranch("");
      setLocCode("");
      setLocType("godown");
      setLocAddress("");
      setLocCity("");
      setLocState("");
      setLocPincode("");

      setMsg("Location created successfully.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create location");
    }
  };

  // --------------------------------------------------
  // Location edit / toggle
  // --------------------------------------------------

  const openLocationEdit = (location: StoreLocation) => {
    setEditingLocation(location);
    setEditLocName(location.name);
    setEditLocBranch(location.branch_code ?? "");
    setEditLocCode(location.code ?? "");
    setEditLocType(
      (location.type as "godown" | "factory" | "office" | "warehouse") ??
        "godown"
    );
    setEditLocAddress(location.address ?? "");
    setEditLocCity(location.city ?? "");
    setEditLocState(location.state ?? "");
    setEditLocPincode(location.pincode ?? "");
    setErr("");
    setMsg("");
  };

  const handleUpdateLocation = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    if (!editingLocation) return;
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    setSavingLocation(true);
    try {
      await api.updateLocation(editingLocation.id, {
        name: editLocName,
        branch_code: editLocBranch,
        code: editLocCode,
        type: editLocType,
        address: editLocAddress.trim() || undefined,
        city: editLocCity.trim() || undefined,
        state: editLocState.trim() || undefined,
        pincode: editLocPincode.trim() || undefined,
      });
      setEditingLocation(null);
      setMsg("Location updated successfully.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update location");
    } finally {
      setSavingLocation(false);
    }
  };

  const handleToggleLocationActive = async (location: StoreLocation) => {
    if (!isOnline) {
      setMsg("");
      setErr("This action requires an internet connection.");
      return;
    }
    const action = location.active ? "deactivate" : "activate";
    if (
      !window.confirm(
        `Are you sure you want to ${action} "${location.name}"?`
      )
    ) {
      return;
    }
    setErr("");
    setMsg("");
    setTogglingLocationId(location.id);
    try {
      await api.updateLocation(location.id, { active: !location.active });
      setMsg(`Location ${action}d successfully.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : `Failed to ${action} location`);
    } finally {
      setTogglingLocationId(null);
    }
  };

  // --------------------------------------------------
  // Update role permissions
  // --------------------------------------------------

  const handleSaveRolePermissions = async () => {
    if (!editingRole) return;
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");

    try {
      await api.updateRolePermissions(editingRole.role_id, rolePerms);

      setMsg("Role permissions updated successfully.");

      await loadAll();
    } catch (e: unknown) {
      setErr(
        e instanceof Error
          ? e.message
          : "Failed to update role permissions"
      );
    }
  };

  // --------------------------------------------------
  // Update company settings
  // --------------------------------------------------

  const handleUpdateSettings = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");

    try {
      await api.updateSettings({
        timezone: tz,
        approval_threshold_qty: threshQty ? Number(threshQty) : undefined,
        approval_threshold_amount: threshAmt
          ? Number(threshAmt)
          : undefined,
        clear_threshold_qty: threshQty === "",
        clear_threshold_amount: threshAmt === "",
      });

      setMsg("Settings updated successfully.");

      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update settings");
    }
  };

  // --------------------------------------------------
  // Razorpay Checkout (Per-Godown Location Pricing)
  // --------------------------------------------------

  const loadRazorpayScript = () =>
    new Promise<boolean>((resolve) => {
      if (
        typeof window !== "undefined" &&
        (window as unknown as { Razorpay?: unknown }).Razorpay
      ) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handlePayPlan = async (planCode: string, locationQuantity: number) => {
    setMsg("");
    if (!isOnline) {
      setErr("This action requires an internet connection.");
      return;
    }
    setErr("");
    setPayingPlan(planCode);
    try {
      const order = await api.createStoreCheckout({
        plan_code: planCode,
        billing_cycle: billCycle,
        location_quantity: locationQuantity,
        coupon_code: billCoupon.trim() || undefined,
      });

      if (order.free_activation) {
        setMsg(
          `Subscription activated for ${locationQuantity} godown(s)!`
        );
        await loadAll();
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded) {
        setErr("Failed to load Razorpay Checkout script.");
        return;
      }

      const RazorpayCtor = (
        window as unknown as {
          Razorpay: new (opts: Record<string, unknown>) => {
            open: () => void;
          };
        }
      ).Razorpay;

      const rzp = new RazorpayCtor({
        key: order.key_id,
        amount: order.amount_paise,
        currency: order.currency,
        name: "MR Store Manager",
        description: `${planCode.toUpperCase()} • ${locationQuantity} godown(s) (${billCycle}) • Invoice ${order.invoice_number}`,
        order_id: order.order_id,
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await api.verifyStoreRazorpay(resp);
            setMsg(
              `Payment succeeded! Subscription active for ${locationQuantity} godown(s).`
            );
            await loadAll();
          } catch (e: unknown) {
            setErr(
              e instanceof Error ? e.message : "Payment verification failed"
            );
          }
        },
        theme: { color: "#2563eb" },
      });
      rzp.open();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Checkout failed");
    } finally {
      setPayingPlan(null);
    }
  };

  if (actor && visibleTabs.length === 0) {
    return (
      <AppShell>
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm font-semibold text-slate-600">
          You do not have permission to view team, godown, or company settings.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Team, Roles, Godowns & Settings
          </h1>

          <p className="text-sm text-slate-500 mt-1">
            Manage employees, access permissions, godowns and company settings.
          </p>
        </div>

        {!isOnline && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold">
            You are offline — managing employees, roles, godowns, settings, and Razorpay billing requires an internet connection.
          </div>
        )}

        {msg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
            {msg}
          </div>
        )}

        {err && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
            {err}
          </div>
        )}

        {/* Tabs */}

        <div className="flex flex-wrap gap-2">
          {visibleTabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-xl text-sm font-bold ${
                tab === key
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ================================================== */}
        {/* EMPLOYEES */}
        {/* ================================================== */}

        {tab === "employees" && canUsers && (
          <div className="space-y-4">
            {hasPerm(perms, PERMS.STORE_USER_MANAGE) && (
              <form
                onSubmit={handleCreateEmployee}
                className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
              >
                <div>
                  <h2 className="font-bold text-slate-900">Add Employee</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Create a new employee account and assign access.
                  </p>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  <input
                    required
                    value={empUsername}
                    onChange={(e) => setEmpUsername(e.target.value)}
                    placeholder="Username"
                    className="border rounded-lg px-3 py-2 text-sm w-36"
                  />

                  <input
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="Full Name"
                    className="border rounded-lg px-3 py-2 text-sm w-40"
                  />

                  <input
                    required
                    value={empPhone}
                    onChange={(e) => setEmpPhone(e.target.value)}
                    placeholder="+9198..."
                    className="border rounded-lg px-3 py-2 text-sm w-36"
                  />

                  <input
                    required
                    type="password"
                    value={empPass}
                    onChange={(e) => setEmpPass(e.target.value)}
                    placeholder="Password"
                    className="border rounded-lg px-3 py-2 text-sm w-36"
                  />

                  <select
                    required
                    value={empRoleId}
                    onChange={(e) => setEmpRoleId(e.target.value)}
                    className="border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="">Select Role...</option>

                    {roles
                      .filter((r) => r.role_name !== "owner")
                      .map((r) => (
                        <option key={r.role_id} value={r.role_id}>
                          {r.role_name}
                        </option>
                      ))}
                  </select>

                  <select
                    value={empScope}
                    onChange={(e) => {
                      const next = e.target
                        .value as EmployeeLocationScope;
                      setEmpScope(next);
                      if (next === "all") {
                        setEmpLocId("");
                        setEmpGrants([]);
                      }
                    }}
                    className="border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="primary">
                      Primary Godown (1 Godown)
                    </option>
                    <option value="selected">
                      Multiple / Branch Godowns
                    </option>
                    <option value="all">All Godowns (Company-Wide)</option>
                  </select>

                  {empScope === "primary" && (
                    <select
                      required
                      value={empLocId}
                      onChange={(e) => setEmpLocId(e.target.value)}
                      className="border rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="">Select Godown...</option>

                      {activeLocations.map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="submit"
                    disabled={creatingEmployee}
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold disabled:opacity-50"
                  >
                    {creatingEmployee ? "Adding..." : "+ Add Employee"}
                  </button>
                </div>

                {empScope === "selected" && (
                  <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {Object.keys(branchGroups).length === 0 && (
                        <span className="text-xs text-slate-500">
                          No active godowns available.
                        </span>
                      )}
                      {Object.entries(branchGroups).map(
                        ([branchCode, branchLocs]) => (
                          <button
                            key={branchCode}
                            type="button"
                            onClick={() =>
                              selectWholeBranch(setEmpGrants, branchCode)
                            }
                            className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold hover:bg-blue-100"
                          >
                            Select Branch {branchCode} (
                            {branchLocs.length})
                          </button>
                        )
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-64 overflow-y-auto">
                      {activeLocations.map((loc) => {
                        const grant = empGrants.find(
                          (g) => g.location_id === loc.id
                        );
                        return (
                          <label
                            key={loc.id}
                            className="flex items-center gap-2 p-1.5 rounded bg-white border border-slate-200"
                          >
                            <input
                              type="checkbox"
                              checked={!!grant}
                              onChange={() =>
                                toggleGrantLocation(setEmpGrants, loc.id)
                              }
                            />
                            <span className="text-xs flex-1">
                              {loc.name}{" "}
                              <span className="text-slate-400 font-mono">
                                ({loc.branch_code}-{loc.code})
                              </span>
                            </span>
                            {grant && (
                              <select
                                value={grant.access_level}
                                onChange={(e) =>
                                  setGrantAccessLevel(
                                    setEmpGrants,
                                    loc.id,
                                    e.target.value as "view" | "manage"
                                  )
                                }
                                className="text-xs border rounded px-1 py-0.5"
                              >
                                <option value="manage">Manage</option>
                                <option value="view">View</option>
                              </select>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </form>
            )}

            {hasPerm(perms, PERMS.STORE_USER_MANAGE) && (
              <BulkSetupPanel
                title="Bulk Add Employees"
                description="Download Excel/CSV template, paste rows or upload file. Checks role permissions and sends errors/results to Notifications."
                fileNamePrefix="mr-store-employees"
                columns={employeeBulkColumns}
                extraReferenceRows={employeeReferenceSheet}
                onSubmitCsv={(csv) => api.bulkImportEmployees(csv)}
                onPollJob={(id) => api.getBulkSetupJob(id)}
                onCompleted={loadEmployees}
              />
            )}

            <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900">
                    Employee Directory
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Search employees and manage their account status.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["active", "Active"],
                      ["inactive", "Inactive"],
                      ["all", "All Employees"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setEmployeeStatus(value)}
                      className={`px-3 py-2 rounded-lg text-xs font-bold ${
                        employeeStatus === value
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={employeeSearch}
                  onChange={(e) => setEmployeeSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void loadEmployees();
                    }
                  }}
                  placeholder="Search by name, username or phone..."
                  className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />

                <button
                  type="button"
                  onClick={() => void loadEmployees()}
                  disabled={employeeLoading}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold disabled:opacity-50"
                >
                  {employeeLoading ? "Searching..." : "Search"}
                </button>

                <button
                  type="button"
                  onClick={() => setEmployeeSearch("")}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-sm font-bold"
                >
                  Clear
                </button>
              </div>
            </div>

            {editingEmployee && (
              <form
                onSubmit={handleUpdateEmployee}
                className="bg-blue-50 border border-blue-200 p-4 rounded-2xl space-y-3"
              >
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <h3 className="font-bold text-slate-900">
                      Edit Employee
                    </h3>
                    <p className="text-sm text-slate-600">
                      {editingEmployee.full_name} ({editingEmployee.username})
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingEmployee(null)}
                    className="text-sm font-bold text-slate-500 hover:text-slate-900"
                  >
                    Cancel
                  </button>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Full Name
                    </label>
                    <input
                      required
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      className="border rounded-lg px-3 py-2 text-sm bg-white w-44"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Username
                    </label>
                    <input
                      required
                      minLength={3}
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value)}
                      className="border rounded-lg px-3 py-2 text-sm bg-white w-36"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Phone
                    </label>
                    <input
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+9198..."
                      className="border rounded-lg px-3 py-2 text-sm bg-white w-36"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Role
                    </label>

                    <select
                      required
                      value={editRoleId}
                      onChange={(e) => setEditRoleId(e.target.value)}
                      className="border rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="">Select Role...</option>

                      {roles
                        .filter((r) => r.role_name !== "owner")
                        .map((r) => (
                          <option key={r.role_id} value={r.role_id}>
                            {r.role_name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Godown Access
                    </label>

                    <select
                      value={editScope}
                      onChange={(e) => {
                        const next = e.target
                          .value as EmployeeLocationScope;
                        setEditScope(next);
                        if (next === "all") {
                          setEditLocId("");
                          setEditGrants([]);
                        }
                      }}
                      className="border rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="primary">
                        Primary Godown (1 Godown)
                      </option>
                      <option value="selected">
                        Multiple / Branch Godowns
                      </option>
                      <option value="all">All Godowns (Company-Wide)</option>
                    </select>
                  </div>

                  {editScope === "primary" && (
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Primary Godown
                      </label>

                      <select
                        required
                        value={editLocId}
                        onChange={(e) => setEditLocId(e.target.value)}
                        className="border rounded-lg px-3 py-2 text-sm bg-white"
                      >
                        <option value="">Select Godown...</option>

                        {activeLocations.map((location) => (
                          <option key={location.id} value={location.id}>
                            {location.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingEmployee}
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold disabled:opacity-50"
                  >
                    {savingEmployee ? "Saving..." : "Save Changes"}
                  </button>
                </div>

                {editScope === "selected" && (
                  <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {Object.keys(branchGroups).length === 0 && (
                        <span className="text-xs text-slate-500">
                          No active godowns available.
                        </span>
                      )}
                      {Object.entries(branchGroups).map(
                        ([branchCode, branchLocs]) => (
                          <button
                            key={branchCode}
                            type="button"
                            onClick={() =>
                              selectWholeBranch(setEditGrants, branchCode)
                            }
                            className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold hover:bg-blue-100"
                          >
                            Select Branch {branchCode} (
                            {branchLocs.length})
                          </button>
                        )
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-64 overflow-y-auto">
                      {activeLocations.map((loc) => {
                        const grant = editGrants.find(
                          (g) => g.location_id === loc.id
                        );
                        return (
                          <label
                            key={loc.id}
                            className="flex items-center gap-2 p-1.5 rounded bg-white border border-slate-200"
                          >
                            <input
                              type="checkbox"
                              checked={!!grant}
                              onChange={() =>
                                toggleGrantLocation(setEditGrants, loc.id)
                              }
                            />
                            <span className="text-xs flex-1">
                              {loc.name}{" "}
                              <span className="text-slate-400 font-mono">
                                ({loc.branch_code}-{loc.code})
                              </span>
                            </span>
                            {grant && (
                              <select
                                value={grant.access_level}
                                onChange={(e) =>
                                  setGrantAccessLevel(
                                    setEditGrants,
                                    loc.id,
                                    e.target.value as "view" | "manage"
                                  )
                                }
                                className="text-xs border rounded px-1 py-0.5"
                              >
                                <option value="manage">Manage</option>
                                <option value="view">View</option>
                              </select>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </form>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-left">Name</th>
                    <th className="px-4 py-3 text-left">
                      Username / Phone
                    </th>
                    <th className="px-4 py-3 text-left">Role</th>
                    <th className="px-4 py-3 text-left">Scope</th>
                    <th className="px-4 py-3 text-left">Status</th>

                    {hasPerm(perms, PERMS.STORE_USER_MANAGE) && (
                      <th className="px-4 py-3 text-right">Actions</th>
                    )}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {employeeLoading ? (
                    <tr>
                      <td
                        colSpan={
                          hasPerm(perms, PERMS.STORE_USER_MANAGE) ? 6 : 5
                        }
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        Loading employees...
                      </td>
                    </tr>
                  ) : employees.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          hasPerm(perms, PERMS.STORE_USER_MANAGE) ? 6 : 5
                        }
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        No employees found.
                      </td>
                    </tr>
                  ) : (
                    employees.map((employee) => {
                      const isOwner = employee.role_name === "owner";
                      const isUpdating =
                        updatingEmployeeId === employee.user_id;
                      const grants =
                        (
                          employee as Employee & {
                            location_grants?: EmployeeGrant[];
                          }
                        ).location_grants ?? [];

                      return (
                        <tr
                          key={employee.user_id}
                          className="hover:bg-slate-50"
                        >
                          <td className="px-4 py-3 font-bold text-slate-900">
                            {employee.full_name}
                          </td>

                          <td className="px-4 py-3 text-slate-600">
                            <div>{employee.username}</div>
                            <div className="text-xs text-slate-400">
                              {employee.phone || "No phone"}
                            </div>
                          </td>

                          <td className="px-4 py-3 capitalize">
                            {employee.role_name}
                          </td>

                          <td className="px-4 py-3 text-xs">
                            <div className="uppercase font-bold">
                              {employee.location_access_scope}
                            </div>
                            {employee.location_access_scope ===
                              "primary" &&
                              employee.primary_location_id && (
                                <div className="text-slate-500">
                                  {locations.find(
                                    (l) =>
                                      l.id ===
                                      employee.primary_location_id
                                  )?.name ??
                                    `#${employee.primary_location_id}`}
                                </div>
                              )}
                            {employee.location_access_scope ===
                              "selected" && (
                              <div className="text-slate-500">
                                {grants.length === 0
                                  ? "—"
                                  : grants
                                      .map((g) => {
                                        const loc = locations.find(
                                          (l) => l.id === g.location_id
                                        );
                                        return `${
                                          loc?.name ??
                                          `#${g.location_id}`
                                        } (${g.access_level})`;
                                      })
                                      .join(", ")}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-1 rounded text-xs font-bold ${
                                employee.is_active
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-red-100 text-red-700"
                              }`}
                            >
                              {employee.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>

                          {hasPerm(perms, PERMS.STORE_USER_MANAGE) && (
                            <td className="px-4 py-3">
                              <div className="flex justify-end gap-2">
                                {!isOwner && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openEmployeeEdit(employee)
                                      }
                                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100"
                                    >
                                      Edit
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResettingEmployee(employee);
                                        setResetPasswordVal("");
                                        setResetMustChange(true);
                                        setErr("");
                                        setMsg("");
                                      }}
                                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100"
                                    >
                                      Reset Password
                                    </button>

                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() =>
                                        void handleEmployeeStatus(employee)
                                      }
                                      className={`px-3 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50 ${
                                        employee.is_active
                                          ? "bg-red-50 text-red-700 hover:bg-red-100"
                                          : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                      }`}
                                    >
                                      {isUpdating
                                        ? "Updating..."
                                        : employee.is_active
                                          ? "Deactivate"
                                          : "Activate"}
                                    </button>
                                  </>
                                )}

                                {isOwner && (
                                  <span className="text-xs text-slate-400">
                                    Protected account
                                  </span>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-slate-500">
              Showing {employees.length} employee
              {employees.length === 1 ? "" : "s"}.
              {employeeStatus === "active"
                ? " Active employees only."
                : employeeStatus === "inactive"
                  ? " Inactive employees only."
                  : " Active and inactive employees."}
            </p>
          </div>
        )}

        {/* ================================================== */}
        {/* ROLES */}
        {/* ================================================== */}

        {tab === "roles" && canUsers && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <h2 className="font-bold text-slate-900">Company Roles</h2>

              {roles.map((role) => (
                <button
                  type="button"
                  key={role.role_id}
                  onClick={() => {
                    setEditingRole(role);
                    setRolePerms(role.permissions);
                  }}
                  className="w-full text-left p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer flex justify-between items-center"
                >
                  <div>
                    <div className="font-bold capitalize">
                      {role.role_name}{" "}
                      {role.is_system_role ? "(System)" : ""}
                    </div>

                    <div className="text-xs text-slate-500">
                      {role.permissions.length} permissions
                    </div>
                  </div>

                  <span className="text-xs text-blue-600 font-bold">
                    View / Edit →
                  </span>
                </button>
              ))}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              {!editingRole ? (
                <p className="text-sm text-slate-500">
                  Click a role to inspect or update its permissions.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex justify-between items-center gap-3">
                    <h3 className="font-bold capitalize">
                      {editingRole.role_name} Permissions
                    </h3>

                    {!editingRole.is_system_role &&
                      hasPerm(perms, PERMS.STORE_USER_MANAGE) && (
                        <button
                          type="button"
                          onClick={() => void handleSaveRolePermissions()}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold"
                        >
                          Save Permissions
                        </button>
                      )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-96 overflow-y-auto text-xs">
                    {ALL_STORE_PERMS.map((permission) => {
                      const checked = rolePerms.includes(permission);

                      return (
                        <label
                          key={permission}
                          className="flex items-center gap-2 p-1.5 rounded hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            disabled={editingRole.is_system_role}
                            checked={checked}
                            onChange={(e) =>
                              setRolePerms((prev) =>
                                e.target.checked
                                  ? [...prev, permission]
                                  : prev.filter(
                                      (value) => value !== permission
                                    )
                              )
                            }
                          />

                          <span className="font-mono">{permission}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================== */}
        {/* LOCATIONS */}
        {/* ================================================== */}

        {tab === "locations" && canGodowns && (
          <div className="space-y-4">
            {hasPerm(perms, PERMS.STORE_GODOWN_MANAGE) && (
              <>
                <form
                  onSubmit={handleCreateLocation}
                  className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-bold text-slate-900">
                      Add Godown / Location
                    </h2>
                    {canSettings && billingOverview && (
                      <button
                        type="button"
                        onClick={() => setTab("billing")}
                        className="text-xs font-bold text-blue-600 hover:underline"
                      >
                        Using {billingOverview.usage.locations} of{" "}
                        {billingOverview.limits.MaxLocations === -1
                          ? "∞"
                          : billingOverview.limits.MaxLocations}{" "}
                        godowns (₹500/mo each) → Manage slots
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-end gap-3">
                    <input
                      required
                      value={locName}
                      onChange={(e) => setLocName(e.target.value)}
                      placeholder="Godown Name *"
                      className="border rounded-lg px-3 py-2 text-sm w-44"
                    />
                    <input
                      required
                      value={locBranch}
                      onChange={(e) => setLocBranch(e.target.value)}
                      placeholder="Branch * (e.g. HQ)"
                      className="border rounded-lg px-3 py-2 text-sm w-36"
                    />
                    <input
                      required
                      value={locCode}
                      onChange={(e) => setLocCode(e.target.value)}
                      placeholder="Code * (e.g. 1002)"
                      className="border rounded-lg px-3 py-2 text-sm w-32"
                    />
                    <select
                      value={locType}
                      onChange={(e) =>
                        setLocType(
                          e.target.value as
                            | "godown"
                            | "factory"
                            | "office"
                            | "warehouse"
                        )
                      }
                      className="border rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="godown">godown</option>
                      <option value="factory">factory</option>
                      <option value="office">office</option>
                      <option value="warehouse">warehouse</option>
                    </select>
                    <input
                      value={locAddress}
                      onChange={(e) => setLocAddress(e.target.value)}
                      placeholder="Address"
                      className="border rounded-lg px-3 py-2 text-sm w-52"
                    />
                    <input
                      value={locCity}
                      onChange={(e) => setLocCity(e.target.value)}
                      placeholder="City"
                      className="border rounded-lg px-3 py-2 text-sm w-32"
                    />
                    <input
                      value={locState}
                      onChange={(e) => setLocState(e.target.value)}
                      placeholder="State"
                      className="border rounded-lg px-3 py-2 text-sm w-32"
                    />
                    <input
                      value={locPincode}
                      onChange={(e) => setLocPincode(e.target.value)}
                      placeholder="Pincode"
                      className="border rounded-lg px-3 py-2 text-sm w-28"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold"
                    >
                      + Add Godown
                    </button>
                  </div>
                </form>

                <BulkSetupPanel
                  title="Bulk Add Godowns / Locations"
                  description="Download Excel/CSV template, paste rows or upload file. Checks purchased godown slots (₹500/mo each) and sends errors/results to Notifications."
                  fileNamePrefix="mr-store-godowns"
                  columns={locationBulkColumns}
                  onSubmitCsv={(csv) => api.bulkImportLocations(csv)}
                  onPollJob={(id) => api.getBulkSetupJob(id)}
                  onCompleted={loadAll}
                />
              </>
            )}

            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["active", "Active"],
                  ["inactive", "Inactive"],
                  ["all", "All Locations"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setLocationStatus(value)}
                  className={`px-3 py-2 rounded-lg text-xs font-bold ${
                    locationStatus === value
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 p-4">
              {displayedLocations.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No locations found.
                </p>
              ) : (
                displayedLocations.map((location) => (
                  <div
                    key={location.id}
                    className="py-3 flex flex-wrap justify-between items-start gap-2 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900">
                          {location.name}
                        </span>
                        {location.is_default && (
                          <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-xs font-bold">
                            Default
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-bold ${
                            location.active
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {location.active ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <div className="text-xs font-mono text-slate-500 mt-0.5">
                        {location.branch_code}-{location.code} (
                        {location.type})
                      </div>
                      {(location.address ||
                        location.city ||
                        location.state ||
                        location.pincode) && (
                        <div className="text-xs text-slate-500 mt-0.5">
                          {[
                            location.address,
                            location.city,
                            location.state,
                            location.pincode,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </div>
                      )}
                    </div>

                    {hasPerm(perms, PERMS.STORE_GODOWN_MANAGE) && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openLocationEdit(location)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={togglingLocationId === location.id}
                          onClick={() =>
                            void handleToggleLocationActive(location)
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50 ${
                            location.active
                              ? "bg-red-50 text-red-700 hover:bg-red-100"
                              : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          {togglingLocationId === location.id
                            ? "Updating..."
                            : location.active
                              ? "Deactivate"
                              : "Activate"}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================================================== */}
        {/* SETTINGS */}
        {/* ================================================== */}

        {tab === "settings" && canSettings && settings && (
          <form
            onSubmit={handleUpdateSettings}
            className="bg-white p-6 rounded-2xl border border-slate-200 max-w-lg space-y-4"
          >
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Company Timezone
              </label>

              <input
                value={tz}
                onChange={(e) => setTz(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Default Large Issue Approval Qty Threshold
              </label>

              <input
                type="number"
                step="any"
                min="0"
                value={threshQty}
                onChange={(e) => setThreshQty(e.target.value)}
                placeholder="Leave blank for none"
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />

              <p className="text-xs text-slate-400 mt-1">
                Fallback when an item does not have its own Large Issue Limit
                set in Catalog.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Large Issue Approval Amount Threshold (₹)
              </label>

              <input
                type="number"
                step="any"
                value={threshAmt}
                onChange={(e) => setThreshAmt(e.target.value)}
                placeholder="Leave blank for none"
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            {hasPerm(perms, PERMS.STORE_SETTINGS_MANAGE) && (
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold"
              >
                Save Settings
              </button>
            )}
          </form>
        )}

        {/* ================================================== */}
        {/* PLAN & BILLING (₹500/Godown/Month) */}
        {/* ================================================== */}

        {tab === "billing" && canSettings && billingOverview && (
          <div className="space-y-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold uppercase text-slate-400">
                  Current Plan
                </div>
                <div className="text-xl font-extrabold text-slate-900 mt-0.5">
                  {billingOverview.limits.PlanName}
                  {billingOverview.subscription && (
                    <span className="ml-2 px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-xs uppercase font-bold">
                      {billingOverview.subscription.status}
                    </span>
                  )}
                </div>
                {billingOverview.subscription && (
                  <p className="text-xs text-slate-500 mt-1">
                    {billingOverview.subscription.location_quantity ?? 1} godown(s) •{" "}
                    Renews / expires on{" "}
                    {new Date(
                      billingOverview.subscription.period_end
                    ).toLocaleDateString()}{" "}
                    ({billingOverview.subscription.days_remaining} days left)
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
                <div>
                  Users: <strong>{billingOverview.usage.users}</strong> /{" "}
                  {billingOverview.limits.MaxUsers === -1
                    ? "∞"
                    : billingOverview.limits.MaxUsers}
                </div>
                <div>
                  Godowns:{" "}
                  <strong>{billingOverview.usage.locations}</strong> /{" "}
                  {billingOverview.limits.MaxLocations === -1
                    ? "∞"
                    : billingOverview.limits.MaxLocations}
                </div>
                <div>
                  Items: <strong>{billingOverview.usage.items}</strong> /{" "}
                  {billingOverview.limits.MaxItems === -1
                    ? "∞"
                    : billingOverview.limits.MaxItems}
                </div>
              </div>
            </div>

            {hasPerm(perms, PERMS.STORE_SETTINGS_MANAGE) && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-2">
                    {(["monthly", "yearly"] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setBillCycle(c)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold capitalize ${
                          billCycle === c
                            ? "bg-slate-900 text-white"
                            : "bg-white border border-slate-200 text-slate-700"
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <input
                    value={billCoupon}
                    onChange={(e) =>
                      setBillCoupon(e.target.value.toUpperCase())
                    }
                    placeholder="Promo Coupon (optional)"
                    className="border rounded-lg px-3 py-1.5 text-sm uppercase w-52 bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {billingOverview.plans.map((p) => {
                    const unitPrice =
                      billCycle === "yearly"
                        ? p.price_yearly_inr
                        : p.price_monthly_inr;
                    const isPerLocation =
                      p.pricing_model === "per_location" ||
                      p.max_locations === 1;
                    const minGodowns = Math.max(
                      1,
                      billingOverview.usage.locations || 1
                    );
                    const totalPrice = isPerLocation
                      ? unitPrice * billGodowns
                      : unitPrice;

                    return (
                      <div
                        key={p.code}
                        className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between space-y-4"
                      >
                        <div className="space-y-3">
                          <div className="flex justify-between items-center">
                            <span className="font-extrabold text-lg">
                              {p.name}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-xs font-bold">
                              ₹{unitPrice.toLocaleString("en-IN")}/godown/
                              {billCycle === "yearly" ? "yr" : "mo"}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            {p.description}
                          </p>

                          {isPerLocation && (
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-xs font-bold text-slate-700">
                                  Number of Godowns
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBillGodowns((g) =>
                                        Math.max(minGodowns, g - 1)
                                      )
                                    }
                                    disabled={billGodowns <= minGodowns}
                                    className="w-8 h-8 rounded-lg border border-slate-300 bg-white font-bold text-sm disabled:opacity-40"
                                  >
                                    -
                                  </button>
                                  <input
                                    type="number"
                                    min={minGodowns}
                                    value={billGodowns}
                                    onChange={(e) => {
                                      const v = Number(e.target.value);
                                      if (Number.isFinite(v)) {
                                        setBillGodowns(
                                          Math.max(minGodowns, Math.floor(v))
                                        );
                                      }
                                    }}
                                    className="w-16 text-center border border-slate-300 rounded-lg py-1 text-sm font-bold bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBillGodowns((g) => g + 1)
                                    }
                                    className="w-8 h-8 rounded-lg border border-slate-300 bg-white font-bold text-sm"
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                              <div className="text-xs text-slate-500">
                                ₹{unitPrice.toLocaleString("en-IN")} ×{" "}
                                {billGodowns} godown(s) • Minimum{" "}
                                {minGodowns} (currently active)
                              </div>
                            </div>
                          )}

                          <div className="text-2xl font-extrabold text-slate-900">
                            ₹{totalPrice.toLocaleString("en-IN")}
                            <span className="text-xs font-semibold text-slate-500 ml-1">
                              /{billCycle === "yearly" ? "yr" : "mo"}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={payingPlan !== null}
                          onClick={() =>
                            void handlePayPlan(
                              p.code,
                              isPerLocation ? billGodowns : 1
                            )
                          }
                          className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
                        >
                          {payingPlan === p.code
                            ? "Opening Razorpay..."
                            : `Pay ₹${totalPrice.toLocaleString("en-IN")} with Razorpay`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <div className="px-4 py-3 bg-slate-50 border-b text-xs font-extrabold uppercase text-slate-500">
                Invoices
              </div>
              {invoices.length === 0 ? (
                <p className="p-4 text-sm text-slate-500">
                  No invoices yet.
                </p>
              ) : (
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Invoice #</th>
                      <th className="px-4 py-2.5 text-left">Date</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                      <th className="px-4 py-2.5 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoices.map((inv) => (
                      <tr key={inv.invoice_id}>
                        <td className="px-4 py-2.5 font-mono text-xs font-bold">
                          {inv.invoice_number}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {new Date(inv.invoice_date).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold">
                          ₹{inv.total.toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-2.5 uppercase text-xs font-bold">
                          {inv.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Reset employee password modal */}

      {resettingEmployee && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleResetEmployeePassword}
            className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4"
          >
            <div>
              <h2 className="text-lg font-extrabold">
                Reset Employee Password
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {resettingEmployee.full_name} ({resettingEmployee.username})
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                New Temporary Password
              </label>
              <input
                type="password"
                required
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={resetMustChange}
                onChange={(e) => setResetMustChange(e.target.checked)}
              />
              Require password change on next login
            </label>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResettingEmployee(null)}
                className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resettingPwd}
                className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm disabled:opacity-50"
              >
                {resettingPwd ? "Resetting..." : "Reset Password"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit location modal */}

      {editingLocation && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleUpdateLocation}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-start gap-3">
              <div>
                <h2 className="text-lg font-extrabold">Edit Location</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingLocation.name} (
                  {editingLocation.branch_code}-
                  {editingLocation.code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLocation(null)}
                className="text-sm font-bold text-slate-500 hover:text-slate-900"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Godown Name *
                </label>
                <input
                  required
                  value={editLocName}
                  onChange={(e) => setEditLocName(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Branch *
                </label>
                <input
                  required
                  value={editLocBranch}
                  onChange={(e) => setEditLocBranch(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Code *
                </label>
                <input
                  required
                  value={editLocCode}
                  onChange={(e) => setEditLocCode(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Type
                </label>
                <select
                  value={editLocType}
                  onChange={(e) =>
                    setEditLocType(
                      e.target.value as
                        | "godown"
                        | "factory"
                        | "office"
                        | "warehouse"
                    )
                  }
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="godown">godown</option>
                  <option value="factory">factory</option>
                  <option value="office">office</option>
                  <option value="warehouse">warehouse</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Address
                </label>
                <input
                  value={editLocAddress}
                  onChange={(e) => setEditLocAddress(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  City
                </label>
                <input
                  value={editLocCity}
                  onChange={(e) => setEditLocCity(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  State
                </label>
                <input
                  value={editLocState}
                  onChange={(e) => setEditLocState(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Pincode
                </label>
                <input
                  value={editLocPincode}
                  onChange={(e) => setEditLocPincode(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingLocation(null)}
                className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingLocation}
                className="flex-1 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm disabled:opacity-50"
              >
                {savingLocation ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
