
"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { AuditLogRow } from "@mr-store/shared-types";
import { PlatformShell } from "../../../components/PlatformShell";
import { usePlatformAuth } from "../../../context/PlatformAuthContext";

export default function PlatformAuditPage() {
  const { api, actor } = usePlatformAuth();

  const [rows, setRows] = useState<AuditLogRow[]>([]);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const loadAll = useCallback(async () => {
    if (!actor) return;

    setErr("");
    setLoading(true);

    try {
      const res = await api.listAuditLogs({
        search: search.trim() || undefined,
        action: actionFilter.trim() || undefined,
        entity_type: entityFilter.trim() || undefined,
        limit: 50,
        offset: 0,
      });

      const data = Array.isArray(res) ? res : (res.items ?? []);
      setRows(data);
      setExpandedId(null);
    } catch (e: unknown) {
      setErr(
        e instanceof Error ? e.message : "Failed to load audit log",
      );
    } finally {
      setLoading(false);
    }
  }, [actor, api, search, actionFilter, entityFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const formatJSON = (value: unknown) => {
    if (value == null) return "No data available";
    return JSON.stringify(value, null, 2);
  };

  const toggleDetails = (id: number) => {
    setExpandedId((current) => (current === id ? null : id));
  };

  return (
    <PlatformShell>
      <div className="space-y-5">
        {/* Page header */}
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Platform Audit Log
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Search and review platform and company activity, including
            before and after changes.
          </p>
        </div>

        {/* Error */}
        {err && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
            {err}
          </div>
        )}

        {/* Filters */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void loadAll();
            }}
            placeholder="Search action, entity, ID, company, user, device, IP..."
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-200"
          />

          <div className="flex flex-wrap gap-3">
            <input
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void loadAll();
              }}
              placeholder="Action (e.g. company)"
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-indigo-200"
            />

            <input
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void loadAll();
              }}
              placeholder="Entity Type (e.g. company)"
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-indigo-200"
            />

            <button
              onClick={() => void loadAll()}
              disabled={loading}
              className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-sm font-bold disabled:opacity-50"
            >
              {loading ? "Loading..." : "Refresh"}
            </button>

            <button
              onClick={() => {
                setSearch("");
                setActionFilter("");
                setEntityFilter("");
                setExpandedId(null);
              }}
              className="px-4 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
            >
              Clear filters
            </button>
          </div>
        </div>

        {/* Record count */}
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>{rows.length} records displayed</span>
          <span>Latest records first · Maximum 50 per request</span>
        </div>

        {/* Audit table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3 text-left">ID</th>
                <th className="px-3 py-3 text-left">Time</th>
                <th className="px-3 py-3 text-left">Action</th>
                <th className="px-3 py-3 text-left">Entity</th>
                <th className="px-3 py-3 text-left">Company</th>
                <th className="px-3 py-3 text-left">IP</th>
                <th className="px-3 py-3 text-left">Details</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const expanded = expandedId === r.id;

                return (
                  <React.Fragment key={r.id}>
                    <tr className={expanded ? "bg-indigo-50/40" : "hover:bg-slate-50"}>
                      <td className="px-3 py-3 font-mono text-slate-600">
                        {r.id}
                      </td>

                      <td className="px-3 py-3 text-slate-500 whitespace-nowrap">
                        {new Date(r.created_at).toLocaleString()}
                      </td>

                      <td className="px-3 py-3 font-bold text-indigo-700">
                        {r.action}
                      </td>

                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-800">
                          {r.entity_type}
                        </div>
                        {r.entity_id && (
                          <div className="font-mono text-slate-400 mt-1">
                            {r.entity_id}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3">
                        {r.company_id ?? "Platform"}
                      </td>

                      <td className="px-3 py-3 font-mono text-slate-500">
                        {r.ip_address ?? "—"}
                      </td>

                      <td className="px-3 py-3">
                        <button
                          onClick={() => toggleDetails(r.id)}
                          className="px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-700 font-bold hover:bg-indigo-50 whitespace-nowrap"
                        >
                          {expanded ? "Hide details ▲" : "View details ▼"}
                        </button>
                      </td>
                    </tr>

                    {/* Expanded audit details */}
                    {expanded && (
                      <tr>
                        <td colSpan={7} className="p-4 bg-slate-50">
                          <div className="space-y-4">
                            {/* Actor and device information */}
                            <div className="bg-white border border-slate-200 rounded-xl p-4">
                              <h3 className="font-bold text-sm text-slate-800 mb-3">
                                Actor and Request Information
                              </h3>

                              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                <DetailField
                                  label="Platform Admin ID"
                                  value={r.platform_admin_id}
                                />

                                <DetailField
                                  label="Company User ID"
                                  value={r.company_user_id}
                                />

                                <DetailField
                                  label="Device ID"
                                  value={r.device_id}
                                />

                                <DetailField
                                  label="IP Address"
                                  value={r.ip_address}
                                />

                                <DetailField
                                  label="Entity ID"
                                  value={r.entity_id}
                                />

                                <DetailField
                                  label="Created At"
                                  value={new Date(r.created_at).toLocaleString()}
                                />
                              </div>

                              <div className="mt-4">
                                <DetailField
                                  label="User Agent"
                                  value={r.user_agent}
                                />
                              </div>
                            </div>

                            {/* Before and after JSON */}
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                                <div className="px-4 py-3 border-b border-slate-200 bg-slate-100">
                                  <h3 className="font-bold text-sm text-slate-800">
                                    Before JSON
                                  </h3>
                                  <p className="text-xs text-slate-500 mt-1">
                                    Previous state before this operation
                                  </p>
                                </div>

                                <pre className="p-4 text-xs text-slate-700 overflow-x-auto whitespace-pre-wrap break-words max-h-[500px] overflow-y-auto">
                                  {formatJSON(r.before_json)}
                                </pre>
                              </div>

                              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                                <div className="px-4 py-3 border-b border-slate-200 bg-slate-100">
                                  <h3 className="font-bold text-sm text-slate-800">
                                    After JSON
                                  </h3>
                                  <p className="text-xs text-slate-500 mt-1">
                                    New state after this operation
                                  </p>
                                </div>

                                <pre className="p-4 text-xs text-slate-700 overflow-x-auto whitespace-pre-wrap break-words max-h-[500px] overflow-y-auto">
                                  {formatJSON(r.after_json)}
                                </pre>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}

              {!loading && rows.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-10 text-center text-slate-500"
                  >
                    No audit records found.
                  </td>
                </tr>
              )}

              {loading && rows.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-10 text-center text-slate-500"
                  >
                    Loading audit records...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PlatformShell>
  );
}

function DetailField({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">
        {label}
      </div>
      <div className="text-xs text-slate-700 font-mono break-all">
        {value ?? "—"}
      </div>
    </div>
  );
}
