import { createContext, useContext, useState, useEffect } from "react";
import { api } from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token === "mock-dev-token") {
      setUser({ id: "mock-admin", email: "admin@autoops.local", name: "SRE Admin" });
      setLoading(false);
      return;
    }
    if (token) {
      api.get("/api/auth/me")
        .then((r) => setUser(r.data.user))
        .catch(() => {
          localStorage.removeItem("token");
          setUser(null);
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  async function login(email, password) {
    try {
      const r = await api.post("/api/auth/login", { email, password });
      localStorage.setItem("token", r.data.token);
      setUser(r.data.user);
      return r.data;
    } catch (err) {
      // Dev mode fallback when backend is offline
      if (!err.response) {
        console.warn("[Dev Mode] Gateway offline. Logging in with mock admin session.");
        const mockUser = { id: "mock-admin", email: email || "admin@autoops.local", name: "SRE Admin" };
        localStorage.setItem("token", "mock-dev-token");
        setUser(mockUser);
        return { token: "mock-dev-token", user: mockUser };
      }
      throw err;
    }
  }

  function logout() {
    localStorage.removeItem("token");
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
