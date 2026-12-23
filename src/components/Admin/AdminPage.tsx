import React, { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { NotFound, SiteContentContainer } from '..';
import { useAuth } from '../Auth';
import ServerDetails from './ServerDetails';
import { createResetLink, listAccounts, signOutAccount, type AdminAccount, type ResetLink } from './adminApi';

function Accounts({ token, adminId, logout }: { token: string; adminId: number; logout: () => void }) {
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [resetLink, setResetLink] = useState<ResetLink | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const linkInput = useRef<HTMLInputElement>(null);
  const resetUrl = resetLink ? `${window.location.origin}/reset#${resetLink.token}` : '';

  useEffect(() => {
    let active = true;
    async function loadAccounts() {
      try {
        const result = await listAccounts(token);
        if (active) setAccounts(result.accounts);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load accounts');
      }
    }
    void loadAccounts();
    return () => { active = false; };
  }, [token]);

  async function act(action: () => Promise<void>) {
    setStatus('');
    setError('');
    setPending(true);
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update account');
    } finally {
      setPending(false);
    }
  }

  function issueLink(id: number) {
    void act(async () => {
      setResetLink(await createResetLink(token, id));
    });
  }

  function signOut(id: number) {
    void act(async () => {
      const { account } = await signOutAccount(token, id);
      if (id === adminId) logout();
      else setStatus(`Signed out ${account.username} everywhere.`);
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(resetUrl);
    } catch {
      linkInput.current?.select();
    }
  }

  return (
    <section>
      <h2>Accounts</h2>
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      {resetLink && (
        <div className="admin-reset-link" role="status">
          <p>Reset link for {resetLink.username}, valid until {new Date(resetLink.expiresAt).toLocaleString()}.</p>
          <div>
            <input aria-label="Reset link" readOnly ref={linkInput} value={resetUrl} />
            <button type="button" onClick={copyLink}>Copy</button>
          </div>
        </div>
      )}
      <div className="admin-table">
        <table>
          <thead>
            <tr><th scope="col">Username</th><th scope="col">Created</th><th scope="col">Admin</th><th scope="col">Actions</th></tr>
          </thead>
          <tbody>
            {accounts.map(({ id, username, createdAt, isAdmin }) => (
              <tr key={id}>
                <th scope="row">{username}</th>
                <td><time dateTime={createdAt}>{new Date(createdAt).toLocaleDateString()}</time></td>
                <td>{isAdmin ? 'Yes' : ''}</td>
                <td>
                  <div className="admin-actions">
                    <button type="button" disabled={pending} onClick={() => issueLink(id)}>Reset link</button>
                    <button type="button" disabled={pending} onClick={() => signOut(id)}>Sign out everywhere</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function AdminPage() {
  const { token, account, logout } = useAuth();
  useEffect(() => { document.title = 'Admin - Matthew Pelnik'; }, []);

  if (!token) return <Navigate to="/login?next=/admin" replace />;
  if (!account) return null;
  if (!account.isAdmin) return <NotFound />;

  return (
    <SiteContentContainer>
      <div className="admin-page">
        <h1>Admin</h1>
        <Accounts token={token} adminId={account.id} logout={logout} />
        <ServerDetails token={token} />
      </div>
    </SiteContentContainer>
  );
}
