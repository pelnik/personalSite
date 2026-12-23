import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { editUserStatus } from '../../api-adapter';

// The user comes from the admin page's link, so it's missing on a direct visit.
function EditUser({ token }) {
  const { state: user } = useLocation();

  return user ? (
    <EditUserForm token={token} user={user} />
  ) : (
    <Navigate to="/scents/admin-users" replace />
  );
}

function EditUserForm({ token, user }) {
  const navigate = useNavigate();
  const [newIsActive, setNewIsActive] = useState(user.is_active);
  const [newIsAdmin, setNewIsAdmin] = useState(user.is_admin);

  async function changeUserStatus(id, is_active, is_admin) {
    try {
      await editUserStatus(id, token, is_active, is_admin);
      setNewIsActive(false);
      setNewIsAdmin(false);
      navigate('/scents/admin-users');
    } catch (error) {
      console.error(error);
    }
  }

  return (
    <div className="formContainer">
      <h1 className="EditUserPageTitle">Edit User Status </h1>
      <div className="EditUserCard">
        <h2 className="EditUserInfo">
          Name: <span className="Info">{user.name}</span>
        </h2>
        <h3 className="EditUserInfo">
          Username: <span className="Info">{user.username}</span>
        </h3>
        <h3 className="EditUserInfo">
          Email: <span className="Info">{user.email}</span>
        </h3>
        {user.is_admin ? (
          <h3 className="EditUserInfo">
            Role: <span className="Info">Admin</span>
          </h3>
        ) : (
          <h3 className="EditUserInfo">
            Role: <span className="Info">User</span>
          </h3>
        )}
        {user.is_active ? (
          <h3 className="EditUserInfo">Active</h3>
        ) : (
          <h3 className="EditUserInfo">Inactive</h3>
        )}
      </div>
      <form
        className="defaultForm"
        onSubmit={(event) => {
          event.preventDefault();
          changeUserStatus(user.id, newIsActive, newIsAdmin);
        }}
      >
        <div className="checkboxes">
          <label id="checkboxLabel">
            Active:
            <input
              className="inputtext"
              name="isActive"
              type="checkbox"
              value={newIsActive}
              checked={newIsActive}
              onChange={() => {
                setNewIsActive(!newIsActive);
              }}
            />
          </label>
          <label id="checkboxLabel">
            Admin:
            <input
              className="inputtext"
              name="isAdmin"
              type="checkbox"
              value={newIsAdmin}
              checked={newIsAdmin}
              onChange={() => {
                setNewIsAdmin(!newIsAdmin);
              }}
            />
          </label>
        </div>
        <button className="Button" type="submit">
          Submit
        </button>
      </form>
    </div>
  );
}

export default EditUser;
