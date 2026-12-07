import React, { useState, type FormEvent } from 'react';
import { useAuth } from '.';

export default function ChangePasswordForm() {
  const { changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setChanged(false);
    setError('');
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setChanged(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not change password');
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <h2>Change password</h2>
      <form onSubmit={submit}>
        <label htmlFor="current-password">Current password</label>
        <input id="current-password" type="password" autoComplete="current-password" required
          value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
        <label htmlFor="new-password">New password</label>
        <input id="new-password" type="password" autoComplete="new-password" minLength={8} required
          value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
        <button type="submit" disabled={pending}>Change password</button>
        {changed && <p role="status">Password changed. Your other sessions have been signed out.</p>}
        {error && <p role="alert">{error}</p>}
      </form>
    </section>
  );
}
