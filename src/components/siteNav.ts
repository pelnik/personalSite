export type NavItem = { label: string; to: string };

// The site menu, in order. Add a section here to list it in the menu.
export const SITE_NAV: NavItem[] = [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/about' },
  { label: 'Diagnostics', to: '/diagnostics' },
];
