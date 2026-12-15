import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { FontaineTvPage } from './game/FontaineTvPage';
import { PlayPage } from './game/PlayPage';
import { AuthorPage } from './game/AuthorPage';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<FontaineTvPage />} />
        <Route path="/play" element={<PlayPage />} />
        <Route path="/author" element={<AuthorPage />} />
        <Route path="*" element={<FontaineTvPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
