export type Account = { id: number; username: string; isAdmin: boolean };
type AuthResponse = { token?: string; account?: Account; message?: string };

async function submit(path: string, body: Record<string, string>, token?: string) {
  const response = await fetch(`/api/auth/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
  const data: AuthResponse = await response.json().catch(() => ({}));
  if (!response.ok || !data.token || !data.account) {
    throw new Error(data.message || 'Authentication failed');
  }
  return { token: data.token, account: data.account };
}

export const login = (username: string, password: string) => submit('login', { username, password });
export const register = (username: string, password: string) => submit('register', { username, password });
export const changePassword = (token: string, currentPassword: string, newPassword: string) =>
  submit('password', { currentPassword, newPassword }, token);

export async function checkResetLink(token: string): Promise<string> {
  const response = await fetch('/api/auth/reset/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message);
  return data.username;
}

export const resetPassword = (token: string, password: string) => submit('reset', { token, password });

export async function getMe(token: string): Promise<Account> {
  const response = await fetch('/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error('Session expired');
  const data: { account: Account } = await response.json();
  return data.account;
}
