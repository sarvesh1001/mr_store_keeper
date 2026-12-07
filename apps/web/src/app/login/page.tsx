"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import type { CompanyChoice } from "@mr-store/shared-types";
import { generateUUID } from "@mr-store/api-client";
import { useWebAuth } from "../../context/WebAuthContext";

export default function LoginPage() {
  const { api, completeLogin, locale, toggleLocale } = useWebAuth();
  const router = useRouter();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectionToken, setSelectionToken] = useState<string | null>(null);
  const [companies, setCompanies] = useState<CompanyChoice[]>([]);

  // Supports both nested and flat authentication responses.
  type AuthResponse = {
    tokens?: {
      access_token?: string;
      refresh_token?: string;
    };
    access_token?: string;
    refresh_token?: string;
    actor?: Parameters<typeof completeLogin>[2];
    requires_company_selection?: boolean;
    selection_token?: string;
    companies?: CompanyChoice[];
  };

  const handleAuthSuccess = async (result: unknown): Promise<boolean> => {
    const res = result as AuthResponse;

    const accessToken =
      res.tokens?.access_token ?? res.access_token;

    const refreshToken =
      res.tokens?.refresh_token ?? res.refresh_token;

    if (!accessToken || !refreshToken || !res.actor) {
      console.error("[AUTH] Incomplete authentication response", {
        hasTokens: !!res.tokens,
        hasAccessToken: !!accessToken,
        hasRefreshToken: !!refreshToken,
        hasActor: !!res.actor,
      });

      return false;
    }

    await completeLogin(accessToken, refreshToken, res.actor);

    console.log("[AUTH] Login completed successfully");

    router.replace("/");
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      const deviceId =
        window.localStorage.getItem("mrstore_web_device_id") ||
        `web-${generateUUID()}`;

      window.localStorage.setItem(
        "mrstore_web_device_id",
        deviceId
      );

      console.log("[LOGIN] Sending login request");

      const result = await api.login({
        identifier: identifier.trim(),
        password,
        actor_type: "company_user",
        device: {
          device_id: deviceId,
          platform: "web",
          device_name: "Web Browser",
        },
      });

      console.log("[LOGIN] Response received");

      const res = result as unknown as AuthResponse;

      if (
        res.requires_company_selection &&
        res.selection_token &&
        res.companies
      ) {
        setSelectionToken(res.selection_token);
        setCompanies(res.companies);
        return;
      }

      const success = await handleAuthSuccess(result);

      if (!success) {
        setError("Invalid login response. Please contact support.");
      }
    } catch (err: unknown) {
      console.error("[LOGIN] Error:", err);

      setError(
        err instanceof Error ? err.message : "Login failed"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCompany = async (companyUuid: string) => {
    if (!selectionToken) return;

    setError("");
    setLoading(true);

    try {
      const result = await api.selectCompany(
        selectionToken,
        companyUuid
      );

      const success = await handleAuthSuccess(result);

      if (!success) {
        setError("Invalid company selection response.");
      }
    } catch (err: unknown) {
      console.error("[COMPANY SELECTION] Error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Company selection failed"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 p-8">

        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-3">
            <img
              src="/icons/logo.png"
              alt="MR Store"
              className="w-11 h-11 rounded-xl object-contain shrink-0"
            />

            <div>
              <h1 className="text-xl font-extrabold text-slate-900">
                Factory Store Login
              </h1>

              <p className="text-xs text-slate-500">
                Owner, CA, Manager & Storekeeper
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLocale}
            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700"
          >
            {locale === "en" ? "हिन्दी" : "EN"}
          </button>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
            {error}
          </div>
        )}

        {/* Company Selection */}
        {companies.length > 0 ? (
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-slate-800">
              {locale === "hi"
                ? "फ़ैक्टरी चुनें"
                : "Select Factory"}
            </h2>

            {companies.map((c) => (
              <button
                key={c.company_uuid}
                type="button"
                onClick={() =>
                  handleSelectCompany(c.company_uuid)
                }
                disabled={loading}
                className="w-full flex items-center gap-3 p-4 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-left disabled:opacity-60"
              >
                <Building2 className="w-5 h-5 text-blue-600" />

                <div>
                  <div className="font-bold text-slate-900">
                    {c.company_name}
                  </div>

                  <div className="text-xs text-slate-500 capitalize">
                    {c.role_name}
                  </div>
                </div>
              </button>
            ))}

            {loading && (
              <p className="text-center text-sm text-slate-500">
                {locale === "hi"
                  ? "कृपया प्रतीक्षा करें..."
                  : "Please wait..."}
              </p>
            )}
          </div>
        ) : (
          /* Login Form */
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1">
                {locale === "hi"
                  ? "फ़ोन (+91...) या यूज़रनेम"
                  : "Phone (+91...) or Username"}
              </label>

              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="yamuna_owner"
                className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1">
                {locale === "hi" ? "पासवर्ड" : "Password"}
              </label>

              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition disabled:opacity-60"
            >
              {loading
                ? "..."
                : locale === "hi"
                  ? "लॉगिन करें"
                  : "Sign In"}
            </button>
          </form>
        )}

        {/* Platform Admin Link */}
        <div className="mt-6 pt-4 border-t border-slate-100 text-center">
          <Link
            href="/platform/login"
            className="text-xs font-bold text-indigo-600 hover:underline"
          >
            Are you a Platform Super Admin? Go to Platform Console →
          </Link>
        </div>

      </div>
    </div>
  );
}