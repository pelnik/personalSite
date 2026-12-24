import React, { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Home, NotFound, MainAbout, AboutStats } from '.';
import { LoginPage, RequireAdmin } from './Auth';
import '../css/site.css';

// Loaded on demand, so the homepage doesn't download the demo apps (and the
// MUI components they use). These import modules directly rather than through
// the barrel, which would pull everything into one chunk.
const AdminPage = lazy(() => import('./Admin/AdminPage'));
const DealsReport = lazy(() => import('./Deals/DealsReport'));
const AllDeals = lazy(() => import('./Deals/AllDeals'));
const Interests = lazy(() => import('./Deals/Interests'));
const DealsDiagnostics = lazy(() => import('./Deals/DealsDiagnostics'));
const DealFinderShowcase = lazy(() => import('./Deals/DealFinderShowcase'));
const ResetPasswordPage = lazy(() => import('./Auth/ResetPasswordPage'));
const Diagnostics = lazy(() => import('./Diagnostics/Diagnostics'));
const Snake = lazy(() => import('./portfolio/snake/Snake'));
const CwTrainer = lazy(() => import('./cw/CwTrainer'));
const JuiceboxDoc = lazy(() => import('./apiDocs/JuiceboxDoc'));
const FitnessDoc = lazy(() => import('./apiDocs/FitnessDoc'));
const StrangerMain = lazy(() => import('../fullReactProjects/stranger/src/components/StrangerMain'));
const JuiceboxMain = lazy(() => import('../fullReactProjects/juicebox/components/JuiceboxMain'));
const FitnessMain = lazy(() => import('../fullReactProjects/FitnessTrackerFrontEnd/src/components/Main'));
const ScentsMain = lazy(() => import('../fullReactProjects/scents/components/ScentsMain'));

function Main() {
  return (
    <main className="full-window">
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<MainAbout />}>
            <Route path="stats" element={<AboutStats />} />
          </Route>
          <Route path="/portfolio" element={<Home />} />
          <Route path="/snake" element={<Snake />} />
          <Route path="/stranger/*" element={<StrangerMain />} />
          <Route path="/juicebox/*" element={<JuiceboxMain />} />
          <Route path="/api/juicebox/docs" element={<JuiceboxDoc />} />
          <Route path="/api/fitness/docs" element={<FitnessDoc />} />
          <Route path="/fitness/*" element={<FitnessMain />} />
          <Route path="/scents/*" element={<ScentsMain />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/diagnostics" element={<Diagnostics />} />
          <Route path="/cw" element={<CwTrainer />} />
          <Route path="/admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
          <Route path="/deals" element={<RequireAdmin><DealsReport /></RequireAdmin>} />
          <Route path="/deals/all" element={<RequireAdmin><AllDeals /></RequireAdmin>} />
          <Route path="/deals/interests" element={<RequireAdmin><Interests /></RequireAdmin>} />
          <Route path="/deals/diagnostics" element={<RequireAdmin><DealsDiagnostics /></RequireAdmin>} />
          <Route path="/deal-finder" element={<DealFinderShowcase />} />
          <Route path="/reset" element={<ResetPasswordPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </main>
  );
}

export default Main;
