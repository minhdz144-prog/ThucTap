import { STORAGE_KEYS } from '@/constants';

import type { AuthSession, AuthUser, AuthWarehouse } from '@/types/auth';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  hasHydrated: boolean;
  workingWarehouseKey: string | null;
  availableWarehouses: AuthWarehouse[];
  setAvailableWarehouses: (warehouses: AuthWarehouse[]) => void;

  setSession: (session: AuthSession) => void;
  setUser: (user: AuthUser) => void;
  clearSession: () => void;
  setLoading: (loading: boolean) => void;
  setHasHydrated: (hydrated: boolean) => void;
  setWorkingWarehouseKey: (key: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      isLoading: false,
      hasHydrated: false,
      workingWarehouseKey: null,
      availableWarehouses: [],
      setAvailableWarehouses: (availableWarehouses) => set({ availableWarehouses }),

      setSession: ({ user, accessToken, refreshToken }) =>
        set((state) => ({
          user,
          accessToken,
          refreshToken,
          isAuthenticated: true,
          isLoading: false,
          workingWarehouseKey: state.user?.id === user.id ? state.workingWarehouseKey : null,
          availableWarehouses: state.user?.id === user.id ? state.availableWarehouses : [],
        })),

      setUser: (user) => set({ user, isAuthenticated: true }),

      clearSession: () =>
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
          isLoading: false,
          workingWarehouseKey: null,
          availableWarehouses: [],
        }),

      setLoading: (loading) => set({ isLoading: loading }),
      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
      setWorkingWarehouseKey: (workingWarehouseKey) => set({ workingWarehouseKey }),
    }),
    {
      name: STORAGE_KEYS.AUTH,
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        isAuthenticated: state.isAuthenticated,
        workingWarehouseKey: state.workingWarehouseKey,
      }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    }
  )
);
