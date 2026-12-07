"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { hasPerm } from "@mr-store/permissions";
import { PLATFORM_PERMS, type PlatformCompany } from "@mr-store/shared-types";
import { PlatformShell } from "../../components/PlatformShell";
import { usePlatformAuth } from "../../context/PlatformAuthContext";

export default function PlatformCompaniesPage() {
  const { api, actor } = usePlatformAuth();
  const [companies, setCompanies] = useState<PlatformCompany[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Create Company Wizard state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [plan, setPlan] = useState<"store">("store");
  const [trialDays, setTrialDays] = useState("30");
  const [gstin, setGstin] = useState("");
  const [ownerUsername, setOwnerUsername] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [ownerPass, setOwnerPass] = useState("");
  const [locName, setLocName] = useState("Main Godown");
  const [locBranch, setLocBranch] = useState("HQ");
  const [locCode, setLocCode] = useState("1001");
  const [locCity, setLocCity] = useState("");

  const loadCompanies = useCallback(async () => {
    if (!actor) return;
    setErr("");
    try {
      const res = await api.listCompanies({
        search: search || undefined,
        status: statusFilter || undefined,
        plan: planFilter || undefined,
        limit: 50,
        offset: 0,
      });
      setCompanies(res.items);
      setTotal(res.total);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load companies");
    }
  }, [actor, api, planFilter, search, statusFilter]);

  useEffect(() => {
    void loadCompanies();
  }, [loadCompanies]);

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      const created = await api.createCompany({
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        plan,
        trial_days: Number(trialDays) || 30,
        gstin: gstin.trim() || undefined,
        contact_name: ownerName.trim(),
        contact_phone: ownerPhone.trim(),
        owner: {
          username: ownerUsername.trim(),
          full_name: ownerName.trim(),
          phone: ownerPhone.trim(),
          password: ownerPass,
        },
        default_location: {
          name: locName.trim(),
          branch_code: locBranch.trim().toUpperCase(),
          code: locCode.trim().toUpperCase(),
          type: "godown",
          city: locCity.trim() || undefined,
        },
      });
      setMsg(`Company "${created.name}" created! Owner "${ownerUsername}" can now log in at /login.`);
      setShowCreate(false);
      setName("");
      setSlug("");
      setOwnerUsername("");
      setOwnerName("");
      setOwnerPhone("");
      setOwnerPass("");
      await loadCompanies();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create company");
    }
  };

  return (
    <PlatformShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Factories & Companies ({total})</h1>
            <p className="text-sm text-slate-500">Onboard factories, manage trial/active status, godown limits, and devices</p>
          </div>
          {hasPerm(actor?.permissions, PLATFORM_PERMS.COMPANY_CREATE) && (
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
            >
              <Plus className="w-4 h-4" /> Create Company
            </button>
          )}
        </div>

        {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">{err}</div>}

        {/* Filters */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or slug..."
              className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm">
            <option value="">All Statuses</option>
            <option value="trial">Trial</option>
            <option value="active">Active</option>
            <option value="past_due">Past Due</option>
            <option value="suspended">Suspended</option>
            <option value="expired">Expired</option>
            <option value="closed">Closed</option>
          </select>
          <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)} className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm">
            <option value="">All Plans</option>
            <option value="store">Store (₹500/godown)</option>
          </select>
        </div>

        {/* Companies Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Company</th>
                <th className="px-4 py-3 text-left">Plan</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Users / Locs</th>
                <th className="px-4 py-3 text-left">Period End</th>
                <th className="px-4 py-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {companies.map((c) => (
                <tr key={c.company_uuid} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500 font-mono">{c.slug}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-xs uppercase">{c.plan}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-bold uppercase ${
                        c.status === "active"
                          ? "bg-emerald-100 text-emerald-700"
                          : c.status === "trial"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-red-100 text-red-700"
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {c.user_count} users • {c.location_count} locs
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {c.current_period_end ? new Date(c.current_period_end).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/platform/companies/${c.company_uuid}`}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                    >
                      Open →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Company Wizard Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <form onSubmit={handleCreateCompany} className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 my-8">
            <h2 className="text-xl font-extrabold text-slate-900">Create New Factory / Company</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Company Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!slug) {
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
                    }
                  }}
                  placeholder="Yamuna Steels Pvt Ltd"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Slug (unique)</label>
                <input required value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="yamuna-steels" className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Plan</label>
                <select value={plan} onChange={(e) => setPlan(e.target.value as "store")} className="w-full border rounded-lg px-3 py-2 text-sm">
                  <option value="store">Store (₹500/mo per godown • Unlimited users & items)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Trial Days & GSTIN (optional)</label>
                <div className="flex gap-2">
                  <input type="number" value={trialDays} onChange={(e) => setTrialDays(e.target.value)} className="w-20 border rounded-lg px-2 py-2 text-sm" />
                  <input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="GSTIN" className="flex-1 border rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>
            </div>

            <div className="border-t pt-3">
              <div className="text-xs font-extrabold uppercase text-indigo-600 mb-2">Owner Account (Logs in at /login & Mobile)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required value={ownerUsername} onChange={(e) => setOwnerUsername(e.target.value)} placeholder="Owner Username (e.g. yamuna_owner)" className="border rounded-lg px-3 py-2 text-sm" />
                <input required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Owner Full Name" className="border rounded-lg px-3 py-2 text-sm" />
                <input required value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} placeholder="Owner Phone (+9198...)" className="border rounded-lg px-3 py-2 text-sm" />
                <input required type="password" value={ownerPass} onChange={(e) => setOwnerPass(e.target.value)} placeholder="Owner Password (e.g. Owner@1234)" className="border rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>

            <div className="border-t pt-3">
              <div className="text-xs font-extrabold uppercase text-indigo-600 mb-2">Default Godown / Location</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <input required value={locName} onChange={(e) => setLocName(e.target.value)} placeholder="Store Name" className="col-span-2 border rounded-lg px-3 py-2 text-sm" />
                <input required value={locBranch} onChange={(e) => setLocBranch(e.target.value)} placeholder="Branch (HQ)" className="border rounded-lg px-3 py-2 text-sm" />
                <input required value={locCode} onChange={(e) => setLocCode(e.target.value)} placeholder="Code (1001)" className="border rounded-lg px-3 py-2 text-sm" />
                <input value={locCity} onChange={(e) => setLocCity(e.target.value)} placeholder="City (optional)" className="col-span-2 border rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>

            <div className="flex gap-2 pt-3">
              <button type="button" onClick={() => setShowCreate(false)} className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-sm">
                Cancel
              </button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm">
                Create Factory & Owner
              </button>
            </div>
          </form>
        </div>
      )}
    </PlatformShell>
  );
}
