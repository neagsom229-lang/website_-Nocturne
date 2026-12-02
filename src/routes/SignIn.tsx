import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { useAuth } from '../auth/AuthContext';
import { apiUrl } from '../lib/apiBase';

export function SignIn() {
  const { signInWithEmail, signInWithGoogle, signInWithFacebook, resendVerificationEmail } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const destination = searchParams.get('redirect') || searchParams.get('from') || '/tapes';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [magicSent, setMagicSent] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await signInWithEmail(email, password);
      navigate(destination, { replace: true });
    } catch (err: unknown) {
      const errorObj = err as Error & { code?: string; message?: string };
      const code = errorObj?.code || (errorObj?.message?.includes('verify') ? 'email_not_verified' : 'invalid_credentials');
      const message = errorObj?.message || 'That didn’t work. Please check your email and password.';
      setError({ message, code });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMagicLink() {
    if (!email) {
      setError({ message: 'Please enter your email address first for a magic link.' });
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/magic-link'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not send magic link');
      }
      setMagicSent(true);
    } catch (err: unknown) {
      setError({ message: (err as Error)?.message || 'Could not send magic link' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendVerification() {
    if (!email) return;
    setResending(true);
    try {
      await resendVerificationEmail(email);
      setResendSuccess(true);
    } catch (err: unknown) {
      setError({ message: (err as Error)?.message || 'Could not resend verification email.' });
    } finally {
      setResending(false);
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setError({ message: (err as Error)?.message || 'Could not start Google sign-in.' });
    }
  }

  async function handleFacebookSignIn() {
    setError(null);
    try {
      await signInWithFacebook();
    } catch (err: unknown) {
      setError({ message: (err as Error)?.message || 'Could not start Facebook sign-in.' });
    }
  }

  if (error?.code === 'email_not_verified') {
    return (
      <main className="auth-page">
        <div className="tp-fx auth-page__fx" aria-hidden="true" />
        <Link to="/" className="nav__logo auth-brand"><span className="dot dot--live" aria-hidden="true" /> BEDROOM POP</Link>
        <section className="auth-card" aria-labelledby="verify-prompt-title">
          <span className="auth-card__lamp" aria-hidden="true">✦</span>
          <h1 id="verify-prompt-title" className="t-h1">Verify your email</h1>
          <p className="t-small t-mute auth-form__hint">
            Your account exists, but your email hasn't been verified yet. Check your inbox or resend the verification link.
          </p>
          {resendSuccess ? (
            <p className="t-small auth-form__success" role="status" aria-live="polite">Verification email resent successfully!</p>
          ) : null}
          <div className="auth-form__actions">
            <button
              type="button"
              className="btn btn--primary auth-form__submit"
              onClick={() => void handleResendVerification()}
              disabled={resending}
            >
              {resending ? 'Sending...' : 'Resend verification email'}
            </button>
            <button
              type="button"
              className="btn auth-link-btn"
              onClick={() => setError(null)}
            >
              ← Back to sign in
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="tp-fx auth-page__fx" aria-hidden="true" />
      <Link to="/" className="nav__logo auth-brand"><span className="dot dot--live" aria-hidden="true" /> BEDROOM POP</Link>
      <section className="auth-card" aria-labelledby="signin-title">
        <span className="auth-card__lamp" aria-hidden="true">✦</span>
        <h1 id="signin-title" className="t-h1">Welcome back</h1>
        <p className="t-small t-mute">Step into your room. The night is long.</p>

        {error && <p className="auth-form__error" role="alert">{error.message}</p>}
        {magicSent && <p className="t-small auth-form__success" role="status" aria-live="polite">Magic link sent! Check your email.</p>}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-field">
            <label className="auth-label" htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              className="input auth-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <div className="auth-field">
            <div className="auth-form__label-row">
              <label className="auth-label" htmlFor="password">Password</label>
              <Link to="/auth/forgot-password" className="t-small auth-link">Forgot?</Link>
            </div>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              className="input auth-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
            />
          </div>
          <button type="submit" className="btn btn--primary auth-form__submit" disabled={submitting}>
            {submitting ? 'Stepping inside...' : 'Sign in'}
            <Icon name="arrow-right" size={16} />
          </button>
          <div className="auth-form__actions-row">
            <button
              type="button"
              className="btn btn--secondary auth-form__magic"
              onClick={() => void handleMagicLink()}
              disabled={submitting}
            >
              Send Magic Link
            </button>
          </div>
        </form>

        <div className="auth-divider"><span>or continue with</span></div>

        <div className="auth-providers">
          <button type="button" className="btn btn--provider" onClick={() => void handleGoogleSignIn()}>
            <Icon name="star" size={16} /> Google
          </button>
          <button type="button" className="btn btn--provider" onClick={() => void handleFacebookSignIn()}>
            <Icon name="heart" size={16} /> Facebook
          </button>
        </div>

        <div className="auth-footer auth-footer--spaced">
          <p className="t-small t-mute">
            Don't have a room yet? <Link to="/auth/register" className="auth-link">Create one</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
