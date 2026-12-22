import React from 'react';
import { ParentDashboard } from './components/ParentDashboard';
import { FamilyLanding } from './components/FamilyLanding';
import { AdminPage } from './components/AdminPage';

/**
 * Egyszerű útvonalválasztó (nincs külön router könyvtár):
 *
 *   /cs/<csaladnev-kod>  → az adott család szülői felülete
 *   /admin               → admin oldal (családok, hibabejelentések)
 *   minden más           → kezdőoldal: új család regisztrálása vagy link megnyitása
 */
export default function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';

  if (path === '/admin') {
    return <AdminPage />;
  }

  const familyMatch = /^\/cs\/([a-zA-Z0-9-]+)$/.exec(path);
  if (familyMatch) {
    return <ParentDashboard familySlug={familyMatch[1].toLowerCase()} />;
  }

  return <FamilyLanding />;
}
