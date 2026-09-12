import { createContext, useContext, useState, useEffect } from "react";
import { api } from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      api.get("/api/auth/me")
        .then((r) => setUser(r.data.user))
        .catch(() => {
          if (token === "mock-dev-token") {
            setUser({ id: "mock-admin", email: "admin@autoops.local", name: "SRE Admin" });
          } else {
            localStorage.removeItem("token");
            setUser(null);
          }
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
        console.warn("[Dev Mode] Gateway offline. Checking credentials against env.");
        const envEmail = import.meta.env.ADMIN_EMAIL || "admin@autoops.local";
        const envPassword = import.meta.env.ADMIN_PASSWORD || "autoops123";

        if (
          email &&
          password &&
          email.trim().toLowerCase() === envEmail.trim().toLowerCase() &&
          password === envPassword
        ) {
          const mockUser = { id: "mock-admin", email: envEmail, name: "SRE Admin" };
          localStorage.setItem("token", "mock-dev-token");
          setUser(mockUser);
          return { token: "mock-dev-token", user: mockUser };
        }

        const authErr = new Error("Invalid credentials");
        authErr.response = { data: { error: "Invalid credentials" } };
        throw authErr;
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
