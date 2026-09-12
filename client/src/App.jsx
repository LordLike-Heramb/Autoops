import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { ToastContainer } from "./components/ui";
import { useEffect } from "react";
import { getSocket } from "./lib/api";
import { playCrashSound, playHealedSound } from "./lib/sounds";
import Layout from "./components/layout/Layout";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import MonitorPage from "./pages/MonitorPage";
import HistoryPage from "./pages/HistoryPage";

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="h-screen flex items-center justify-center bg-background text-foreground">
      <div className="flex items-center gap-3 text-muted-foreground">
        <div className="w-5 h-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span className="text-sm font-medium">Loading AutoOps...</span>
      </div>
    </div>
  );
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  // Global sound effects wired to socket events
  useEffect(() => {
    const socket = getSocket();
    const onCrash  = () => playCrashSound();
    const onHealed = () => playHealedSound();
    socket.on("incident:new",    onCrash);
    socket.on("incident:healed", onHealed);
    return () => { socket.off("incident:new", onCrash); socket.off("incident:healed", onHealed); };
  }, []);

  return (
    <AuthProvider>
      <ToastContainer />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="monitor" element={<MonitorPage />} />
          <Route path="history" element={<HistoryPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
