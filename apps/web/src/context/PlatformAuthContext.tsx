"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  createPlatformApi,
  generateUUID,
  MrStoreApiClient,
  type PlatformApi,
} from "@mr-store/api-client";

import type { ActorSummary } from "@mr-store/shared-types";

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

const KEYS = {
  ACCESS: "mrstore_platform_access_token",
  REFRESH: "mrstore_platform_refresh_token",
  DEVICE: "mrstore_platform_device_id",
  ACTOR: "mrstore_platform_actor",
};

function getOrCreatePlatformDeviceId(): string {
  if (typeof window === "undefined") {
    return "web-platform";
  }

  const existing = window.localStorage.getItem(KEYS.DEVICE);

  if (existing) return existing;

  const fresh = `platform-web-${generateUUID()}`;

  window.localStorage.setItem(KEYS.DEVICE, fresh);

  return fresh;
}

interface PlatformAuthContextValue {
  ready: boolean;
  actor: ActorSummary | null;
  api: PlatformApi;
  completeLogin: (
    accessToken: string,
    refreshToken: string,
    actor: ActorSummary,
  ) => void;
  logout: () => Promise<void>;
}

const PlatformAuthContext =
  createContext<PlatformAuthContextValue | null>(null);

export function PlatformAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [actor, setActor] = useState<ActorSummary | null>(null);

  const clearStorage = useCallback(() => {
    if (typeof window === "undefined") return;

    window.localStorage.removeItem(KEYS.ACCESS);
    window.localStorage.removeItem(KEYS.REFRESH);
    window.localStorage.removeItem(KEYS.ACTOR);
  }, []);

  const client = useMemo(
    () =>
      new MrStoreApiClient(getApiBaseUrl(), {
        getAccessToken: () =>
          typeof window !== "undefined"
            ? window.localStorage.getItem(KEYS.ACCESS)
            : null,

        getRefreshToken: () =>
          typeof window !== "undefined"
            ? window.localStorage.getItem(KEYS.REFRESH)
            : null,

        getDeviceId: getOrCreatePlatformDeviceId,

        getLocationId: () => null,

        onTokensRefreshed: (accessToken, refreshToken) => {
          if (typeof window === "undefined") return;

          // Refresh tokens rotate. Always persist both new tokens.
          window.localStorage.setItem(KEYS.ACCESS, accessToken);
          window.localStorage.setItem(KEYS.REFRESH, refreshToken);
        },

        onAuthExpired: () => {
          clearStorage();
          setActor(null);
        },
      }),
    [clearStorage],
  );

  const api = useMemo(
    () => createPlatformApi(client),
    [client],
  );

  // Restore platform-admin session when the application starts.
  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      if (typeof window === "undefined") return;

      setReady(false);

      const refreshToken = window.localStorage.getItem(KEYS.REFRESH);
      const accessToken = window.localStorage.getItem(KEYS.ACCESS);
      const rawActor = window.localStorage.getItem(KEYS.ACTOR);

      // No refresh token means there is no renewable session.
      if (!refreshToken) {
        clearStorage();
        setActor(null);
        setReady(true);
        return;
      }

      try {
        // Access token is missing. Try restoring it using refresh token.
        if (!accessToken) {
          const refreshed = await client.refreshSession();

          if (!refreshed) {
            clearStorage();
            setActor(null);
            return;
          }
        }

        // Validates the session with the backend.
        // An expired access token is automatically refreshed by the client.
        const me = await api.me();

        if (cancelled) return;

        if (me.actor_type !== "platform_admin") {
          clearStorage();
          setActor(null);
          return;
        }

        setActor(me);

        window.localStorage.setItem(
          KEYS.ACTOR,
          JSON.stringify(me),
        );
      } catch (error) {
        if (cancelled) return;

        console.error(
          "[PLATFORM AUTH] Session restoration failed:",
          error,
        );

        const remainingRefreshToken =
          window.localStorage.getItem(KEYS.REFRESH);

        if (remainingRefreshToken && rawActor) {
          try {
            const cachedActor = JSON.parse(rawActor) as ActorSummary;

            if (cachedActor.actor_type === "platform_admin") {
              setActor(cachedActor);
            } else {
              clearStorage();
              setActor(null);
            }
          } catch {
            setActor(null);
          }
        } else {
          setActor(null);
        }
      } finally {
        if (!cancelled) {
          setReady(true);
        }
      }
    };

    restoreSession();

    return () => {
      cancelled = true;
    };
  }, [api, client, clearStorage]);

  const completeLogin = useCallback(
    (
      accessToken: string,
      refreshToken: string,
      loggedActor: ActorSummary,
    ) => {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(KEYS.ACCESS, accessToken);
        window.localStorage.setItem(KEYS.REFRESH, refreshToken);
        window.localStorage.setItem(
          KEYS.ACTOR,
          JSON.stringify(loggedActor),
        );
      }

      setActor(loggedActor);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Local logout must work even if the server is unavailable.
    }

    clearStorage();
    setActor(null);
  }, [api, clearStorage]);

  return (
    <PlatformAuthContext.Provider
      value={{
        ready,
        actor,
        api,
        completeLogin,
        logout,
      }}
    >
      {children}
    </PlatformAuthContext.Provider>
  );
}

export function usePlatformAuth(): PlatformAuthContextValue {
  const ctx = useContext(PlatformAuthContext);

  if (!ctx) {
    throw new Error(
      "usePlatformAuth must be used inside PlatformAuthProvider",
    );
  }

  return ctx;
}