import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { ContentProvider } from './lib/content';
import { DraftBanner } from './ui';

const Landing = lazy(() => import('./routes/Landing'));
const Hall = lazy(() => import('./routes/Hall'));
const Room = lazy(() => import('./routes/Room'));
const Results = lazy(() => import('./routes/Results'));
const Methodik = lazy(() => import('./routes/Methodik'));
const Quellen = lazy(() => import('./routes/Quellen'));
const Datenschutz = lazy(() => import('./routes/Datenschutz'));
const Host = lazy(() => import('./routes/Host'));
const Join = lazy(() => import('./routes/Join'));
const Play = lazy(() => import('./routes/Play'));
const Showdown = lazy(() => import('./routes/Showdown'));
const Plenary = lazy(() => import('./routes/Plenary'));
const WorldCanvas = lazy(() => import('./features/world3d/WorldCanvas'));

export default function App() {
  return (
    <BrowserRouter>
      <ContentProvider>
        {/* Persistente 3D-Welt hinter allen Routen (rendert nichts, wenn 3D deaktiviert ist) */}
        <Suspense fallback={null}>
          <WorldCanvas />
        </Suspense>
        <DraftBanner />
        <Suspense fallback={<div className="grid min-h-dvh place-items-center text-muted">Lädt …</div>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/tour" element={<Hall />} />
            <Route path="/raum/:topicId" element={<Room />} />
            <Route path="/ergebnis" element={<Results />} />
            <Route path="/methodik" element={<Methodik />} />
            <Route path="/quellen" element={<Quellen />} />
            <Route path="/datenschutz" element={<Datenschutz />} />
            <Route path="/host" element={<Host />} />
            <Route path="/join/:code?" element={<Join />} />
            <Route path="/play" element={<Play />} />
            <Route path="/showdown" element={<Showdown />} />
            <Route path="/plenarsaal" element={<Plenary />} />
            <Route path="*" element={<Landing />} />
          </Routes>
        </Suspense>
      </ContentProvider>
    </BrowserRouter>
  );
}
