import {
  AUTH_ENDPOINTS,
  AUTH_REFRESH_ENDPOINT,
  SESSION_EXPIRED_MESSAGE,
  SESSION_NOTICE_KEY,
  API_BASE_URL,
  API_TIMEOUT,
  HTTP_STATUS,
  ROUTES,
  WAREHOUSE_SCOPE,
} from '@/constants';

import { useAuthStore } from '@/stores/auth.store';
import { showToastMessage } from '@/lib/toast-message';
import { getWmsErrorMessage } from '@/lib/api-error';
import {
  GLOBAL_API_SCOPE,
  getRequestWarehouseId,
  isGlobalMasterDataRequest,
} from '@/lib/api-warehouse';
import { normalizePaginationParams } from '@/lib/api-pagination';
import { getQueryClient } from '@/lib/query-client';
import { apiRequestChangesRecords } from '@/lib/api-refresh-policy';
import { notifyResourceWrite } from '@/lib/resource-refresh';
import type { ApiError, ApiResponse } from '@/types/api';
import type { AuthSession } from '@/types/auth';

export interface ApiReadScope {
  userId: string | null;
  warehouseKey: string | null;
  warehouseId: string | null;
  global: boolean;
}

type ScopedConfig = InternalAxiosRequestConfig & { _wmsScope?: ApiReadScope; _retry?: boolean };

export function captureApiScope(
  url: string,
  params?: Record<string, unknown>,
  data?: unknown
): ApiReadScope {
  const session = useAuthStore.getState();
  return {
    userId: session.user?.id ?? null,
    warehouseKey: session.workingWarehouseKey,
    warehouseId: getRequestWarehouseId({ url, params, data }, session),
    global: isGlobalMasterDataRequest(url),
  };
}

function assertApiIdentity(scope: ApiReadScope) {
  if (useAuthStore.getState().user?.id !== (scope.userId ?? undefined))
    throw new axios.CanceledError('Request identity changed');
}

function assertApiScope(scope: ApiReadScope) {
  assertApiIdentity(scope);
  if (!scope.global && useAuthStore.getState().workingWarehouseKey !== scope.warehouseKey)
    throw new axios.CanceledError('Request scope changed');
}
import axios, { type AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

class ApiClient {
  private instance: AxiosInstance;
  private refreshPromise: Promise<AuthSession> | null = null;

  constructor() {
    this.instance = axios.create({
      baseURL: API_BASE_URL,
      timeout: API_TIMEOUT,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    this.instance.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        const scoped = config as ScopedConfig;
        scoped._wmsScope ??= captureApiScope(config.url ?? '/', config.params, config.data);
        assertApiScope(scoped._wmsScope);
        const authState = useAuthStore.getState();
        const token = authState.accessToken;
        if (token && config.headers) {
          config.headers.Authorization = `Bearer ${token}`;
        }

        if (config.headers) {
          const warehouseId = scoped._wmsScope.warehouseId;
          if (warehouseId) config.headers.set('X-Warehouse-Id', warehouseId);
          else config.headers.delete('X-Warehouse-Id');
        }

        return config;
      },
      (error) => Promise.reject(error)
    );

    this.instance.interceptors.response.use(
      (response) => {
        const scope = (response.config as ScopedConfig)._wmsScope;
        if (scope) assertApiScope(scope);
        return response;
      },
      async (error: AxiosError<ApiError>) => {
        const originalRequest = error.config as ScopedConfig;
        if (originalRequest?._wmsScope) assertApiScope(originalRequest._wmsScope);
        const isLoginRequest = originalRequest?.url?.includes(AUTH_ENDPOINTS.LOGIN);
        const isRefreshRequest = originalRequest?.url?.includes(AUTH_REFRESH_ENDPOINT);
        const status = error.response?.status;

        if (
          originalRequest &&
          status === HTTP_STATUS.UNAUTHORIZED &&
          !originalRequest._retry &&
          !isLoginRequest &&
          !isRefreshRequest
        ) {
          originalRequest._retry = true;

          try {
            const refreshToken = useAuthStore.getState().refreshToken;
            if (refreshToken) {
              const session = await this.refreshSession(refreshToken);
              if (originalRequest._wmsScope) assertApiIdentity(originalRequest._wmsScope);
              // Refresh tokens rotate for the account, including while the warehouse changes.
              useAuthStore.getState().setSession(session);
              if (originalRequest._wmsScope) assertApiScope(originalRequest._wmsScope);

              if (originalRequest.headers) {
                originalRequest.headers.Authorization = `Bearer ${session.accessToken}`;
              }
              return this.instance(originalRequest);
            }
            this.expireSession();
          } catch (refreshError) {
            if (
              axios.isAxiosError(refreshError) &&
              refreshError.response?.status === HTTP_STATUS.UNAUTHORIZED
            ) {
              this.expireSession();
            }
            return Promise.reject(refreshError);
          }
        } else if (status === HTTP_STATUS.UNAUTHORIZED) {
          if (!isLoginRequest && !isRefreshRequest) this.expireSession();
        } else if (status === HTTP_STATUS.FORBIDDEN || status === HTTP_STATUS.CONFLICT) {
          showToastMessage('error', getWmsErrorMessage(error));
        }

        return Promise.reject(error);
      }
    );
  }

  /** Uncached transport for useQuery; scope and cancellation belong to the caller. */
  async read<T>(
    url: string,
    params: Record<string, unknown> | undefined,
    scope: ApiReadScope,
    signal?: AbortSignal
  ): Promise<T> {
    assertApiScope(scope);
    const response = await this.instance.get<T>(url, {
      params: normalizePaginationParams(params),
      signal,
      _wmsScope: scope,
    } as Parameters<AxiosInstance['get']>[1]);
    assertApiScope(scope);
    return response.data;
  }

  async get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
    const normalized = normalizePaginationParams(params);
    const scope = captureApiScope(url, normalized);
    return getQueryClient().fetchQuery<T>({
      queryKey: [
        'api',
        scope.userId,
        scope.global ? GLOBAL_API_SCOPE : scope.warehouseKey,
        url,
        normalized ?? null,
      ],
      queryFn: ({ signal }) => this.read<T>(url, normalized, scope, signal),
    });
  }

  private async invalidateAfterWrite(config: InternalAxiosRequestConfig) {
    const scope = (config as ScopedConfig)._wmsScope;
    if (!scope || !apiRequestChangesRecords(config.method, config.url)) return;
    const body: unknown =
      typeof config.data === 'string'
        ? (() => {
            try {
              return JSON.parse(config.data) as unknown;
            } catch {
              return null;
            }
          })()
        : config.data;
    const destinationId =
      body && typeof body === 'object' && 'destinationWarehouseId' in body
        ? body.destinationWarehouseId
        : null;
    const warehouseKeys = new Set([
      scope.warehouseKey,
      scope.warehouseId ? `${WAREHOUSE_SCOPE.PREFIX}${scope.warehouseId}` : null,
      destinationId != null ? `${WAREHOUSE_SCOPE.PREFIX}${destinationId}` : null,
      WAREHOUSE_SCOPE.ALL,
    ]);
    const affected = (query: { queryKey: readonly unknown[] }) =>
      query.queryKey[0] === 'api' &&
      query.queryKey[1] === scope.userId &&
      (scope.global || warehouseKeys.has(query.queryKey[2] as string));
    // A GET started before the write may return the old record set. Cancel it
    // before scheduling fresh reads; never retry the successful write itself.
    await getQueryClient().cancelQueries({ predicate: affected });
    void getQueryClient().invalidateQueries({ predicate: affected });
    notifyResourceWrite(scope.userId);
  }

  async post<T>(url: string, data?: unknown): Promise<T> {
    const response = await this.instance.post<T>(url, data);
    await this.invalidateAfterWrite(response.config);
    return response.data;
  }

  async postForm<T>(url: string, data: FormData): Promise<T> {
    const response = await this.instance.postForm<T>(url, data);
    await this.invalidateAfterWrite(response.config);
    return response.data;
  }

  async put<T>(url: string, data?: unknown): Promise<T> {
    const response = await this.instance.put<T>(url, data);
    await this.invalidateAfterWrite(response.config);
    return response.data;
  }

  async patch<T>(url: string, data?: unknown): Promise<T> {
    const response = await this.instance.patch<T>(url, data);
    await this.invalidateAfterWrite(response.config);
    return response.data;
  }

  async delete<T>(url: string): Promise<T> {
    const response = await this.instance.delete<T>(url);
    await this.invalidateAfterWrite(response.config);
    return response.data;
  }

  setAuthToken(token: string): void {
    this.instance.defaults.headers.common.Authorization = `Bearer ${token}`;
  }

  removeAuthToken(): void {
    delete this.instance.defaults.headers.common.Authorization;
  }

  private refreshSession(refreshToken: string): Promise<AuthSession> {
    if (!this.refreshPromise) {
      this.refreshPromise = axios
        .post<ApiResponse<AuthSession>>(`${API_BASE_URL}${AUTH_REFRESH_ENDPOINT}`, { refreshToken })
        .then((response) => response.data.data)
        .finally(() => {
          this.refreshPromise = null;
        });
    }

    return this.refreshPromise;
  }

  private expireSession(): void {
    showToastMessage('error', SESSION_EXPIRED_MESSAGE);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage?.setItem(SESSION_NOTICE_KEY, SESSION_EXPIRED_MESSAGE);
      } catch {
        /* Storage can be unavailable in private browsing. */
      }
    }
    useAuthStore.getState().clearSession();
    if (typeof window !== 'undefined' && window.location.pathname !== ROUTES.LOGIN) {
      window.location.assign(ROUTES.LOGIN);
    }
  }
}

export const apiClient = new ApiClient();
