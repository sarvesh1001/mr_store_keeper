
import type {
    ApiErrorEnvelope,
    ApiSuccessEnvelope,
    LoginResponse,
  } from "@mr-store/shared-types";
  
  export class ApiError extends Error {
    constructor(
      public readonly status: number,
      public readonly code: string,
      message: string,
    ) {
      super(message);
      this.name = "ApiError";
    }
  }
  
  export interface SessionProvider {
    getAccessToken: () => Promise<string | null> | string | null;
    getRefreshToken: () => Promise<string | null> | string | null;
    getDeviceId: () => Promise<string> | string;
    getLocationId: () => Promise<string | number | null> | string | number | null;
    onTokensRefreshed: (accessToken: string, refreshToken: string) => Promise<void> | void;
    onAuthExpired: () => Promise<void> | void;
  }
  
  export interface RequestOptions {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined | null>;
    locationOverride?: string | number;
    idempotencyKey?: string;
    skipAuth?: boolean;
    timeoutMs?: number;
  }
  
  type RefreshResponse = {
    success?: boolean;
    data?: {
      access_token?: string;
      refresh_token?: string;
      tokens?: {
        access_token?: string;
        refresh_token?: string;
      };
    };
  };
  
  export class MrStoreApiClient {
    private refreshPromise: Promise<boolean> | null = null;
  
    constructor(
      private readonly baseUrl: string,
      private readonly session: SessionProvider,
    ) {}
  
    private buildUrl(path: string, query?: RequestOptions["query"]): string {
      const cleanBase = this.baseUrl.replace(/\/+$/, "");
      const cleanPath = path.startsWith("/") ? path : `/${path}`;
      const url = new URL(`${cleanBase}/api/v1${cleanPath}`);
  
      if (query) {
        for (const [k, v] of Object.entries(query)) {
          if (v !== undefined && v !== null && v !== "") {
            url.searchParams.set(k, String(v));
          }
        }
      }
  
      return url.toString();
    }
  
    async request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
      return this.exec<T>(path, opts, true);
    }
  
    // Used by WebAuthContext during application startup.
    async refreshSession(): Promise<boolean> {
      return this.tryRefresh();
    }
  
    async requestBlob(
      path: string,
      opts: RequestOptions = {},
    ): Promise<{ blob: Blob; filename?: string }> {
      const execute = async (
        allowRefresh: boolean,
      ): Promise<{ blob: Blob; filename?: string }> => {
        const headers = await this.buildHeaders(opts);
        const sentToken = headers.Authorization;

        const res = await this.fetchWithTimeout(
          this.buildUrl(path, opts.query),
          {
            method: opts.method ?? "GET",
            headers,
          },
          opts.timeoutMs ?? 30000,
        );

        if (res.status === 401 && !opts.skipAuth) {
          if (allowRefresh) {
            const currentToken = await this.session.getAccessToken();

            if (
              currentToken &&
              sentToken &&
              `Bearer ${currentToken}` !== sentToken
            ) {
              return execute(false);
            }

            if (await this.tryRefresh()) {
              return execute(false);
            }
          }

          await this.session.onAuthExpired();
        }

        if (!res.ok) {
          await this.throwParsedError(res);
        }

        const disp = res.headers.get("Content-Disposition") ?? "";
        const match = /filename="?([^";]+)"?/i.exec(disp);
        const filename = match?.[1];
        const blob = await res.blob();
        return { blob, filename };
      };

      return execute(true);
    }
    async requestRawText(
        path: string,
        opts: RequestOptions = {},
      ): Promise<string> {
        const execute = async (allowRefresh: boolean): Promise<string> => {
          const headers = await this.buildHeaders(opts);
          const sentToken = headers.Authorization;
      
          const res = await this.fetchWithTimeout(
            this.buildUrl(path, opts.query),
            {
              method: opts.method ?? "GET",
              headers,
            },
            opts.timeoutMs ?? 20000,
          );
      
          if (res.status === 401 && !opts.skipAuth) {
            if (allowRefresh) {
              const currentToken = await this.session.getAccessToken();
      
              if (
                currentToken &&
                sentToken &&
                `Bearer ${currentToken}` !== sentToken
              ) {
                return execute(false);
              }
      
              if (await this.tryRefresh()) {
                return execute(false);
              }
            }
      
            await this.session.onAuthExpired();
          }
      
          if (!res.ok) {
            await this.throwParsedError(res);
          }
      
          return res.text();
        };
      
        return execute(true);
      }
        
    private async exec<T>(
      path: string,
      opts: RequestOptions,
      allowRefresh: boolean,
    ): Promise<T> {
      const headers = await this.buildHeaders(opts);
  
      const sentToken = headers.Authorization;
  
      const res = await this.fetchWithTimeout(
        this.buildUrl(path, opts.query),
        {
          method: opts.method ?? "GET",
          headers,
          body: opts.body !== undefined
            ? JSON.stringify(opts.body)
            : undefined,
        },
        opts.timeoutMs ?? 15000,
      );
  
      if (res.status === 401 && !opts.skipAuth) {
        if (allowRefresh) {
          const currentToken = await this.session.getAccessToken();
  
          // Another request may already have refreshed the token.
          // Retry with that token instead of refreshing the old token again.
          if (
            currentToken &&
            sentToken &&
            `Bearer ${currentToken}` !== sentToken
          ) {
            return this.exec<T>(path, opts, false);
          }
  
          const refreshed = await this.tryRefresh();
  
          if (refreshed) {
            return this.exec<T>(path, opts, false);
          }
        }
  
        // Refresh failed, or the retried request was also unauthorized.
        await this.session.onAuthExpired();
      }
  
      if (!res.ok) {
        await this.throwParsedError(res);
      }
  
      const json = (await res.json()) as
        | ApiSuccessEnvelope<T>
        | ApiErrorEnvelope;
  
      if (!json.success) {
        throw new ApiError(
          res.status,
          json.error.code,
          json.error.message,
        );
      }
  
      return json.data;
    }
  
    private async buildHeaders(
      opts: RequestOptions,
    ): Promise<Record<string, string>> {
      const headers: Record<string, string> = {
        Accept: "application/json",
      };
  
      if (opts.body !== undefined) {
        headers["Content-Type"] = "application/json";
      }
  
      const deviceId = await this.session.getDeviceId();
  
      if (deviceId) {
        headers["X-Device-ID"] = deviceId;
      }
  
      if (!opts.skipAuth) {
        const token = await this.session.getAccessToken();
  
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      }
  
      const loc =
        opts.locationOverride ??
        (await this.session.getLocationId());
  
      if (loc !== null && loc !== undefined && loc !== "") {
        headers["X-Location-ID"] = String(loc);
      }
  
      if (opts.idempotencyKey) {
        headers["X-Idempotency-Key"] = opts.idempotencyKey;
      }
  
      return headers;
    }
  
    private async tryRefresh(): Promise<boolean> {
      if (this.refreshPromise) {
        return this.refreshPromise;
      }
  
      this.refreshPromise = (async () => {
        try {
          const rt = await this.session.getRefreshToken();
  
          if (!rt) {
            return false;
          }
  
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
            "X-Device-ID": await this.session.getDeviceId(),
          };
  
          const res = await this.fetchWithTimeout(
            this.buildUrl("/auth/refresh"),
            {
              method: "POST",
              headers,
              body: JSON.stringify({
                refresh_token: rt,
              }),
            },
            10000,
          );
  
          // These responses mean the refresh session is no longer valid.
          if (res.status === 401 || res.status === 403) {
            return false;
          }
  
          // Network/server errors should not automatically destroy the session.
          if (!res.ok) {
            await this.throwParsedError(res);
          }
  
          const json = (await res.json()) as RefreshResponse;
  
          const accessToken =
            json.data?.tokens?.access_token ??
            json.data?.access_token;
  
          const refreshToken =
            json.data?.tokens?.refresh_token ??
            json.data?.refresh_token;
  
          if (!json.success || !accessToken || !refreshToken) {
            throw new Error("Invalid refresh response");
          }
  
          await this.session.onTokensRefreshed(
            accessToken,
            refreshToken,
          );
  
          return true;
        } finally {
          this.refreshPromise = null;
        }
      })();
  
      return this.refreshPromise;
    }
  
    private async fetchWithTimeout(
      url: string,
      init: RequestInit,
      timeoutMs: number,
    ): Promise<Response> {
      const controller = new AbortController();
  
      const timer = setTimeout(
        () => controller.abort(),
        timeoutMs,
      );
  
      try {
        return await fetch(url, {
          ...init,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    }
  
    private async throwParsedError(
      res: Response,
    ): Promise<never> {
      try {
        const errJson = (await res.json()) as ApiErrorEnvelope;
  
        if (errJson?.error) {
          throw new ApiError(
            res.status,
            errJson.error.code,
            errJson.error.message,
          );
        }
      } catch (e) {
        if (e instanceof ApiError) {
          throw e;
        }
      }
  
      throw new ApiError(
        res.status,
        "HTTP_ERROR",
        `Request failed with status ${res.status}`,
      );
    }
  }
  