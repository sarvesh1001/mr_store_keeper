"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Boxes,
  CheckSquare,
  Factory,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import type { StoreApi } from "@mr-store/api-client";
import { getVisibleReports, hasAnyPerm, hasPerm } from "@mr-store/permissions";
import { PERMS } from "@mr-store/shared-types";
import { useWebAuth } from "../context/WebAuthContext";

function pushDebugLog(step: string, info: Record<string, unknown>) {
  console.log(`[PWA-PUSH] ${step}`, info);
  if (typeof window === "undefined") return;
  void fetch("/api/debug-log", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event: `PWA_PUSH_${step}`, ...info }),
    keepalive: true,
  }).catch(() => {});
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function playAlertBeep() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Ignore autoplay restriction before user interaction
  }
}

async function getSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  try {
    return await navigator.serviceWorker.register("/sw.js");
  } catch (err) {
    pushDebugLog("SW_REGISTER_FAILED", {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

async function showBrowserNotification(title: string, body: string) {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return;
  }
  if (Notification.permission !== "granted") return;

  const opts: NotificationOptions = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: "mr-store-alert",
    silent: false,
  };

  try {
    const reg = await getSwRegistration();
    if (reg) {
      await reg.showNotification(title, opts);
      return;
    }
    new Notification(title, opts);
  } catch (err) {
    pushDebugLog("SHOW_NOTIFICATION_FAILED", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function registerPwaPush(
  api: StoreApi,
): Promise<{ ok: boolean; reason: string }> {
  if (typeof window === "undefined") {
    return { ok: false, reason: "ssr" };
  }

  const hasNotification = typeof Notification !== "undefined";
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";

  pushDebugLog("CHECK_ENV", {
    origin: window.location.origin,
    isSecureContext: window.isSecureContext,
    hasNotification,
    permission: hasNotification ? Notification.permission : "missing",
    hasServiceWorker: "serviceWorker" in navigator,
    hasVapidKey: Boolean(vapidKey),
    vapidKeyLen: vapidKey.length,
  });

  if (!window.isSecureContext) {
    return {
      ok: false,
      reason: "HTTPS is required (http://192.168.x.x blocks Service Worker & Push)",
    };
  }
  if (!hasNotification) {
    return {
      ok: false,
      reason:
        "Notification API missing (on iPhone, install via Share -> Add to Home Screen first)",
    };
  }
  if (Notification.permission !== "granted") {
    return { ok: false, reason: `Permission is ${Notification.permission}` };
  }
  if (!vapidKey) {
    return {
      ok: false,
      reason: "NEXT_PUBLIC_VAPID_PUBLIC_KEY is missing in this Next.js build",
    };
  }
  if (!("serviceWorker" in navigator)) {
    return { ok: false, reason: "Service Worker is not supported" };
  }

  const reg = await getSwRegistration();
  if (!reg) {
    return {
      ok: false,
      reason:
        "No Service Worker registered (/sw.js missing or running next dev with Serwist disabled)",
    };
  }
  if (!("pushManager" in reg)) {
    return { ok: false, reason: "pushManager missing on ServiceWorkerRegistration" };
  }

  try {
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      });
    }
    await api.registerPushToken(JSON.stringify(sub));
    pushDebugLog("REGISTERED", { endpoint: sub.endpoint.slice(0, 60) });
    return { ok: true, reason: "registered" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    pushDebugLog("SUBSCRIBE_OR_API_ERROR", { error: msg });
    return { ok: false, reason: msg };
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    ready,
    actor,
    locale,
    toggleLocale,
    locations,
    selectedLocation,
    setSelectedLocation,
    api,
    logout,
    isOnline,
    isSyncing,
    queueCounts,
    syncNow,
  } = useWebAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifPerm, setNotifPerm] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const prevUnreadRef = useRef<number | null>(null);
  const pushSyncedForUserRef = useRef<string | null>(null);

  // Change password modal
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [curPwd, setCurPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdErr, setPwdErr] = useState("");
  const [pwdMsg, setPwdMsg] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    if (ready && !actor) {
      router.replace("/login");
    }
  }, [ready, actor, router]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof Notification === "undefined") {
      setNotifPerm("unsupported");
      return;
    }
    setNotifPerm(Notification.permission);
  }, []);

  // Re-sync Web Push token automatically if permission is already granted
  useEffect(() => {
    if (!actor || !isOnline) return;
    if (notifPerm !== "granted") {
      pushDebugLog("NOTIF_NOT_GRANTED", {
        username: actor.username,
        notifPerm,
        origin: typeof window !== "undefined" ? window.location.origin : "",
        isSecureContext:
          typeof window !== "undefined" ? window.isSecureContext : false,
      });
      return;
    }
    if (pushSyncedForUserRef.current === actor.id) return;

    pushSyncedForUserRef.current = actor.id;
    void registerPwaPush(api).then((res) => {
      if (!res.ok) {
        pushDebugLog("AUTO_REGISTER_FAILED", { reason: res.reason });
        pushSyncedForUserRef.current = null;
      }
    });
  }, [actor, api, isOnline, notifPerm]);

  // Foreground notification poll + sound + system banner on new alerts
  useEffect(() => {
    if (!actor || !isOnline) return;
    let cancelled = false;

    const checkAlerts = async () => {
      try {
        const { unread_count } = await api.unreadCount();
        if (cancelled) return;

        const prev = prevUnreadRef.current;
        prevUnreadRef.current = unread_count;
        setUnread(unread_count);

        if (prev !== null && unread_count > prev) {
          pushDebugLog("FOREGROUND_UNREAD_INCREASED", {
            prev,
            unread_count,
            perm:
              typeof Notification !== "undefined"
                ? Notification.permission
                : "missing",
          });
          playAlertBeep();
          const latest = await api.listNotifications({
            unread_only: true,
            limit: 1,
          });
          const newest = latest.items[0];
          if (newest && !cancelled) {
            await showBrowserNotification(newest.title, newest.body);
          }
        }
      } catch {
        // ignore transient network errors
      }
    };

    void checkAlerts();
    const timer = setInterval(() => void checkAlerts(), 20000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [actor, api, isOnline, pathname]);

  const handleEnableAlerts = async () => {
    if (typeof window === "undefined") return;
    if (!window.isSecureContext) {
      alert(
        `Cannot enable notifications on ${window.location.origin}. Open the PWA over HTTPS (or localhost).`,
      );
      pushDebugLog("CLICK_BLOCKED_INSECURE", { origin: window.location.origin });
      return;
    }
    if (typeof Notification === "undefined") {
      alert(
        "Notifications are not available here. On iPhone/iPad, tap Share -> Add to Home Screen first and open from the Home Screen icon.",
      );
      pushDebugLog("CLICK_NO_NOTIFICATION_API", {
        origin: window.location.origin,
      });
      return;
    }

    try {
      const perm = await Notification.requestPermission();
      setNotifPerm(perm);
      if (perm === "granted") {
        playAlertBeep();
        const res = await registerPwaPush(api);
        if (!res.ok) {
          alert(`Push setup failed: ${res.reason}`);
          return;
        }
        await showBrowserNotification(
          "MR Store Alerts Enabled",
          "You will now receive store alerts with sound.",
        );
      } else {
        alert(`Notification permission is: ${perm}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      pushDebugLog("ENABLE_CLICK_ERROR", { error: msg });
      alert(`Error enabling alerts: ${msg}`);
    }
  };

  if (!ready || !actor) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7FAFC] text-slate-600 font-semibold">
        Loading MR Store...
      </div>
    );
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErr("");
    setPwdMsg("");
    if (newPwd !== confirmPwd) {
      setPwdErr("New password and confirmation do not match.");
      return;
    }
    setSavingPwd(true);
    try {
      await api.changePassword(curPwd, newPwd);
      setPwdMsg("Password changed successfully.");
      setCurPwd("");
      setNewPwd("");
      setConfirmPwd("");
      setTimeout(() => {
        setShowPwdModal(false);
        setPwdMsg("");
      }, 1000);
    } catch (e: unknown) {
      setPwdErr(e instanceof Error ? e.message : "Failed to change password");
    } finally {
      setSavingPwd(false);
    }
  };

  const perms = actor.permissions;
  const roleName = (actor.role_name ?? "").toLowerCase();
  const isPerson = roleName === "person";

  const navItems = [
    {
      href: "/",
      label: locale === "hi" ? "डैशबोर्ड" : "Dashboard",
      icon: LayoutDashboard,
      show: !isPerson,
    },
    {
      href: "/reports",
      label: locale === "hi" ? "MIS रिपोर्ट्स (CA)" : "CA / Owner MIS",
      icon: BarChart3,
      show: !isPerson && getVisibleReports(perms).length > 0,
    },
    {
      href: "/stock",
      label: isPerson
        ? locale === "hi"
          ? "मेरा लेजर"
          : "My Ledger"
        : locale === "hi"
          ? "स्टॉक व लेन-देन"
          : "Stock & Ledger",
      icon: Boxes,
      show: isPerson
        ? hasAnyPerm(perms, [
            PERMS.STORE_ISSUE_VIEW_OWN,
            PERMS.STORE_CONSUMPTION_VIEW_OWN,
            PERMS.STORE_ITEM_VIEW,
          ])
        : hasAnyPerm(perms, [
            PERMS.STORE_ITEM_VIEW,
            PERMS.STORE_ISSUE_CREATE,
            PERMS.STORE_RECEIVE_CREATE,
          ]),
    },
    {
      href: "/production",
      label: locale === "hi" ? "प्रोडक्शन व BOM" : "Production & BOM",
      icon: Factory,
      show:
        !isPerson &&
        hasAnyPerm(perms, [
          PERMS.STORE_BOM_VIEW,
          PERMS.STORE_PRODUCTION_MANAGE,
          PERMS.STORE_PRODUCTION_RESOLVE,
        ]),
    },
    {
      href: "/catalog",
      label: isPerson
        ? locale === "hi"
          ? "प्रोडक्ट्स"
          : "Products"
        : locale === "hi"
          ? "सामान और QR प्रिंट"
          : "Catalog & QR Print",
      icon: Package,
      show: isPerson
        ? hasPerm(perms, PERMS.STORE_ITEM_VIEW)
        : hasAnyPerm(perms, [
            PERMS.STORE_ITEM_VIEW,
            PERMS.STORE_VENDOR_VIEW,
            PERMS.STORE_DEPARTMENT_VIEW,
            PERMS.STORE_CATEGORY_VIEW,
          ]),
    },
    {
      href: "/approvals",
      label: isPerson
        ? locale === "hi"
          ? "सूचनाएँ"
          : "Notifications"
        : locale === "hi"
          ? "मंज़ूरी व गिनती"
          : "Approvals & Counts",
      icon: CheckSquare,
      show:
        isPerson ||
        hasAnyPerm(perms, [
          PERMS.STORE_ISSUE_APPROVE,
          PERMS.STORE_ADJUSTMENT_APPROVE,
          PERMS.STORE_COUNT_APPROVE,
          PERMS.STORE_COUNT_VIEW_OWN,
          PERMS.STORE_COUNT_CREATE,
          PERMS.STORE_OUTPUT_VIEW,
          PERMS.STORE_OUTPUT_CREATE,
        ]),
    },
    {
      href: "/team",
      label: locale === "hi" ? "टीम व सेटिंग्स" : "Team & Settings",
      icon: Users,
      show:
        !isPerson &&
        hasAnyPerm(perms, [
          PERMS.STORE_USER_VIEW,
          PERMS.STORE_GODOWN_VIEW,
          PERMS.STORE_SETTINGS_VIEW,
        ]),
    },
  ].filter((n) => n.show);

  const sidebarContent = (isMobile: boolean) => (
    <>
      <div className="p-5 border-b border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/icons/logo.png"
            alt="MR Store"
            className="w-10 h-10 rounded-xl object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="font-extrabold text-lg leading-tight truncate">
              MR Store
            </div>
            <div className="text-xs text-slate-400 capitalize truncate">
              {actor.username} • {actor.role_name}
            </div>
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => isMobile && setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                active
                  ? "bg-[#49B9DF] text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          onClick={toggleLocale}
          className="w-full px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-[#8EDCF3]"
        >
          {locale === "en" ? "भाषा बदलें: हिन्दी" : "Switch Language: English"}
        </button>
        <button
          onClick={() => {
            if (isMobile) setMobileMenuOpen(false);
            setPwdErr("");
            setPwdMsg("");
            setShowPwdModal(true);
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
        >
          <KeyRound className="w-4 h-4" />
          {locale === "hi" ? "पासवर्ड बदलें" : "Change Password"}
        </button>
        <button
          onClick={async () => {
            await logout();
            router.replace("/login");
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-red-950/60 hover:bg-red-900 text-red-200 text-xs font-bold"
        >
          <LogOut className="w-4 h-4" />
          {locale === "hi" ? "लॉगआउट" : "Logout"}
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-[100dvh] flex bg-[#F7FAFC] text-slate-900 overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 bg-[#10243B] text-white flex-col shrink-0">
        {sidebarContent(false)}
      </aside>

      {/* Mobile Slide-over Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-[#10243B]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-[#10243B] text-white flex flex-col h-full shadow-2xl pt-[env(safe-area-inset-top)]">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 h-14 sm:h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="md:hidden p-2 -ml-1 rounded-lg text-slate-700 hover:bg-slate-100 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="hidden sm:inline text-xs font-bold uppercase tracking-wider text-slate-400 shrink-0">
              {locale === "hi" ? "गोदाम चुनें" : "Godown Scope"}:
            </span>
            <select
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold bg-white min-w-0 max-w-[175px] sm:max-w-xs truncate"
            >
              {actor.location_scope === "all" && (
                <option value="ALL">
                  {locale === "hi"
                    ? "सभी गोदाम (All)"
                    : "ALL Godowns (Company-Wide)"}
                </option>
              )}
              {locations.map((l) => (
                <option key={l.id} value={String(l.id)}>
                  {l.name} {l.code ? `(${l.code})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {notifPerm !== "granted" && (
              <button
                type="button"
                onClick={() => void handleEnableAlerts()}
                className="px-2.5 py-1.5 rounded-lg bg-[#49B9DF] hover:bg-[#269BC4] text-white text-xs font-bold shrink-0"
              >
                {locale === "hi" ? "अलर्ट चालू करें" : "Enable Alerts"}
              </button>
            )}

            <button
              type="button"
              onClick={() => void syncNow(false)}
              disabled={!isOnline || isSyncing}
              title={isOnline ? "Sync offline queue & snapshot" : "Offline"}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                !isOnline
                  ? "bg-amber-50 border-amber-300 text-amber-800"
                  : queueCounts.rejected > 0
                    ? "bg-red-50 border-red-300 text-red-700"
                    : queueCounts.pending > 0
                      ? "bg-[#E8F7FC] border-[#8EDCF3] text-[#167DA5]"
                      : "bg-emerald-50 border-emerald-200 text-emerald-700"
              }`}
            >
              {!isOnline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>
                    Offline
                    {queueCounts.pending > 0 ? ` (${queueCounts.pending})` : ""}
                  </span>
                </>
              ) : (
                <>
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`}
                  />
                  <span className="hidden sm:inline">
                    {isSyncing
                      ? "Syncing..."
                      : queueCounts.pending > 0
                        ? `Sync (${queueCounts.pending})`
                        : "Synced"}
                  </span>
                </>
              )}
            </button>

            <Link
              href="/approvals"
              className="relative flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs sm:text-sm font-semibold shrink-0"
            >
              <Bell className="w-4 h-4 text-slate-700" />
              <span className="hidden sm:inline">
                {locale === "hi" ? "अलर्ट" : "Alerts"}
              </span>
              {unread > 0 && (
                <span className="px-1.5 py-0.5 text-xs font-bold rounded-full bg-red-600 text-white">
                  {unread}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="flex-1 min-w-0 p-3 sm:p-6 overflow-x-hidden pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </main>
      </div>

      {/* Self-Service Change Password Modal */}
      {showPwdModal && (
        <div className="fixed inset-0 bg-[#10243B]/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleChangePassword}
            className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 text-slate-900"
          >
            <h2 className="text-lg font-extrabold">Change Password</h2>
            {pwdMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                {pwdMsg}
              </div>
            )}
            {pwdErr && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {pwdErr}
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={curPwd}
                onChange={(e) => setCurPwd(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                New Password
              </label>
              <input
                type="password"
                required
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowPwdModal(false)}
                className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPwd}
                className="flex-1 py-2 rounded-xl bg-[#49B9DF] hover:bg-[#269BC4] text-white font-bold text-sm disabled:opacity-50"
              >
                {savingPwd ? "Saving..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}