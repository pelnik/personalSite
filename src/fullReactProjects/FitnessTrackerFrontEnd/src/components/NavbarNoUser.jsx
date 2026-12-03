import React from 'react';
import { Link } from 'react-router-dom';
import LoginIcon from '@mui/icons-material/Login';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import Tooltip from '@mui/material/Tooltip';

function NavbarNoUser() {
  return (
    <div className="navbar-user" id="navbar-no-user-container">
      <Tooltip title="Log In">
        <Link to="/login?next=/fitness/my-routines" aria-label="Log In">
          <LoginIcon className="navbar-icons" />
        </Link>
      </Tooltip>
      <Tooltip title="Register">
        <Link to="/fitness/users/register" aria-label="Register">
          <PersonAddIcon className="navbar-icons" />
        </Link>
      </Tooltip>
    </div>
  );
}

export default NavbarNoUser;
