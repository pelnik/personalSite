import React, { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { NotFound, SiteContentContainer } from '..';
import useAuth from './useAuth';

// Shows a page only to admins. It just hides the page: the API checks every
// request itself.
export default function RequireAdmin({ children }: { children: ReactNode }) {
  const { token, account } = useAuth();
  const { pathname, search } = useLocation();

  if (!token) return <Navigate to={`/login?next=${pathname}${encodeURIComponent(search)}`} replace />;
  if (!account) return <SiteContentContainer><p>Loading…</p></SiteContentContainer>;
  if (!account.isAdmin) return <NotFound />;
  return children;
}
