import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { LoginInput, UserDto } from '@shared/contracts/auth.contract';
import { ApiError } from '@web/shared/api/client';
import { authApi } from '@web/shared/api/endpoints';

interface AuthState {
  readonly user: UserDto | null;
  /** True until the initial session probe resolves, so we never flash the login form. */
  readonly loading: boolean;
  readonly login: (input: LoginInput) => Promise<void>;
  readonly logout: () => Promise<void>;
  /** Called when any API request reports the session has ended. */
  readonly onSessionExpired: () => void;
  readonly isAdmin: boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [loading, setLoading] = useState(true);

  // The session lives in an httpOnly cookie the SPA cannot read, so the only way to
  // know whether one exists is to ask the server.
  useEffect(() => {
    let cancelled = false;

    authApi
      .me()
      .then(({ user: current }) => {
        if (!cancelled) setUser(current);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const { user: authenticated } = await authApi.login(input);
    setUser(authenticated);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (err) {
      // A failed logout still ends the session locally; the cookie is either already
      // gone or will expire. Leaving the user "logged in" would be worse.
      if (!(err instanceof ApiError)) throw err;
    }
    setUser(null);
  }, []);

  const onSessionExpired = useCallback(() => setUser(null), []);

  const value = useMemo<AuthState>(
    () => ({ user, loading, login, logout, onSessionExpired, isAdmin: user?.role === 'admin' }),
    [user, loading, login, logout, onSessionExpired],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>.');
  return ctx;
}
