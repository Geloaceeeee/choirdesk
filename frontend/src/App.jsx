import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import AppLayout from "./components/AppLayout";
import LoginPage from "./pages/LoginPage";
import TermsPage from "./pages/TermsPage";
import DashboardPage from "./pages/DashboardPage";
import MembersPage from "./pages/MembersPage";
import RepertoirePage from "./pages/RepertoirePage";
import RehearsalsPage from "./pages/RehearsalsPage";
import AttendancePage from "./pages/AttendancePage";
import InventoryPage from "./pages/InventoryPage";
import ActivityLogsPage from "./pages/ActivityLogsPage";
import ReportsPage from "./pages/ReportsPage";
import ProfilePage from "./pages/ProfilePage";
import MySchedulePage from "./pages/MySchedulePage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/terms" element={<TermsPage />} />

          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/my-schedule" element={<MySchedulePage />} />
            <Route path="/repertoire" element={<RepertoirePage />} />

            <Route
              path="/members"
              element={
                <ProtectedRoute roles={["admin", "officer"]}>
                  <MembersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/rehearsals"
              element={
                <ProtectedRoute roles={["admin", "officer", "secretary"]}>
                  <RehearsalsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/attendance"
              element={
                <ProtectedRoute roles={["admin", "secretary"]}>
                  <AttendancePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inventory"
              element={
                <ProtectedRoute roles={["admin", "officer", "custodian"]}>
                  <InventoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute roles={["admin", "officer", "secretary"]}>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/logs"
              element={
                <ProtectedRoute roles={["admin"]}>
                  <ActivityLogsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<p className="p-8">Page not found.</p>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}