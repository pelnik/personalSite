import React from 'react';
import { useAuth } from '../../../../components/Auth';
import LogoutIcon from '@mui/icons-material/Logout';
import Tooltip from '@mui/material/Tooltip';

function NavbarUser() {
  const { logout } = useAuth();
  return (
    <div className="navbar-user" id="navbar-user-container">
      <Tooltip title="Log Out">
        <button type="button" aria-label="Log Out" onClick={logout}>
          <LogoutIcon className="navbar-icons" />
        </button>
      </Tooltip>
    </div>
  );
}

export default NavbarUser;
