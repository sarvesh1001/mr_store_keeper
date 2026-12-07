"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, CreditCard, FileText, LogOut, Menu, Shield, X } from "lucide-react";
import { hasPerm } from "@mr-store/permissions";
import { PLATFORM_PERMS } from "@mr-store/shared-types";
import { usePlatformAuth } from "../context/PlatformAuthContext";

export function PlatformShell({ children }: { children: React.ReactNode }) {
  const { ready, actor, logout } = usePlatformAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (ready && !actor) {
      router.replace("/platform/login");
    }
  }, [ready, actor, router]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  if (!ready || !actor) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300 font-semibold">
        Loading Platform Console...
      </div>
    );
  }

  const perms = actor.permissions;
  const nav = [
    { href: "/platform", label: "Companies / Factories", icon: Building2, show: hasPerm(perms, PLATFORM_PERMS.COMPANY_VIEW) },
    { href: "/platform/billing", label: "Plans & Coupons", icon: CreditCard, show: true },
    { href: "/platform/admins", label: "Platform Admins", icon: Shield, show: hasPerm(perms, PLATFORM_PERMS.ADMIN_USER_VIEW) },
    { href: "/platform/audit", label: "Audit Log", icon: FileText, show: hasPerm(perms, PLATFORM_PERMS.AUDIT_VIEW) },
  ].filter((n) => n.show);

  const sidebarContent = (isMobile: boolean) => (
    <>
      <div className="p-5 border-b border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/icons/logo.png"
            alt="MR Store Platform"
            className="w-10 h-10 rounded-xl object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="font-extrabold text-base leading-tight truncate">MR Store Platform</div>
            <div className="text-xs text-indigo-300 capitalize truncate">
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
        {nav.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || (item.href === "/platform" && pathname.startsWith("/platform/companies"));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => isMobile && setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                active ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Link
          href="/login"
          onClick={() => isMobile && setMobileMenuOpen(false)}
          className="block text-center px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
        >
          Open Factory Store Login →
        </Link>
        <button
          onClick={async () => {
            await logout();
            router.replace("/platform/login");
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-red-950/60 hover:bg-red-900 text-red-200 text-xs font-bold"
        >
          <LogOut className="w-4 h-4" /> Logout
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-[100dvh] flex bg-slate-100 text-slate-900 overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 bg-slate-950 text-white flex-col shrink-0">
        {sidebarContent(false)}
      </aside>

      {/* Mobile Slide-over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-slate-950 text-white flex flex-col h-full shadow-2xl pt-[env(safe-area-inset-top)]">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-30 h-14 bg-slate-950 text-white px-3 flex items-center gap-3 border-b border-slate-800 pt-[env(safe-area-inset-top)]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation"
            className="p-2 -ml-1 rounded-lg text-slate-200 hover:bg-slate-800"
          >
            <Menu className="w-5 h-5" />
          </button>
          <img
            src="/icons/logo.png"
            alt="MR Store Platform"
            className="w-7 h-7 rounded-lg object-contain shrink-0"
          />
          <div className="font-extrabold text-sm truncate">MR Store Platform</div>
        </header>

        <main className="flex-1 min-w-0 p-3 sm:p-6 overflow-x-hidden pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </main>
      </div>
    </div>
  );
}