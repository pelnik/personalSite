import React from 'react';
import { Link } from 'react-router-dom';

// The way back to the main site from a demo app, which has its own navbar
// instead of SiteHeader. Text only: the demos already use a back arrow for
// "previous page" and a house for their own home. Each demo's CSS styles it.
function MainSiteLink() {
  return (
    <Link to="/" className="main-site-link">
      pelnik.dev
    </Link>
  );
}

export default MainSiteLink;
