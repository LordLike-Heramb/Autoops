import { createContext, useContext, useState, useEffect } from "react";
import { api, reconnectSocket, disconnectSocket } from "../lib/api";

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
      reconnectSocket(r.data.token);
      setUser(r.data.user);
      return r.data;
    } catch (err) {
      const message = err.response?.data?.error || (!err.response ? "Gateway service is offline or unreachable" : "Authentication failed");
      const error = new Error(message);
      error.response = err.response;
      throw error;
    }
  }

  function logout() {
    localStorage.removeItem("token");
    disconnectSocket();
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
