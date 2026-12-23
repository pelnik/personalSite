import React from 'react';
import CircularProgress from '@mui/material/CircularProgress';

function Spinner({ size, color = '#db7c5a', label = 'oval-loading' }) {
  return <CircularProgress size={size} sx={{ color }} aria-label={label} />;
}

export default Spinner;
