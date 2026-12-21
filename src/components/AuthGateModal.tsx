import { useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { CheckCircle2, LogOut, Mail, RefreshCw } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

interface AuthGateModalProps {
  unverifiedUser: User | null;
  onVerified: (user: User) => void;
}

function isEmbeddedWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /\bwv\b|Android.*Version\/[\d.]+.*Chrome\/[\d.]+ Mobile/i.test(ua);
}

function translateAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Login por e-mail/senha desativado no Firebase Console (Authentication → Sign-in method). Use Google ou ative E-mail/senha lá.';
    case 'auth/unauthorized-domain':
      return `Domínio não autorizado no Firebase (${host || 'atual'}). Adicione em Authentication → Settings → Authorized domains.`;
    case 'auth/operation-not-supported-in-this-environment':
      return 'Este aplicativo bloqueia janela do Google. Entre com E-mail e senha ou abra o jogo pelo Chrome.';
    case 'auth/web-storage-unsupported':
      return 'Armazenamento local bloqueado no navegador. Ative cookies para entrar.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já existe. Mude para a aba Entrar.';
    case 'auth/weak-password':
      return 'A senha precisa ter pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Digite um e-mail válido.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Janela do Google fechada antes de concluir.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela do Google. Permita pop-ups ou use E-mail e senha.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde um minuto e tente novamente.';
    case 'auth/network-request-failed':
      return 'Sem conexão com a internet. Verifique sua rede.';
    case 'auth/internal-error':
      return `Erro interno ao conectar com o login (${code}). Tente novamente ou use E-mail e senha.`;
    default:
      return code
        ? `Não foi possível entrar agora (${code}).`
        : 'Não foi possível autenticar agora. Tente novamente.';
  }
}

export function AuthGateModal({ unverifiedUser, onVerified }: AuthGateModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    if (isEmbeddedWebView()) {
      setError(
        'O Google bloqueia login dentro de APK WebView. Entre com E-mail e senha aqui ou abra o jogo pelo Chrome.'
      );
      return;
    }
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        onVerified(cred.user);
      }
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Digite um e-mail válido.');
      return;
    }
    if (password.length < 6) {
      setError('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await sendEmailVerification(cred.user).catch(() => {});
        setInfo('Conta criada! Enviamos um link para o seu e-mail. Aceite lá e toque em "Já confirmei".');
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        if (cred.user.emailVerified) {
          onVerified(cred.user);
        } else {
          setInfo('Confirme seu e-mail pelo link enviado antes de entrar.');
        }
      }
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!unverifiedUser) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await reload(unverifiedUser);
      const fresh = auth.currentUser;
      if (fresh?.emailVerified) {
        await fresh.getIdToken(true);
        onVerified(fresh);
      } else {
        setError('Ainda não confirmou. Abra seu e-mail (ou spam), clique no link e tente de novo.');
      }
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!unverifiedUser) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await sendEmailVerification(unverifiedUser);
      setInfo('Novo link enviado! Confira caixa de entrada e spam.');
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setError(null);
    try {
      await signOut(auth);
    } finally {
      setBusy(false);
    }
  };

  if (unverifiedUser) {
    return (
      <div className="w-full max-w-[360px] rounded-xl border-2 border-[#a87f3d]/80 bg-[#1d140d]/95 p-3 text-left text-[#f4ecdd] shadow-2xl shop-panel-in">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#a87f3d]/60 bg-[#2c1f14]">
            <Mail className="h-4 w-4 text-[#e6ba62]" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold leading-tight text-[#faf2e1]">
              Confirme seu e-mail
            </h2>
            <p className="truncate text-[10px] text-[#cbbca1]">{unverifiedUser.email}</p>
          </div>
        </div>

        <p className="mt-2 text-[11px] leading-snug text-[#e5dac4]">
          Abra sua caixa de entrada ou spam, clique no link enviado e volte aqui para liberar o jogo.
        </p>

        {error && (
          <p className="mt-2 break-words rounded-md border border-[#b04b38]/70 bg-[#3d1c16]/90 px-2 py-1 text-[10px] leading-snug text-[#ffd4cb]">
            {error}
          </p>
        )}
        {info && (
          <p className="mt-2 break-words rounded-md border border-[#5ba373]/70 bg-[#163020]/90 px-2 py-1 text-[10px] leading-snug text-[#c2f0d0]">
            {info}
          </p>
        )}

        <div className="mt-2.5 flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleCheckVerified}
            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#e0b564] bg-[#b58333] px-2.5 text-[11px] font-bold text-[#1b1209] transition hover:bg-[#c8943d] disabled:opacity-60"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            Já confirmei
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleResend}
            className="flex h-9 items-center justify-center gap-1 rounded-lg border border-[#7d6340] bg-[#2e2217] px-2.5 text-[11px] font-semibold text-[#f2e8d4] transition hover:bg-[#3d2d1e] disabled:opacity-60"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            Reenviar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSignOut}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#5c4630] bg-[#241a12] text-[#cbbca1] hover:bg-[#332419]"
            title="Sair"
            aria-label="Sair da conta"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[360px] rounded-xl border-2 border-[#a87f3d]/80 bg-[#1d140d]/95 p-3 text-left text-[#f4ecdd] shadow-2xl shop-panel-in sm:max-w-[380px]">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-bold leading-tight text-[#faf2e1] sm:text-base">
            {mode === 'register' ? 'Criar Conta' : 'Entrar no Jogo'}
          </h2>
          <p className="truncate text-[10px] text-[#cbbca1]">Salve progresso, XP e skin</p>
        </div>
        <div className="flex shrink-0 rounded-lg border border-[#5e482e] bg-[#140e09] p-0.5 text-[10px] font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setInfo(null);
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
              setInfo(null);
            }}
            className={`rounded-md px-2.5 py-1 transition ${
              mode === 'register' ? 'bg-[#b58333] text-[#1b1209]' : 'text-[#d4c5ab] hover:text-[#faf2e1]'
            }`}
          >
            Criar
          </button>
        </div>
      </div>

      {/* Google Login */}
      <button
        type="button"
        disabled={busy}
        onClick={handleGoogleSignIn}
        className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e8] text-[11px] font-bold text-[#211710] shadow transition hover:bg-white active:scale-[0.99] disabled:opacity-60"
      >
        <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </svg>
        Continuar com Google
      </button>

      <div className="my-1.5 flex items-center gap-2 text-[9px] uppercase tracking-wider text-[#9c896d]">
        <div className="h-px flex-1 bg-[#4d3926]" />
        ou e-mail
        <div className="h-px flex-1 bg-[#4d3926]" />
      </div>

      {/* Email / Password Form — always 2 compact columns side-by-side so it fits landscape phones! */}
      <form noValidate onSubmit={handleEmailSubmit} className="space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="Seu e-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-9 w-full min-w-0 rounded-lg border border-[#6b5239] bg-[#140e09] px-2.5 text-[11px] text-[#f4ecdd] placeholder-[#8f7d64] focus:border-[#e0b564] focus:outline-none"
          />
          <input
            type="password"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            placeholder="Senha (mín. 6)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-9 w-full min-w-0 rounded-lg border border-[#6b5239] bg-[#140e09] px-2.5 text-[11px] text-[#f4ecdd] placeholder-[#8f7d64] focus:border-[#e0b564] focus:outline-none"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="break-words rounded-md border border-[#d15b47]/80 bg-[#401b15]/95 px-2 py-1 text-[10px] leading-snug text-[#ffd9d1]"
          >
            {error}
          </p>
        )}
        {info && (
          <p className="break-words rounded-md border border-[#5ba373]/75 bg-[#163020]/95 px-2 py-1 text-[10px] leading-snug text-[#c2f0d0]">
            {info}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="h-9 w-full rounded-lg border border-[#e0b564] bg-[#2e573b] text-[11px] font-bold text-[#f4f8ee] shadow transition hover:bg-[#386b48] active:scale-[0.99] disabled:opacity-60"
        >
          {busy
            ? 'Aguarde...'
            : mode === 'register'
            ? 'Criar conta com E-mail'
            : 'Entrar com E-mail'}
        </button>
      </form>
    </div>
  );
}
