import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import LogoutIcon from '@mui/icons-material/Logout';
import LoginIcon from '@mui/icons-material/Login';
import Tooltip from '@mui/material/Tooltip';
import { MainSiteLink } from '../../../components';

function Navbar({ logUserOut, token, user, cartQuantities }) {
  const navigate = useNavigate();

  function calculateCartAmount() {
    const keys = Object.keys(cartQuantities);
    let total = 0;

    if (keys.length === 0) {
      return 0;
    }

    keys.forEach((key) => {
      total += cartQuantities[key].quantity;
    });
    return total;
  }

  const cartAmount = calculateCartAmount();

  return (
    <div id='Navbar'>
      <div className='sub-navbar' id='left-navbar'>
        <ArrowBackIcon
          className='navbar-icon'
          onClick={() => {
            navigate(-1);
          }}
        />
        <Link to='/scents' className='TitleLink'>
          Makes Scents
        </Link>
      </div>
      <div className='sub-navbar' id='mid-navbar'>
        <Link to='/scents' className='navLink'>
          Store
        </Link>
        {token && (
          <Link to='/scents/profile' className='navLink'>
            Profile
          </Link>
        )}
        {user.is_admin && (
          <Link to='/scents/admin-users' className='navLink'>
            Admin
          </Link>
        )}
      </div>
      <div className='sub-navbar' id='right-navbar'>
        {token ? (
          <>
            <Tooltip title='Log Out'>
              <button
                type='button'
                className='navbar-action'
                aria-label='Log Out'
                onClick={logUserOut}
              >
                <LogoutIcon className='navbar-icon' />
              </button>
            </Tooltip>
            <div id='shopping-cart-icon-container'>
              {cartAmount === 0 ? null : (
                <div id='shopping-cart-number'>
                  {cartAmount > 9 ? '9+' : cartAmount}
                </div>
              )}
              <Tooltip title='Cart'>
                <Link to='/scents/cart' className='navbar-action' aria-label='Cart'>
                  <ShoppingCartIcon className='navbar-icon' />
                </Link>
              </Tooltip>
            </div>
          </>
        ) : (
          <Tooltip title='Log In'>
            <Link to='/login?next=/scents' className='navbar-action' aria-label='Log In'>
              <LoginIcon className='navbar-icon' />
            </Link>
          </Tooltip>
        )}
        <MainSiteLink />
      </div>
    </div>
  );
}

export default Navbar;
