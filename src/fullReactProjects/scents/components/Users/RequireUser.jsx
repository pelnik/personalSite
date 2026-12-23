import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Spinner } from '..';

// Wraps the pages that need a signed-in user, and brings them back after login.
function RequireUser({ token, user, loading, children }) {
  const { pathname, search } = useLocation();

  if (!token) {
    const next = encodeURIComponent(pathname + search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (loading) {
    return (
      <div className="full-loading-screen">
        <Spinner size="4em" />
      </div>
    );
  }
  // Without a profile, ScentsMain shows why above the page.
  return user.id ? children : null;
}

export default RequireUser;
