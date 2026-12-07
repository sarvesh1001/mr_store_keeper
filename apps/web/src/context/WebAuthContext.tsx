"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  createStoreApi,
  generateUUID,
  MrStoreApiClient,
  type StoreApi,
} from "@mr-store/api-client";
import { OfflineSyncEngine } from "@mr-store/offline-sync";
import type {
  ActorSummary,
  AppLocale,
  StoreLocation,
} from "@mr-store/shared-types";
// Check your filename in apps/web/src/storage/ (e.g. idb, offlineStorage, etc.)
import { IndexedDbOfflineStorage } from "../storage/indexedDbStorage";

function getApiBaseUrl(): string {
  const envUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (envUrl && envUrl !== "same-origin") {
    return envUrl;
  }
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return "http://127.0.0.1:3000";
}

function logToTerminal(event: string, data: Record<string, unknown>) {
  console.log(`[AUTH-LOC] ${event}`, data);
  if (typeof window === "undefined") return;
  try {
    void fetch("/api/debug-log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, ...data }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ignore
  }
}

const STORAGE_KEYS = {
  ACCESS: "mrstore_web_access_token",
  REFRESH: "mrstore_web_refresh_token",
  DEVICE: "mrstore_web_device_id",
  ACTOR: "mrstore_web_actor",
  LOCATION: "mrstore_web_location",
  LOCALE: "mrstore_web_locale",
};

function getOrCreateWebDeviceId(): string {
  if (typeof window === "undefined") {
    return "web-ssr";
  }

  const existing = window.localStorage.getItem(STORAGE_KEYS.DEVICE);
  if (existing) return existing;

  const fresh = `web-${generateUUID()}`;
  window.localStorage.setItem(STORAGE_KEYS.DEVICE, fresh);
  return fresh;
}

interface WebAuthContextValue {
  ready: boolean;
  actor: ActorSummary | null;
  locale: AppLocale;
  toggleLocale: () => void;
  locations: StoreLocation[];
  selectedLocation: string;
  setSelectedLocation: (loc: string) => void;
  api: StoreApi;
  storage: IndexedDbOfflineStorage;
  syncEngine: OfflineSyncEngine;
  isOnline: boolean;
  isSyncing: boolean;
  queueCounts: { pending: number; rejected: number };
  syncNow: (forceFull?: boolean) => Promise<void>;
  refreshQueueCounts: () => Promise<void>;
  completeLogin: (
    accessToken: string,
    refreshToken: string,
    actor: ActorSummary,
  ) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const WebAuthContext = createContext<WebAuthContextValue | null>(null);

export function WebAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [actor, setActor] = useState<ActorSummary | null>(null);
  const [locale, setLocale] = useState<AppLocale>("en");
  const [locations, setLocations] = useState<StoreLocation[]>([]);
  const [selectedLocation, setSelectedLocState] = useState<string>("");
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [queueCounts, setQueueCounts] = useState({ pending: 0, rejected: 0 });

  const locRef = useRef<string>("");
  const actorRef = useRef<ActorSummary | null>(null);
  const isSyncingRef = useRef(false);

  const storage = useMemo(() => new IndexedDbOfflineStorage(), []);

  const updateActor = useCallback((nextActor: ActorSummary | null) => {
    actorRef.current = nextActor;
    setActor(nextActor);
  }, []);

  const applySelectedLocation = useCallback((loc: string) => {
    locRef.current = loc;
    setSelectedLocState(loc);
    if (typeof window !== "undefined") {
      if (loc) {
        window.localStorage.setItem(STORAGE_KEYS.LOCATION, loc);
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.LOCATION);
      }
    }
  }, []);

  const clearStorage = useCallback(() => {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(STORAGE_KEYS.ACCESS);
    window.localStorage.removeItem(STORAGE_KEYS.REFRESH);
    window.localStorage.removeItem(STORAGE_KEYS.ACTOR);
    window.localStorage.removeItem(STORAGE_KEYS.LOCATION);
  }, []);

  const client = useMemo(
    () =>
      new MrStoreApiClient(getApiBaseUrl(), {
        getAccessToken: () =>
          typeof window !== "undefined"
            ? window.localStorage.getItem(STORAGE_KEYS.ACCESS)
            : null,
        getRefreshToken: () =>
          typeof window !== "undefined"
            ? window.localStorage.getItem(STORAGE_KEYS.REFRESH)
            : null,
        getDeviceId: getOrCreateWebDeviceId,
        getLocationId: () => {
          const cur = locRef.current;
          const curActor = actorRef.current;
          if (cur === "ALL" && curActor && curActor.location_scope !== "all") {
            const fallback = curActor.primary_location_id
              ? String(curActor.primary_location_id)
              : null;
            logToTerminal("BLOCKED_ALL", {
              username: curActor.username,
              location_scope: curActor.location_scope,
              primary_location_id: curActor.primary_location_id,
              fallback,
            });
            return fallback;
          }
          return cur || null;
        },
        onTokensRefreshed: (accessToken, refreshToken) => {
          if (typeof window === "undefined") return;
          window.localStorage.setItem(STORAGE_KEYS.ACCESS, accessToken);
          window.localStorage.setItem(STORAGE_KEYS.REFRESH, refreshToken);
        },
        onAuthExpired: () => {
          logToTerminal("AUTH_EXPIRED", {
            username: actorRef.current?.username ?? null,
            lastLocation: locRef.current,
          });
          clearStorage();
          updateActor(null);
          setLocations([]);
          locRef.current = "";
          setSelectedLocState("");
        },
      }),
    [clearStorage, updateActor],
  );

  const api = useMemo(() => createStoreApi(client), [client]);
  const syncEngine = useMemo(
    () => new OfflineSyncEngine(api, storage),
    [api, storage],
  );

  const refreshQueueCounts = useCallback(async () => {
    try {
      const counts = await storage.countQueue();
      setQueueCounts(counts);
    } catch {
      // Ignore IDB read issues on SSR
    }
  }, [storage]);

  const loadLocations = useCallback(
    async (loggedActor: ActorSummary) => {
      let locs: StoreLocation[] = [];
      let source: "api" | "idb" = "api";

      try {
        locs = await api.myLocations();
      } catch (err) {
        source = "idb";
        logToTerminal("MY_LOCATIONS_FALLBACK", {
          username: loggedActor.username,
          error: err instanceof Error ? err.message : String(err),
        });
        locs = await storage.getLocations().catch(() => []);
      }

      setLocations(locs);

      const canViewAll = loggedActor.location_scope === "all";
      const saved =
        typeof window !== "undefined"
          ? window.localStorage.getItem(STORAGE_KEYS.LOCATION)
          : null;

      if (saved === "ALL" && !canViewAll) {
        logToTerminal("IGNORED_SAVED_ALL", {
          username: loggedActor.username,
          location_scope: loggedActor.location_scope,
        });
      }

      const isSavedValid =
        !!saved &&
        ((saved === "ALL" && canViewAll) ||
          locs.some((l) => String(l.id) === saved));

      let nextLoc = "";
      let reason = "";

      if (isSavedValid && saved) {
        nextLoc = saved;
        reason = "saved_storage";
      } else if (canViewAll) {
        nextLoc = "ALL";
        reason = "scope_all_default";
      } else {
        const primaryMatch = locs.find(
          (l) => l.id === loggedActor.primary_location_id,
        );
        if (primaryMatch) {
          nextLoc = String(primaryMatch.id);
          reason = "primary_location_match";
        } else if (locs.length > 0) {
          nextLoc = String(locs[0].id);
          reason = "first_assigned_location";
        } else if (loggedActor.primary_location_id) {
          nextLoc = String(loggedActor.primary_location_id);
          reason = "actor_primary_fallback";
        } else {
          reason = "no_locations_available";
        }
      }

      logToTerminal("RESOLVED_LOCATION", {
        username: loggedActor.username,
        role: loggedActor.role_name,
        location_scope: loggedActor.location_scope,
        primary_location_id: loggedActor.primary_location_id,
        source,
        locations: locs.map((l) => ({
          id: l.id,
          name: l.name,
          access_level: l.access_level,
        })),
        savedInStorage: saved,
        resolvedLocation: nextLoc,
        reason,
      });

      applySelectedLocation(nextLoc);
    },
    [api, applySelectedLocation, storage],
  );

  const syncNow = useCallback(
    async (forceFull = false) => {
      if (typeof window === "undefined" || !navigator.onLine) return;
      if (isSyncingRef.current) return;

      isSyncingRef.current = true;
      setIsSyncing(true);
      try {
        await syncEngine.flushOutbox();
        await syncEngine.syncSnapshot(forceFull);
        await refreshQueueCounts();
      } catch (err) {
        console.warn("[SYNC] Offline sync skipped/failed:", err);
        await refreshQueueCounts();
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [refreshQueueCounts, syncEngine],
  );

  // Track online/offline browser events
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);

    const handleOnline = () => {
      setIsOnline(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Auto-flush & sync whenever we are authenticated and online
  useEffect(() => {
    if (ready && actor && isOnline) {
      void syncNow(false);
    }
  }, [ready, actor, isOnline, syncNow]);

  // Restore session on startup
  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      if (typeof window === "undefined") return;
      setReady(false);
      await refreshQueueCounts();

      const savedLocale = window.localStorage.getItem(STORAGE_KEYS.LOCALE);
      if (savedLocale === "hi") setLocale("hi");

      const refreshToken = window.localStorage.getItem(STORAGE_KEYS.REFRESH);
      const accessToken = window.localStorage.getItem(STORAGE_KEYS.ACCESS);

      if (!refreshToken) {
        clearStorage();
        updateActor(null);
        setLocations([]);
        locRef.current = "";
        setSelectedLocState("");
        setReady(true);
        return;
      }

      try {
        if (!accessToken) {
          const refreshed = await client.refreshSession();
          if (!refreshed) {
            clearStorage();
            updateActor(null);
            setLocations([]);
            locRef.current = "";
            setSelectedLocState("");
            return;
          }
        }

        const me = await api.me();
        if (cancelled) return;

        logToTerminal("RESTORE_SESSION_ME", {
          username: me.username,
          role: me.role_name,
          location_scope: me.location_scope,
          primary_location_id: me.primary_location_id,
        });

        actorRef.current = me;
        window.localStorage.setItem(STORAGE_KEYS.ACTOR, JSON.stringify(me));
        await loadLocations(me);
        if (cancelled) return;
        updateActor(me);
      } catch (err) {
        logToTerminal("RESTORE_SESSION_ERROR", {
          error: err instanceof Error ? err.message : String(err),
        });

        const remainingRefreshToken = window.localStorage.getItem(
          STORAGE_KEYS.REFRESH,
        );
        const cachedActor = window.localStorage.getItem(STORAGE_KEYS.ACTOR);

        if (remainingRefreshToken && cachedActor) {
          try {
            const parsedActor = JSON.parse(cachedActor) as ActorSummary;
            if (!cancelled) {
              actorRef.current = parsedActor;
              await loadLocations(parsedActor);
              if (!cancelled) {
                updateActor(parsedActor);
              }
            }
          } catch {
            if (!cancelled) updateActor(null);
          }
        } else if (!cancelled) {
          updateActor(null);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    };

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [api, client, clearStorage, loadLocations, refreshQueueCounts, updateActor]);

  const toggleLocale = useCallback(() => {
    setLocale((prev) => {
      const next = prev === "en" ? "hi" : "en";
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEYS.LOCALE, next);
      }
      return next;
    });
  }, []);

  const setSelectedLocation = useCallback(
    (loc: string) => {
      if (loc === "ALL" && actorRef.current?.location_scope !== "all") {
        logToTerminal("PREVENTED_SET_ALL", {
          username: actorRef.current?.username ?? null,
          location_scope: actorRef.current?.location_scope ?? null,
        });
        return;
      }
      logToTerminal("SWITCH_LOCATION", {
        from: locRef.current,
        to: loc,
      });
      applySelectedLocation(loc);
    },
    [applySelectedLocation],
  );

  const completeLogin = useCallback(
    async (
      accessToken: string,
      refreshToken: string,
      loggedActor: ActorSummary,
    ) => {
      logToTerminal("COMPLETE_LOGIN", {
        username: loggedActor.username,
        role: loggedActor.role_name,
        location_scope: loggedActor.location_scope,
        primary_location_id: loggedActor.primary_location_id,
      });

      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEYS.ACCESS, accessToken);
        window.localStorage.setItem(STORAGE_KEYS.REFRESH, refreshToken);
        window.localStorage.setItem(
          STORAGE_KEYS.ACTOR,
          JSON.stringify(loggedActor),
        );
        window.localStorage.removeItem(STORAGE_KEYS.LOCATION);
      }

      locRef.current = "";
      setSelectedLocState("");
      actorRef.current = loggedActor;
      await loadLocations(loggedActor);
      updateActor(loggedActor);
      await syncNow(true);
    },
    [loadLocations, syncNow, updateActor],
  );

  const refreshProfile = useCallback(async () => {
    const me = await api.me();
    actorRef.current = me;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEYS.ACTOR, JSON.stringify(me));
    }
    await loadLocations(me);
    updateActor(me);
  }, [api, loadLocations, updateActor]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Allow local logout while offline
    }
    clearStorage();
    await storage.clearAll().catch(() => {});
    updateActor(null);
    setLocations([]);
    setQueueCounts({ pending: 0, rejected: 0 });
    locRef.current = "";
    setSelectedLocState("");
  }, [api, clearStorage, storage, updateActor]);

  return (
    <WebAuthContext.Provider
      value={{
        ready,
        actor,
        locale,
        toggleLocale,
        locations,
        selectedLocation,
        setSelectedLocation,
        api,
        storage,
        syncEngine,
        isOnline,
        isSyncing,
        queueCounts,
        syncNow,
        refreshQueueCounts,
        completeLogin,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </WebAuthContext.Provider>
  );
}

export function useWebAuth(): WebAuthContextValue {
  const ctx = useContext(WebAuthContext);
  if (!ctx) {
    throw new Error("useWebAuth must be used inside WebAuthProvider");
  }
  return ctx;
}