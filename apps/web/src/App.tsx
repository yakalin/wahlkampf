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

export default function App() {
  return (
    <BrowserRouter>
      <ContentProvider>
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
            <Route path="*" element={<Landing />} />
          </Routes>
        </Suspense>
      </ContentProvider>
    </BrowserRouter>
  );
}
