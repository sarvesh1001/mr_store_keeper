"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, KeyRound, Pencil, ShieldAlert, X } from "lucide-react";
import type {
  PlatformCompany,
  PlatformCompanyLimits,
  PlatformCompanyLocation,
  PlatformCompanyUser,
  PlatformDevice,
  PlatformInvoice,
  PlatformPayment,
  PlatformSubscription,
  UpdatePlatformCompanyUserRequest,
} from "@mr-store/shared-types";
import { PlatformShell } from "../../../../components/PlatformShell";
import { usePlatformAuth } from "../../../../context/PlatformAuthContext";

export default function PlatformCompanyDetailPage() {
  const { uuid } = useParams<{ uuid: string }>();
  const { api, actor } = usePlatformAuth();

  const [company, setCompany] = useState<PlatformCompany | null>(null);
  const [limits, setLimits] = useState<PlatformCompanyLimits | null>(null);
  const [sub, setSub] = useState<PlatformSubscription | null>(null);
  const [locations, setLocations] = useState<PlatformCompanyLocation[]>([]);
  const [users, setUsers] = useState<PlatformCompanyUser[]>([]);
  const [devices, setDevices] = useState<PlatformDevice[]>([]);
  const [invoices, setInvoices] = useState<PlatformInvoice[]>([]);
  const [payments, setPayments] = useState<PlatformPayment[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Edit user form state
  const [editingUser, setEditingUser] = useState<PlatformCompanyUser | null>(null);
  const [editUsername, setEditUsername] = useState("");
  const [editFullName, setEditFullName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [savingUser, setSavingUser] = useState(false);

  // Overrides form
  const [maxUsers, setMaxUsers] = useState("");
  const [maxLocs, setMaxLocs] = useState("");
  const [maxItems, setMaxItems] = useState("");
  const [overrideReason, setOverrideReason] = useState("manual adjustment");

  // Add location form
  const [locName, setLocName] = useState("");
  const [locBranch, setLocBranch] = useState("");
  const [locCode, setLocCode] = useState("");
  const [locCity, setLocCity] = useState("");

  // Invoice form (₹500/godown)
  const [invPlan, setInvPlan] = useState("store");
  const [invSubtotal, setInvSubtotal] = useState("500");

  const loadAll = useCallback(async () => {
    if (!actor || !uuid) return;
    setErr("");
    try {
      const [c, lim, locs, devs, usrs] = await Promise.all([
        api.getCompany(uuid),
        api.getCompanyLimits(uuid),
        api.listCompanyLocations(uuid),
        api.listCompanyDevices(uuid),
        api.listCompanyUsers(uuid),
      ]);
      setCompany(c);
      setLimits(lim);
      setLocations(locs);
      setDevices(devs);
      setUsers(usrs);
      api.getSubscription(uuid).then((s) => {
        setSub(s);
        const qty = s.location_quantity && s.location_quantity > 0 ? s.location_quantity : 1;
        setInvSubtotal(String(qty * 500));
      }).catch(() => setSub(null));
      api.listInvoices(uuid).then(setInvoices).catch(() => {});
      api.listPayments(uuid).then(setPayments).catch(() => {});
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load company");
    }
  }, [actor, api, uuid]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleStatus = async (to: string) => {
    const reason = prompt(`Reason for transitioning to "${to}":`, "platform admin update");
    if (reason === null) return;
    setErr("");
    setMsg("");
    try {
      await api.transitionCompanyStatus(uuid, to, reason);
      setMsg(`Company status changed to ${to}.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Status transition failed");
    }
  };

  const handleResetOwnerPassword = async () => {
    const newPass = prompt("Enter new password for company owner (min 8 chars):");
    if (!newPass) return;
    setErr("");
    setMsg("");
    try {
      await api.resetOwnerPassword(uuid, newPass, true);
      setMsg("Owner password reset! User must change password on next login.");
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Reset failed");
    }
  };

  const openEditUser = (u: PlatformCompanyUser) => {
    setEditingUser(u);
    setEditUsername(u.username);
    setEditFullName(u.full_name);
    setEditPhone(u.phone);
    setErr("");
    setMsg("");
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    setErr("");
    setMsg("");

    const trimmedUsername = editUsername.trim();
    const trimmedFullName = editFullName.trim();
    let normalizedPhone = editPhone.trim().replace(/\s+/g, "");
    if (/^[6-9]\d{9}$/.test(normalizedPhone)) {
      normalizedPhone = `+91${normalizedPhone}`;
    }

    const payload: UpdatePlatformCompanyUserRequest = {};
    if (trimmedUsername !== editingUser.username) {
      if (trimmedUsername.length < 3 || trimmedUsername.length > 100) {
        setErr("Username must be 3–100 characters.");
        return;
      }
      payload.username = trimmedUsername;
    }
    if (trimmedFullName !== editingUser.full_name) {
      if (trimmedFullName.length < 1 || trimmedFullName.length > 255) {
        setErr("Full name must be 1–255 characters.");
        return;
      }
      payload.full_name = trimmedFullName;
    }
    if (normalizedPhone !== editingUser.phone) {
      if (!/^\+91[6-9]\d{9}$/.test(normalizedPhone)) {
        setErr("Phone must be a valid India mobile in E.164 format (+91 followed by 10 digits starting 6–9).");
        return;
      }
      payload.phone = normalizedPhone;
    }

    if (Object.keys(payload).length === 0) {
      setEditingUser(null);
      return;
    }

    setSavingUser(true);
    try {
      await api.updateCompanyUser(uuid, editingUser.user_id, payload);
      setMsg(`Updated user "${trimmedUsername}".`);
      setEditingUser(null);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update user");
    } finally {
      setSavingUser(false);
    }
  };

  const handleRevokeDevice = async (deviceId: string) => {
    const reason = prompt("Reason for revoking device:", "lost or replaced phone");
    if (!reason) return;
    setErr("");
    try {
      await api.revokeDevice(deviceId, reason);
      setMsg(`Device ${deviceId} revoked.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Revoke failed");
    }
  };

  const handleSaveOverrides = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await api.updateCompanyLimits(uuid, {
        max_users_override: maxUsers ? Number(maxUsers) : undefined,
        max_locations_override: maxLocs ? Number(maxLocs) : undefined,
        max_items_override: maxItems ? Number(maxItems) : undefined,
        reason: overrideReason,
      });
      setMsg("Limit overrides saved.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update limits");
    }
  };

  const handleRecordPayment = async (inv: PlatformInvoice) => {
    const ref = prompt(`Enter payment reference/UTR for ${inv.invoice_number} (₹${inv.total}):`, "UPI-MANUAL");
    if (!ref) return;
    setErr("");
    try {
      await api.recordManualPayment(uuid, {
        invoice_id: inv.invoice_id,
        amount: inv.total,
        method: "upi",
        reference_number: ref,
        notes: "Recorded via Platform Console",
        renew_subscription: true,
      });
      setMsg(`Payment recorded & subscription renewed for ${inv.invoice_number}.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Payment failed");
    }
  };

  return (
    <PlatformShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/platform" className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">{company?.name ?? "Loading..."}</h1>
              <div className="text-xs text-slate-500 font-mono">
                {company?.slug} • {company?.company_uuid}
              </div>
            </div>
          </div>

          {company && (
            <div className="flex flex-wrap gap-2">
              {company.status !== "active" && company.status !== "closed" && (
                <button onClick={() => handleStatus("active")} className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                  Activate
                </button>
              )}
              {(company.status === "trial" || company.status === "active") && (
                <button onClick={() => handleStatus("suspended")} className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">
                  Suspend
                </button>
              )}
              {company.status !== "closed" && (
                <button onClick={() => handleStatus("closed")} className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold">
                  Close Permanently
                </button>
              )}
              <button onClick={handleResetOwnerPassword} className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> Reset Owner Password
              </button>
            </div>
          )}
        </div>

        {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">{err}</div>}

        {/* Subscription & Limits Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-slate-900">Subscription & Plan</h2>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold uppercase">
                {sub?.plan_code ?? company?.plan} • {sub?.status ?? company?.status}
              </span>
            </div>
            {sub && (
              <div className="text-xs text-slate-600 space-y-1">
                <div>
                  Cycle: <strong>{sub.billing_cycle}</strong> • Godowns:{" "}
                  <strong>{sub.location_quantity ?? company?.purchased_locations ?? 1}</strong> • Price Locked:{" "}
                  <strong>₹{sub.price_locked_in}</strong>
                  {sub.unit_price_locked_in ? ` (₹${sub.unit_price_locked_in}/godown)` : ""}
                </div>
                <div>Period: {new Date(sub.period_start).toLocaleDateString()} → {new Date(sub.period_end).toLocaleDateString()}</div>
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={async () => {
                  setErr("");
                  setMsg("");
                  try {
                    await api.renewSubscription(uuid);
                    setMsg("Subscription renewed.");
                    await loadAll();
                  } catch (e: unknown) {
                    setErr(e instanceof Error ? e.message : "Renew failed");
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
              >
                Renew Now
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-bold text-slate-900">Limits & Live Usage (-1 = Unlimited)</h2>
            {limits && (
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-slate-50">
                  <div className="text-xs text-slate-500">Users</div>
                  <div className="text-lg font-extrabold">{limits.usage.users} / {limits.max_users === -1 ? "∞" : limits.max_users}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50">
                  <div className="text-xs text-slate-500">Godowns</div>
                  <div className="text-lg font-extrabold">{limits.usage.locations} / {limits.max_locations === -1 ? "∞" : limits.max_locations}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50">
                  <div className="text-xs text-slate-500">Items</div>
                  <div className="text-lg font-extrabold">{limits.usage.items} / {limits.max_items === -1 ? "∞" : limits.max_items}</div>
                </div>
              </div>
            )}
            <form onSubmit={handleSaveOverrides} className="flex flex-wrap gap-2 items-end">
              <input type="number" placeholder="Max Users" value={maxUsers} onChange={(e) => setMaxUsers(e.target.value)} className="w-24 border rounded-lg px-2 py-1.5 text-xs" />
              <input type="number" placeholder="Max Godowns" value={maxLocs} onChange={(e) => setMaxLocs(e.target.value)} className="w-28 border rounded-lg px-2 py-1.5 text-xs" />
              <input type="number" placeholder="Max Items" value={maxItems} onChange={(e) => setMaxItems(e.target.value)} className="w-24 border rounded-lg px-2 py-1.5 text-xs" />
              <input placeholder="Reason" value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} className="flex-1 min-w-[120px] border rounded-lg px-2 py-1.5 text-xs" />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold">Apply Override</button>
            </form>
          </div>
        </div>

        {/* Users & Owner */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900">Users & Owner ({users.length})</h2>
            <span className="text-xs text-slate-500">
              Username and phone are globally unique; changing either revokes active sessions.
            </span>
          </div>

          {editingUser && (
            <form onSubmit={handleUpdateUser} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-800">
                  Editing {editingUser.full_name} ({editingUser.role_name})
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="p-1 rounded-lg text-slate-500 hover:bg-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Username</label>
                  <input
                    required
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    placeholder="username"
                    className="w-full border rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Name</label>
                  <input
                    required
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full border rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Phone (+91 E.164)
                  </label>
                  <input
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full border rounded-lg px-2.5 py-1.5 text-xs bg-white font-mono"
                  />
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Include +91 (10-digit numbers starting 6–9 auto-prepend +91)
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingUser ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100 text-sm">
            {users.length === 0 ? (
              <p className="text-slate-500 text-sm">No users found.</p>
            ) : (
              users.map((u) => (
                <div key={u.user_id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">{u.full_name}</span>
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-bold uppercase">
                        {u.role_name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                          u.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {u.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      @{u.username} • {u.phone || "—"}
                      {u.last_login ? ` • Last login: ${new Date(u.last_login).toLocaleString()}` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditUser(u)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Locations & Bound Devices */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-bold text-slate-900">Godowns / Locations ({locations.length})</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErr("");
                try {
                  await api.createCompanyLocation(uuid, {
                    name: locName,
                    branch_code: locBranch.toUpperCase(),
                    code: locCode.toUpperCase(),
                    type: "godown",
                    city: locCity || undefined,
                  });
                  setLocName("");
                  setLocBranch("");
                  setLocCode("");
                  setLocCity("");
                  setMsg("Location added.");
                  await loadAll();
                } catch (e: unknown) {
                  setErr(e instanceof Error ? e.message : "Failed to add location");
                }
              }}
              className="flex flex-wrap gap-2"
            >
              <input required value={locName} onChange={(e) => setLocName(e.target.value)} placeholder="Name" className="border rounded-lg px-2.5 py-1.5 text-xs flex-1" />
              <input required value={locBranch} onChange={(e) => setLocBranch(e.target.value)} placeholder="Branch" className="border rounded-lg px-2.5 py-1.5 text-xs w-20" />
              <input required value={locCode} onChange={(e) => setLocCode(e.target.value)} placeholder="Code" className="border rounded-lg px-2.5 py-1.5 text-xs w-20" />
              <input value={locCity} onChange={(e) => setLocCity(e.target.value)} placeholder="City" className="border rounded-lg px-2.5 py-1.5 text-xs w-24" />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">+ Add</button>
            </form>
            <div className="divide-y divide-slate-100 text-sm">
              {locations.map((l) => (
                <div key={l.id} className="py-2 flex justify-between">
                  <div>
                    <span className="font-bold">{l.name}</span>{" "}
                    <span className="text-xs text-slate-500 font-mono">({l.branch_code}-{l.code})</span>
                  </div>
                  <span className="text-xs text-slate-500">{l.city ?? l.type}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-bold text-slate-900">Bound Devices ({devices.length})</h2>
            <div className="divide-y divide-slate-100 text-xs">
              {devices.length === 0 ? (
                <p className="text-slate-500 text-sm">No devices bound yet.</p>
              ) : (
                devices.map((d) => (
                  <div key={d.id} className="py-2.5 flex justify-between items-center gap-2">
                    <div>
                      <div className="font-bold text-slate-800">{d.device_name || d.id} ({d.platform})</div>
                      <div className="text-slate-500">Last seen: {new Date(d.last_seen_at).toLocaleString()}</div>
                    </div>
                    {d.revoked_at ? (
                      <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 font-bold">REVOKED</span>
                    ) : (
                      <button
                        onClick={() => handleRevokeDevice(d.id)}
                        className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold flex items-center gap-1 hover:bg-red-100"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" /> Revoke
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Invoices & Manual Payments */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900">GST Invoices & Payments</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErr("");
                try {
                  await api.createInvoice(uuid, {
                    plan_code: invPlan,
                    billing_cycle: "monthly",
                    description: `Store Monthly Subscription (₹${invSubtotal})`,
                    subtotal: Number(invSubtotal),
                    tax_rate: 18,
                    tax_type: "cgst_sgst",
                    due_days: 7,
                    issue_now: true,
                  });
                  setMsg("Invoice issued.");
                  await loadAll();
                } catch (e: unknown) {
                  setErr(e instanceof Error ? e.message : "Invoice failed");
                }
              }}
              className="flex flex-wrap gap-2 items-center"
            >
              <select value={invPlan} onChange={(e) => setInvPlan(e.target.value)} className="border rounded-lg px-2.5 py-1.5 text-xs">
                <option value="store">Store (₹500 / godown)</option>
              </select>
              <input type="number" value={invSubtotal} onChange={(e) => setInvSubtotal(e.target.value)} className="w-24 border rounded-lg px-2.5 py-1.5 text-xs" />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold">+ Issue Invoice</button>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50 border-b uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left">Invoice #</th>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-right">Total (₹)</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.invoice_id}>
                    <td className="px-3 py-2 font-bold">{inv.invoice_number}</td>
                    <td className="px-3 py-2 text-slate-500">{new Date(inv.invoice_date).toLocaleDateString()}</td>
                    <td className="px-3 py-2 text-right font-bold">₹{inv.total}</td>
                    <td className="px-3 py-2 uppercase font-bold">{inv.status}</td>
                    <td className="px-3 py-2 text-right">
                      {inv.status === "open" && (
                        <button onClick={() => handleRecordPayment(inv)} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold">
                          Record UPI / Paid
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {payments.length > 0 && (
            <div className="pt-2 border-t text-xs text-slate-600">
              <strong>Recent Payments:</strong>{" "}
              {payments.map((p) => `₹${p.amount} (${p.method ?? "manual"} • ${p.status})`).join(" | ")}
            </div>
          )}
        </div>
      </div>
    </PlatformShell>
  );
}
