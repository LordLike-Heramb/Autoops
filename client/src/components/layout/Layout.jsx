import { useState, useEffect } from "react";
import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { Activity, History, LogOut, Terminal, Wifi, WifiOff, AlertCircle } from "lucide-react";
import { ThemeToggle } from "../ui/ThemeToggle";
import { SoundToggle } from "../ui/SoundToggle";
import { useAuth } from "../../hooks/useAuth";
import { StatsBanner } from "../ui/StatsBanner";
import { useSocket } from "../../hooks/useSocket";
import { getSocket, disconnectSocket } from "../../lib/api";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [connected,      setConnected]      = useState(false);
  const [activeAlerts,   setActiveAlerts]   = useState(0);

  useEffect(() => {
    const socket = getSocket();
    const onConnect    = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    socket.on("connect",    onConnect);
    socket.on("disconnect", onDisconnect);
    if (socket.connected) setConnected(true);
    return () => { socket.off("connect", onConnect); socket.off("disconnect", onDisconnect); };
  }, []);

  useSocket({
    "incident:new": () => setActiveAlerts((n) => n + 1),
    "incident:healed": () => setActiveAlerts((n) => Math.max(0, n - 1)),
    "incident:failed": () => setActiveAlerts((n) => Math.max(0, n - 1)),
  });

  function handleLogout() {
    disconnectSocket();
    logout();
    navigate("/login");
  }

  function NavItem({ to, icon: Icon, label, badge }) {
    return (
      <NavLink
        to={to}
        className={({ isActive }) =>
          `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-150 ${
            isActive
              ? "bg-brand-600/20 text-brand-400 border border-brand-600/30"
              : "text-white/50 hover:text-white hover:bg-white/[0.06]"
          }`
        }
      >
        <Icon className="w-4 h-4 flex-shrink-0" />
        <span className="flex-1">{label}</span>
        {badge > 0 && (
          <span className="w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </NavLink>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-surface-200">
      {/* Sidebar */}
      <aside className="w-56 flex-shrink-0 bg-surface-100 border-r border-white/[0.06] flex flex-col">
        {/* Logo */}
        <div className="px-4 py-5 border-b border-white/[0.06]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-brand-600 flex items-center justify-center flex-shrink-0">
              <Terminal className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">AutoOps</div>
              <div className="text-[10px] text-white/40 leading-none">Self-Healing Infra</div>
            </div>
          </div>
        </div>

        {/* Active alert banner */}
        {activeAlerts > 0 && (
          <div className="mx-3 mt-3 px-3 py-2 bg-red-500/10 border border-red-500/20 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-red-400 animate-pulse flex-shrink-0" />
            <span className="text-[11px] text-red-400 font-medium">
              {activeAlerts} active {activeAlerts === 1 ? "incident" : "incidents"}
            </span>
          </div>
        )}

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          <NavItem to="/monitor" icon={Activity} label="Monitor"          badge={activeAlerts} />
          <NavItem to="/history" icon={History}  label="Incident History" />
        </nav>

        {/* Footer */}
        <div className="px-3 py-4 border-t border-white/[0.06] space-y-3">
          <div className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs ${
            connected ? "text-green-400" : "text-white/30"
          }`}>
            {connected
              ? <Wifi    className="w-3.5 h-3.5" />
              : <WifiOff className="w-3.5 h-3.5" />}
            {connected ? "Live" : "Reconnecting..."}
          </div>

          <div className="flex items-center gap-2 px-2">
            <div className="w-6 h-6 rounded-full bg-brand-600/30 flex items-center justify-center flex-shrink-0">
              <span className="text-[10px] font-medium text-brand-400">
                {user?.name?.charAt(0) || "A"}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-white/80 truncate">{user?.name}</div>
              <div className="text-[10px] text-white/30 truncate">{user?.email}</div>
            </div>
            <ThemeToggle />
            <SoundToggle />
            <button onClick={handleLogout} className="text-white/30 hover:text-white/70 transition-colors">
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-hidden flex flex-col">
        <StatsBanner />
        <Outlet />
      </main>
    </div>
  );
}
