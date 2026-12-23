import React, { type Ref } from 'react';
import { NavLink } from 'react-router-dom';

const PAGES = [['/deals', 'Report'], ['/deals/all', 'All listings'], ['/deals/interests', 'Interests'], ['/deals/diagnostics', 'Diagnostics']];

export default function DealsHeading({ title, ref }: { title: string; ref?: Ref<HTMLHeadingElement> }) {
  return (
    <div className="deals-heading">
      <h1 ref={ref}>{title}</h1>
      <nav className="deals-nav" aria-label="Deals">
        {PAGES.map(([to, label]) => <NavLink key={to} to={to} end>{label}</NavLink>)}
      </nav>
    </div>
  );
}
