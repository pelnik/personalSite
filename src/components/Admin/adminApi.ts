import type { Account } from '../Auth/authApi';

export type AdminAccount = Account & { createdAt: string };
export type ResetLink = { username: string; token: string; expiresAt: string };

async function request<T>(token: string, path: string, method = 'GET'): Promise<T> {
  const response = await fetch(`/api/admin/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message);
  return data;
}

export const listAccounts = (token: string) =>
  request<{ accounts: AdminAccount[] }>(token, 'accounts');
export const createResetLink = (token: string, id: number) =>
  request<ResetLink>(token, `accounts/${id}/reset-link`, 'POST');
export const signOutAccount = (token: string, id: number) =>
  request<{ account: Account }>(token, `accounts/${id}/sign-out`, 'POST');

export type AdminDiagnostics = {
  hostname: string;
  networkAddresses: { interface: string; family: string; address: string }[];
  pm2: { id: number; restarts: number | null } | null;
  nodeEnv: string | null;
  env: Record<string, boolean>;
  databasePools: Record<string, { total: number; idle: number; waiting: number }>;
  activeResources: number;
  postgresVersions: Record<string, string | null>;
};

export const fetchAdminDiagnostics = (token: string) =>
  request<AdminDiagnostics>(token, 'diagnostics');
