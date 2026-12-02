import { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore the session after a page refresh
  useEffect(() => {
    const token = localStorage.getItem("choirdesk_token");
    if (!token) {
      setLoading(false);
      return;
    }
    api.get("/auth/me")
      .then((res) => setUser(res.data.user))
      .catch(() => localStorage.removeItem("choirdesk_token"))
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const res = await api.post("/auth/login", { email, password });
    localStorage.setItem("choirdesk_token", res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }

  function logout() {
    localStorage.removeItem("choirdesk_token");
    setUser(null);
  }

  function updateUser(patch) {
  setUser((current) => ({ ...current, ...patch }));
}

  async function acceptTerms() {
    await api.post("/auth/accept-terms");
    setUser((current) => ({ ...current, needs_terms: false }));
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, acceptTerms, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}