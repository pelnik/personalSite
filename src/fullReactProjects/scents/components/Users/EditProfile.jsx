import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { editEmail } from '../../api-adapter';

function EditProfile({ token, user, setUser }) {
  const navigate = useNavigate();
  const [newEmail, setNewEmail] = useState(user.email ?? '');
  const [error, setError] = useState('');

  async function changeEmail() {
    const response = await editEmail(user.id, token, newEmail);
    if (response?.id) {
      setUser(response);
      navigate('/scents/profile');
    } else {
      setError(response?.message ?? 'Could not change your email.');
    }
  }

  return (
    <div className="formContainer">
      <h1 className="editTitle">Edit Email</h1>
      <div className="Form">
        <form
          className="defaultForm"
          onSubmit={(event) => {
            event.preventDefault();
            void changeEmail();
          }}
        >
          <label className="formLabel">
            Change Email:
            <input
              id="textBox"
              name="email"
              type="text"
              required
              value={newEmail}
              onChange={(event) => {
                setNewEmail(event.target.value);
              }}
            />
          </label>
          <button className="Button" type="submit">
            Submit
          </button>
        </form>
        {error === '' ? null : <p className="error">{error}</p>}
      </div>
    </div>
  );
}

export default EditProfile;
