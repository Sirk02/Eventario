import { useState, type FormEvent } from 'react';
import { AlertTriangle, LogIn } from 'lucide-react';
import { ApiError } from '@web/shared/api/client';
import { useAuth } from './AuthContext';

export function LoginScreen() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await login({ username, password });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'No se pudo iniciar sesión. Intenta de nuevo.',
      );
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-slate-100 flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-slate-900">D'Leña</h1>
          <p className="text-[11px] text-slate-500 uppercase tracking-widest font-bold mt-1">
            Gestión de Eventos
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4"
        >
          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md flex items-start gap-3"
            >
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}

          <div>
            <label
              htmlFor="username"
              className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1"
            >
              Usuario
            </label>
            <input
              id="username"
              name="username"
              type="text"
              required
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none min-h-[48px]"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1"
            >
              Contraseña
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none min-h-[48px]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-slate-900 text-white font-bold py-4 rounded-md shadow-lg hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors min-h-[56px] text-sm flex items-center justify-center gap-2"
          >
            <LogIn size={18} />
            {submitting ? 'Entrando…' : 'Iniciar Sesión'}
          </button>
        </form>
      </div>
    </div>
  );
}
