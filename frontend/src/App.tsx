import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { AuthProvider, useAuth } from "./auth/AuthContext";
import { ToastProvider } from "./components/ui/Toast";
import LoginPage from "./pages/LoginPage";
import OnboardingPage from "./pages/OnboardingPage";
import CabinetLayout from "./pages/cabinet/CabinetLayout";
import CalendarPage from "./pages/cabinet/CalendarPage";
import ClientDetailPage from "./pages/cabinet/ClientDetailPage";
import ClientsPage from "./pages/cabinet/ClientsPage";
import OverviewPage from "./pages/cabinet/OverviewPage";
import RequestsPage from "./pages/cabinet/RequestsPage";
import SettingsPage from "./pages/cabinet/SettingsPage";
import PrivacyPage from "./pages/PrivacyPage";
import ManageBookingPage from "./pages/public/ManageBookingPage";
import PublicMasterPage from "./pages/public/PublicMasterPage";
import ReviewPage from "./pages/public/ReviewPage";

export function RequireAuth({ children }: { children: React.ReactElement }) {
  const { profile, loading } = useAuth();
  const location = useLocation();
  if (loading) return <main className="min-h-screen" />;
  if (!profile) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!profile.slug && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/onboarding" element={<RequireAuth><OnboardingPage /></RequireAuth>} />
          <Route path="/app" element={<RequireAuth><CabinetLayout /></RequireAuth>}>
            <Route index element={<Navigate to="overview" replace />} />
            <Route path="overview" element={<OverviewPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="requests" element={<RequestsPage />} />
            <Route path="clients" element={<ClientsPage />} />
            <Route path="clients/:id" element={<ClientDetailPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          {/* /:slug до catch-all: статические сегменты React Router ранжирует выше */}
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/booking/:token" element={<ManageBookingPage />} />
          <Route path="/:slug/review/:token" element={<ReviewPage />} />
          <Route path="/:slug" element={<PublicMasterPage />} />
          <Route path="*" element={<Navigate to="/app/calendar" replace />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}
