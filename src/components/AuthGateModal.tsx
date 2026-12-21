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

function translateAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'O login por e-mail/senha ainda não está ativado no Firebase Console (Authentication → Sign-in method). Use Google ou ative E-mail/senha lá.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado. Tente entrar na aba Entrar.';
    case 'auth/weak-password':
      return 'A senha precisa ter pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Digite um endereço de e-mail válido.';
    case 'auth/popup-closed-by-user':
      return 'Janela de login fechada antes de concluir.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela do Google. Permita pop-ups e tente novamente.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    case 'auth/network-request-failed':
      return 'Sem conexão com a internet. Verifique sua rede e tente novamente.';
    default:
      return 'Não foi possível autenticar agora. Tente novamente.';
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
    setBusy(true);
    setError(null);
    setInfo(null);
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
    if (!cleanEmail || !password) {
      setError('Preencha e-mail e senha.');
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await sendEmailVerification(cred.user);
        setInfo('Enviamos um link de confirmação para o seu e-mail. Aceite lá e volte aqui!');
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
        // Refresh ID token so Firestore rules see email_verified: true immediately
        await fresh.getIdToken(true);
        onVerified(fresh);
      } else {
        setError('Ainda não detectamos a confirmação. Abra seu e-mail, clique no link e tente novamente.');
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
      setInfo('Novo link de confirmação enviado! Confira sua caixa de entrada e spam.');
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
      <div className="mt-4 w-full max-w-md rounded-xl border-2 border-[#a87f3d]/80 bg-[#1d140d]/95 p-4 text-left text-[#f4ecdd] shadow-2xl shop-panel-in">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#a87f3d]/60 bg-[#2c1f14]">
            <Mail className="h-5 w-5 text-[#e6ba62]" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold leading-tight text-[#faf2e1]">
              Confirme seu e-mail
            </h2>
            <p className="text-[11px] text-[#cbbca1]">
              Enviamos um aviso para <span className="font-semibold text-[#f3ebdc]">{unverifiedUser.email}</span>
            </p>
          </div>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-[#e5dac4]">
          Abra sua caixa de entrada (ou spam), clique no link de confirmação e volte aqui para criar seu pescador e jogar.
        </p>

        {error && (
          <p className="mt-2 rounded-lg border border-[#b04b38]/60 bg-[#3d1c16]/85 px-2.5 py-1.5 text-[11px] text-[#ffd4cb]">
            {error}
          </p>
        )}
        {info && (
          <p className="mt-2 rounded-lg border border-[#5ba373]/60 bg-[#163020]/85 px-2.5 py-1.5 text-[11px] text-[#c2f0d0]">
            {info}
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleCheckVerified}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#e0b564] bg-[#b58333] px-3 text-xs font-bold text-[#1b1209] transition hover:bg-[#c8943d] disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            Já confirmei
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleResend}
            className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#7d6340] bg-[#2e2217] px-3 text-xs font-semibold text-[#f2e8d4] transition hover:bg-[#3d2d1e] disabled:opacity-60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reenviar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSignOut}
            className="flex h-10 items-center justify-center gap-1 rounded-lg border border-[#5c4630] bg-[#241a12] px-2.5 text-xs font-medium text-[#cbbca1] hover:bg-[#332419]"
            title="Sair"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 w-full max-w-md rounded-xl border-2 border-[#a87f3d]/80 bg-[#1d140d]/95 p-4 text-left text-[#f4ecdd] shadow-2xl shop-panel-in">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold leading-tight text-[#faf2e1]">
            Entrar no Rio Selvagem
          </h2>
          <p className="text-[11px] text-[#cbbca1]">
            Crie sua conta para salvar seu progresso e skin
          </p>
        </div>
        <div className="flex rounded-lg border border-[#5e482e] bg-[#140e09] p-0.5 text-[11px] font-semibold">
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

      {/* Google Login */}
      <button
        type="button"
        disabled={busy}
        onClick={handleGoogleSignIn}
        className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e8] text-xs font-bold text-[#211710] shadow transition hover:bg-white active:scale-[0.99] disabled:opacity-60"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </svg>
        Continuar com Google
      </button>

      <div className="my-2.5 flex items-center gap-2 text-[10px] uppercase tracking-wider text-[#9c896d]">
        <div className="h-px flex-1 bg-[#4d3926]" />
        ou e-mail
        <div className="h-px flex-1 bg-[#4d3926]" />
      </div>

      {/* Email / Password Form */}
      <form onSubmit={handleEmailSubmit} className="space-y-2">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="email"
            autoComplete="email"
            placeholder="Seu e-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-9 rounded-lg border border-[#6b5239] bg-[#140e09] px-2.5 text-xs text-[#f4ecdd] placeholder-[#8f7d64] focus:border-[#e0b564] focus:outline-none"
          />
          <input
            type="password"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            placeholder="Senha (mín. 6)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-9 rounded-lg border border-[#6b5239] bg-[#140e09] px-2.5 text-xs text-[#f4ecdd] placeholder-[#8f7d64] focus:border-[#e0b564] focus:outline-none"
          />
        </div>

        {error && (
          <p className="rounded-lg border border-[#b04b38]/60 bg-[#3d1c16]/85 px-2.5 py-1.5 text-[11px] leading-snug text-[#ffd4cb]">
            {error}
          </p>
        )}
        {info && (
          <p className="rounded-lg border border-[#5ba373]/60 bg-[#163020]/85 px-2.5 py-1.5 text-[11px] leading-snug text-[#c2f0d0]">
            {info}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="h-10 w-full rounded-lg border border-[#e0b564] bg-[#2e573b] text-xs font-bold text-[#f4f8ee] transition hover:bg-[#386b48] active:scale-[0.99] disabled:opacity-60"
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
