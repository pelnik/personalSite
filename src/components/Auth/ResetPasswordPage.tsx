import React, { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SiteContentContainer } from '..';
import { useAuth } from '.';
import { checkResetLink } from './authApi';

export default function ResetPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { resetPassword } = useAuth();
  const [resetToken] = useState(() => location.hash.slice(1));
  const [username, setUsername] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(!resetToken);
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { document.title = 'Reset password - Matthew Pelnik'; }, []);

  useEffect(() => {
    if (location.hash) void navigate('/reset', { replace: true });
  }, [location.hash, navigate]);

  useEffect(() => {
    if (!resetToken) return;
    let active = true;
    async function check() {
      try {
        const name = await checkResetLink(resetToken);
        if (active) setUsername(name);
      } catch {
        if (active) setInvalid(true);
      }
    }
    void check();
    return () => { active = false; };
  }, [resetToken]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      await resetPassword(resetToken, password);
      void navigate('/', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reset password');
      setPending(false);
    }
  }

  if (!invalid && username === null) return null;

  return (
    <SiteContentContainer>
      <section className="login-page">
        {invalid ? <p role="alert">This reset link is invalid or has expired.</p> : (
          <>
            <h1>Reset password</h1>
            <p>Set a new password for {username}</p>
            <form onSubmit={submit}>
              <label htmlFor="reset-password">New password</label>
              <input id="reset-password" type="password" autoComplete="new-password" minLength={8} required
                value={password} onChange={(event) => setPassword(event.target.value)} />
              <button type="submit" disabled={pending}>Set password</button>
              {error && <p role="alert">{error}</p>}
            </form>
          </>
        )}
      </section>
    </SiteContentContainer>
  );
}
