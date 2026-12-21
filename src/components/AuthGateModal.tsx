import { useState } from 'react';
import { Eye, EyeOff, Lock, UserRound } from 'lucide-react';
import { GameSession, loginGameAccount, registerGameAccount } from '../game/accountService';

interface AuthGateModalProps {
  onAuthenticated: (session: GameSession) => void;
}

export function AuthGateModal({ onAuthenticated }: AuthGateModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const session =
        mode === 'register'
          ? await registerGameAccount(username, password)
          : await loginGameAccount(username, password);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar agora.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-[330px] rounded-xl border-2 border-[#a87f3d]/85 bg-[#1d140d]/95 p-2.5 text-left text-[#f4ecdd] shadow-2xl shop-panel-in sm:max-w-[360px] sm:p-3">
      {/* Header + Entrar / Criar toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-bold leading-tight text-[#faf2e1]">
            {mode === 'register' ? 'Criar Conta' : 'Entrar no Jogo'}
          </h2>
          <p className="truncate text-[10px] text-[#cbbca1]">
            Conta própria do jogo · Online ativo
          </p>
        </div>
        <div className="flex shrink-0 rounded-lg border border-[#5e482e] bg-[#140e09] p-0.5 text-[10px] font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-md px-2.5 py-1 transition ${
              mode === 'login' ? 'bg-[#b58333] text-[#1b1209]' : 'text-[#d4c5ab] hover:text-[#faf2e1]'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-md px-2.5 py-1 transition ${
              mode === 'register' ? 'bg-[#b58333] text-[#1b1209]' : 'text-[#d4c5ab] hover:text-[#faf2e1]'
            }`}
          >
            Criar
          </button>
        </div>
      </div>

      {/* Super compact 2-field form — fits 100% even on short 320px landscape phones! */}
      <form noValidate onSubmit={handleSubmit} className="mt-2 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <label className="relative flex min-w-0 items-center">
            <UserRound className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[#a99473]" />
            <input
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={24}
              placeholder="Usuário"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-9 w-full min-w-0 rounded-lg border border-[#6b5239] bg-[#140e09] pl-7 pr-2 text-[11px] text-[#f4ecdd] placeholder-[#8f7d64] focus:border-[#e0b564] focus:outline-none"
            />
          </label>
          <label className="relative flex min-w-0 items-center">
            <Lock className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[#a99473]" />
            <input
              type={showPass ? 'text' : 'password'}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              maxLength={64}
              placeholder="Senha (4+)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-9 w-full min-w-0 rounded-lg border border-[#6b5239] bg-[#140e09] pl-7 pr-7 text-[11px] text-[#f4ecdd] placeholder-[#8f7d64] focus:border-[#e0b564] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="absolute right-1.5 flex h-6 w-6 items-center justify-center rounded text-[#a99473] hover:text-[#faf2e1]"
              aria-label={showPass ? 'Esconder senha' : 'Mostrar senha'}
            >
              {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </label>
        </div>

        {error && (
          <p
            role="alert"
            className="break-words rounded-md border border-[#d15b47]/80 bg-[#401b15]/95 px-2 py-1 text-[10px] leading-snug text-[#ffd9d1]"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="h-9 w-full rounded-lg border-2 border-[#ebd08e] bg-[#b58333] text-xs font-bold text-[#1b1209] shadow-lg transition hover:bg-[#c8943d] active:scale-[0.98] disabled:opacity-60"
        >
          {busy
            ? 'Aguarde...'
            : mode === 'register'
            ? 'Criar Conta e Continuar'
            : 'Entrar no Jogo'}
        </button>

        <p className="text-center text-[9px] leading-tight text-[#b7a588]">
          {mode === 'register'
            ? 'Sem e-mail nem Google — só escolha seu usuário e senha!'
            : 'Digite seu usuário e senha criados no jogo.'}
        </p>
      </form>
    </div>
  );
}
