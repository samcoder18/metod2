import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { AuthProvider, useAuth } from "./auth/AuthContext";
import { ToastProvider } from "./components/ui/Toast";
import LoginPage from "./pages/LoginPage";
import ManageBookingPage from "./pages/public/ManageBookingPage";
import PublicMasterPage from "./pages/public/PublicMasterPage";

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
          {/* Заглушка до задачи 11 — без неё цикл редиректов /app ↔ /onboarding */}
          <Route path="/onboarding" element={<RequireAuth><p>Онбординг</p></RequireAuth>} />
          <Route path="/app/*" element={<RequireAuth><p>Кабинет</p></RequireAuth>} />
          {/* /:slug до catch-all: статические сегменты React Router ранжирует выше */}
          <Route path="/booking/:token" element={<ManageBookingPage />} />
          <Route path="/:slug" element={<PublicMasterPage />} />
          <Route path="*" element={<Navigate to="/app/calendar" replace />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}
