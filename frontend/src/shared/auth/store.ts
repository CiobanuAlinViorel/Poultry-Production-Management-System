import { create } from 'zustand';
import { userFromToken, type Grant, type RoleClaim, type ViewAs } from './access';

const REFRESH_TOKEN_KEY = 'ppms.refreshToken';
const DEVICE_ID_KEY = 'ppms.deviceId';
const VIEW_AS_KEY = 'ppms.viewAs';

export interface AuthUser {
  id: string;
  email: string;
  displayName?: string;
  roles: string[];
  roleClaims?: RoleClaim[];
  grants?: Grant[];
}

interface AuthState {
  accessToken: string | null;
  accessTokenExpiresAt: number | null;
  user: AuthUser | null;
  initialized: boolean;
  /** SYSTEM_ADMIN only: preview the UI as a role (optionally on one site). UI-side only, the API still sees the admin. */
  viewAs: ViewAs | null;
  setSession: (accessToken: string, expiresIn: number, refreshToken?: string, user?: AuthUser) => void;
  setInitialized: (initialized: boolean) => void;
  setViewAs: (viewAs: ViewAs | null) => void;
  clearSession: () => void;
}

export const getDeviceId = (): string => {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
};

export const getRefreshToken = (): string | null => localStorage.getItem(REFRESH_TOKEN_KEY);

const readViewAs = (): ViewAs | null => {
  try {
    const raw = sessionStorage.getItem(VIEW_AS_KEY);
    const parsed = raw ? (JSON.parse(raw) as ViewAs) : null;
    return parsed?.role ? parsed : null;
  } catch { return null; }
};

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  accessTokenExpiresAt: null,
  user: null,
  initialized: false,
  viewAs: readViewAs(),
  setSession: (accessToken, expiresIn, refreshToken, user) => {
    if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    set((state) => {
      const fromToken = userFromToken(accessToken);
      const resolved = user ?? state.user ?? fromToken;
      const roles = resolved?.roles?.length ? resolved.roles : (fromToken?.roles ?? []);
      return {
        accessToken,
        accessTokenExpiresAt: Date.now() + expiresIn * 1000,
        // role claims and grants always come from the token: it is what the services authorise against
        user: resolved ? { ...resolved, roles, roleClaims: fromToken?.roleClaims ?? [], grants: fromToken?.grants ?? [] } : null,
        initialized: true,
      };
    });
  },
  setInitialized: (initialized) => set({ initialized }),
  setViewAs: (viewAs) => {
    if (viewAs) sessionStorage.setItem(VIEW_AS_KEY, JSON.stringify(viewAs)); else sessionStorage.removeItem(VIEW_AS_KEY);
    set({ viewAs });
  },
  clearSession: () => {
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    sessionStorage.removeItem(VIEW_AS_KEY);
    set({ accessToken: null, accessTokenExpiresAt: null, user: null, viewAs: null, initialized: true });
  },
}));
