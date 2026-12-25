/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { TimelinePage } from './pages/TimelinePage';
import { GoldenHistoryPage } from './pages/GoldenHistoryPage';
import { LibraryPage } from './pages/LibraryPage';
import { ReferencesPage } from './pages/ReferencesPage';
import { InnovationPage } from './pages/InnovationPage';
import { SubmitPetitionPage } from './pages/SubmitPetitionPage';
import { TrackCasePage } from './pages/TrackCasePage';
import { CitizenPortalPage } from './pages/CitizenPortalPage';
import { StaffLoginPage } from './pages/StaffLoginPage';
import { OfficerDashboardPage } from './pages/OfficerDashboardPage';
import { AuthorPage } from './pages/AuthorPage';
import { ContestConnectPage } from './pages/ContestConnectPage';

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/dau-an-60-nam" element={<TimelinePage />} />
              <Route path="/nhung-trang-su-vang" element={<GoldenHistoryPage />} />
              <Route path="/thu-vien-so" element={<LibraryPage />} />
              <Route path="/tai-lieu" element={<ReferencesPage />} />
              <Route path="/sang-kien" element={<InnovationPage />} />
              <Route path="/tiep-nhan" element={<SubmitPetitionPage />} />
              <Route path="/cong-dan" element={<CitizenPortalPage />} />
              <Route path="/tra-cuu" element={<TrackCasePage />} />
              <Route path="/ket-noi-bai-du-thi" element={<ContestConnectPage />} />
              <Route path="/tac-gia" element={<AuthorPage />} />
              <Route path="/can-bo/dang-nhap" element={<StaffLoginPage />} />
              <Route path="/can-bo" element={<OfficerDashboardPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AppProvider>
    </AuthProvider>
  );
}
