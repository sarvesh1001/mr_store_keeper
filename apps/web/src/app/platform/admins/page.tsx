
"use client";

import React, { useCallback, useEffect, useState } from "react";
import { hasPerm } from "@mr-store/permissions";
import {
  PLATFORM_PERMS,
  type PlatformAdmin,
  type PlatformAdminRole,
} from "@mr-store/shared-types";
import { PlatformShell } from "../../../components/PlatformShell";
import { usePlatformAuth } from "../../../context/PlatformAuthContext";

type StatusFilter = "all" | "active" | "inactive";

export default function PlatformAdminsPage() {
  const { api, actor } = usePlatformAuth();

  // Admin list and roles
  const [admins, setAdmins] = useState<PlatformAdmin[]>([]);
  const [roles, setRoles] = useState<PlatformAdminRole[]>([]);

  // Create admin form
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");  const [roleFilter, setRoleFilter] = useState("");

  // UI states
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [updatingAdminId, setUpdatingAdminId] = useState<string | null>(null);

  const canManageAdmins = hasPerm(
    actor?.permissions,
    PLATFORM_PERMS.ADMIN_USER_MANAGE
  );

  const canViewAdmins = hasPerm(
    actor?.permissions,
    PLATFORM_PERMS.ADMIN_USER_VIEW
  );

  const loadAll = useCallback(async () => {
    if (!actor) return;

    setLoading(true);
    setErr("");

    try {
      const [adminResponse, roleResponse] = await Promise.all([
        api.listAdmins({
          search: search.trim() || undefined,
          limit: 100,
          offset: 0,
          is_active:
            statusFilter === "all"
              ? undefined
              : statusFilter === "active",
          role_id: roleFilter || undefined,
        }),
        api.listAdminRoles(),
      ]);

      setAdmins(adminResponse.items ?? []);
      setRoles(roleResponse ?? []);
    } catch (e: unknown) {
      setErr(
        e instanceof Error ? e.message : "Failed to load platform admins"
      );
    } finally {
      setLoading(false);
    }
  }, [actor, api, search, statusFilter, roleFilter]);

  // Load initially and whenever filters change.
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadAll();
    }, search.trim() ? 350 : 0);

    return () => window.clearTimeout(timeout);
  }, [loadAll]);

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("active");
    setRoleFilter("");
    setMsg("");
    setErr("");
  };

  const handleCreateAdmin = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    setErr("");
    setMsg("");

    if (!canManageAdmins) {
      setErr("You do not have permission to create platform admins.");
      return;
    }

    if (!roleId) {
      setErr("Please select an admin role.");
      return;
    }

    setCreating(true);

    try {
      await api.createAdmin({
        username: username.trim(),
        full_name: fullName.trim(),
        phone: phone.trim(),
        password,
        admin_role_id: roleId,
      });

      setUsername("");
      setFullName("");
      setPhone("");
      setPassword("");
      setRoleId("");

      setMsg("Platform admin created successfully.");

      await loadAll();
    } catch (e: unknown) {
      setErr(
        e instanceof Error ? e.message : "Failed to create platform admin"
      );
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (admin: PlatformAdmin) => {
    if (!canManageAdmins) {
      setErr("You do not have permission to manage platform admins.");
      return;
    }

    // Never expose a status action for super admins.
    if (admin.role.name === "super_admin") {
      setErr("Super admin accounts cannot be modified here.");
      return;
    }

    const nextStatus = !admin.is_active;
    const action = nextStatus ? "activate" : "deactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${admin.full_name} (${admin.username})?`
    );

    if (!confirmed) return;

    setErr("");
    setMsg("");
    setUpdatingAdminId(admin.id);

    try {
      await api.updateAdmin(admin.id, {
        is_active: nextStatus,
      });

      setMsg(
        `${admin.full_name} has been ${
          nextStatus ? "activated" : "deactivated"
        } successfully.`
      );

      await loadAll();
    } catch (e: unknown) {
      setErr(
        e instanceof Error
          ? e.message
          : `Failed to ${action} platform admin`
      );
    } finally {
      setUpdatingAdminId(null);
    }
  };

  if (actor && !canViewAdmins) {
    return (
      <PlatformShell>
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-semibold text-red-700">
          You do not have permission to view platform administrators.
        </div>
      </PlatformShell>
    );
  }

  return (
    <PlatformShell>
      <div className="space-y-5">
        {/* Page heading */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Platform Admins & Roles
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage platform administrator accounts, access and roles.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>

        {/* Success message */}
        {msg && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"
          >
            {msg}
          </div>
        )}

        {/* Error message */}
        {err && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700"
          >
            {err}
          </div>
        )}

        {/* Create admin */}
        {canManageAdmins && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-4">
              <h2 className="font-bold text-slate-900">
                Create Platform Admin
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Create a new administrator and assign a platform role.
              </p>
            </div>

            <form
              onSubmit={handleCreateAdmin}
              className="flex flex-wrap items-end gap-3"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Username
                </label>
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username"
                  className="w-36 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Full Name
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name"
                  className="w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Phone
                </label>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+9198..."
                  className="w-36 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Password
                </label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-36 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Role
                </label>
                <select
                  required
                  value={roleId}
                  onChange={(e) => setRoleId(e.target.value)}
                  className="min-w-36 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="">Select Role...</option>
                  {roles
                    .filter((r) => r.name !== "super_admin")
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {creating ? "Creating..." : "+ Add Admin"}
              </button>
            </form>
          </section>
        )}

        {/* Filters */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900">
              Search & Filters
            </h2>

            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              Clear filters
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {/* Search */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Search administrators
              </label>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or username..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            {/* Status */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Account Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as StatusFilter)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
              >
                <option value="all">All Accounts</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
            </div>

            {/* Role */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Admin Role
              </label>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
              >
                <option value="">All Roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Admin list */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <div>
              <h2 className="font-bold text-slate-900">
                Administrators
              </h2>
              <p className="text-xs text-slate-500">
                {loading
                  ? "Loading administrators..."
                  : `${admins.length} administrator(s) displayed`}
              </p>
            </div>

            {statusFilter !== "all" && (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {statusFilter === "active" ? "Active accounts" : "Inactive accounts"}
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">Username / Phone</th>
                  <th className="px-4 py-3 text-left">Role</th>
                  <th className="px-4 py-3 text-left">Created</th>
                  <th className="px-4 py-3 text-right">Status</th>
                  {canManageAdmins && (
                    <th className="px-4 py-3 text-right">Action</th>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading && admins.length === 0 && (
                  <tr>
                    <td
                      colSpan={canManageAdmins ? 6 : 5}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      Loading administrators...
                    </td>
                  </tr>
                )}

                {!loading && admins.length === 0 && (
                  <tr>
                    <td
                      colSpan={canManageAdmins ? 6 : 5}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      No administrators found matching your filters.
                    </td>
                  </tr>
                )}

                {admins.map((admin) => {
                  const isSuperAdmin = admin.role.name === "super_admin";
                  const isUpdating = updatingAdminId === admin.id;

                  return (
                    <tr
                      key={admin.id}
                      className="transition-colors hover:bg-slate-50"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                        {admin.full_name}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        <div>{admin.username}</div>
                        <div className="text-xs text-slate-400">
                          {admin.phone ?? "—"}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold capitalize text-slate-700">
                          {admin.role.name.replaceAll("_", " ")}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                        {admin.created_at
                          ? new Date(admin.created_at).toLocaleDateString()
                          : "—"}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
                            admin.is_active
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {admin.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>

                      {canManageAdmins && (
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {isSuperAdmin ? (
                            <span className="text-xs font-semibold text-slate-400">
                              Protected
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleToggleStatus(admin)}
                              disabled={isUpdating || updatingAdminId !== null}
                              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                admin.is_active
                                  ? "bg-red-50 text-red-700 hover:bg-red-100"
                                  : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              }`}
                            >
                              {isUpdating
                                ? "Updating..."
                                : admin.is_active
                                  ? "Deactivate"
                                  : "Activate"}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-400">
            Showing up to 100 administrators. Use search and filters to narrow
            the results.
          </div>
        </section>
      </div>
    </PlatformShell>
  );
}
