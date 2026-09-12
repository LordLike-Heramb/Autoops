import axios from "axios";
import { io } from "socket.io-client";

const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL || "http://localhost:3000";

// ─── Axios Instance ────────────────────────────────────────────────────────────
export const api = axios.create({ baseURL: GATEWAY_URL });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && localStorage.getItem("token") !== "mock-dev-token") {
      localStorage.removeItem("token");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

// ─── Socket.IO ────────────────────────────────────────────────────────────────
let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io(GATEWAY_URL, {
      auth: { token: localStorage.getItem("token") },
      reconnection: true,
      reconnectionDelay: 1000,
    });
    socket.on("connect", () => console.log("🔌  Socket connected:", socket.id));
    socket.on("disconnect", () => console.log("🔌  Socket disconnected"));
  }
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
