"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePlatformAuth } from "../../../context/PlatformAuthContext";
import { generateUUID } from "@mr-store/api-client";

export default function PlatformLoginPage() {
  const { api, completeLogin } = usePlatformAuth();
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const deviceId =
        typeof window !== "undefined"
          ? window.localStorage.getItem("mrstore_platform_device_id") || `platform-web-${generateUUID()}`
          : "platform-web-1";
      if (typeof window !== "undefined") window.localStorage.setItem("mrstore_platform_device_id", deviceId);

      const res = await api.login({
        identifier: identifier.trim(),
        password,
        actor_type: "platform_admin",
        device: { device_id: deviceId, platform: "web", device_name: "Platform Console" },
      });

      if (res.access_token && res.refresh_token && res.actor) {
        completeLogin(res.access_token, res.refresh_token, res.actor);
        router.replace("/platform");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Platform login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
      <div className="w-full max-w-md bg-slate-900 text-white rounded-2xl border border-slate-800 p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <img
            src="/icons/logo.png"
            alt="MR Store Platform"
            className="w-11 h-11 rounded-xl object-contain shrink-0"
          />
          <div>
            <h1 className="text-xl font-extrabold">Platform Admin Console</h1>
            <p className="text-xs text-slate-400">Manage companies, plans, billing & devices</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-950 border border-red-800 text-red-200 text-sm font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-300 mb-1">Username or Phone</label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Username or phone"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-300 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-xl transition disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In as Platform Admin"}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-800 text-center">
          <Link href="/login" className="text-xs font-bold text-indigo-400 hover:underline">
            Factory / Store User Login →
          </Link>
        </div>
      </div>
    </div>
  );
}