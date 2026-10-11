import { useState, useEffect } from "react";
import { Outlet, NavLink, useNavigate, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Activity,
  History,
  LogOut,
  Terminal,
  Wifi,
  WifiOff,
  AlertTriangle,
  ChevronRight,
} from "lucide-react";
import { ThemeToggle } from "../ui/ThemeToggle";
import { SoundToggle } from "../ui/SoundToggle";
import { useAuth } from "../../hooks/useAuth";
import { useSocket } from "../../hooks/useSocket";
import { api, getSocket, disconnectSocket } from "../../lib/api";
import { Button } from "../ui/button";
import { Separator } from "../ui/separator";
import { ApproveModal } from "../approve/ApproveModal";
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuBadge,
  SidebarTrigger,
  SidebarRail,
  SidebarInset,
  SidebarSeparator,
} from "../ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../ui/tooltip";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [connected, setConnected] = useState(false);
  const [activeAlerts, setActiveAlerts] = useState(0);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [activeApprovalModal, setActiveApprovalModal] = useState(null);

  useEffect(() => {
    // Sync initial active alerts count from server on mount/refresh
    api.get("/api/incidents/stats")
      .then((res) => {
        if (typeof res.data?.active === "number") {
          setActiveAlerts(res.data.active);
        }
      })
      .catch(() => {});

    // Sync any pending approvals currently waiting in the database
    api.get("/api/incidents?status=pending_approval")
      .then((res) => {
        if (Array.isArray(res.data?.incidents)) {
          setPendingApprovals(res.data.incidents);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const socket = getSocket();
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    if (socket.connected) setConnected(true);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, []);

  useSocket({
    "incident:new": () => setActiveAlerts((n) => n + 1),
    "incident:healed": ({ incidentId }) => {
      setActiveAlerts((n) => Math.max(0, n - 1));
      setPendingApprovals((prev) => prev.filter((p) => (p._id || p.incidentId) !== incidentId));
      if (activeApprovalModal && (activeApprovalModal._id || activeApprovalModal.incidentId) === incidentId) {
        setActiveApprovalModal(null);
      }
    },
    "incident:failed": ({ incidentId }) => {
      setActiveAlerts((n) => Math.max(0, n - 1));
      setPendingApprovals((prev) => prev.filter((p) => (p._id || p.incidentId) !== incidentId));
      if (activeApprovalModal && (activeApprovalModal._id || activeApprovalModal.incidentId) === incidentId) {
        setActiveApprovalModal(null);
      }
    },
    "incident:approval_required": (data) => {
      setPendingApprovals((prev) => {
        const id = data.incidentId;
        const exists = prev.some((p) => (p._id || p.incidentId) === id);
        if (exists) return prev.map((p) => ((p._id || p.incidentId) === id ? { ...p, ...data } : p));
        return [{ _id: id, ...data }, ...prev];
      });
    },
  });

  function handleLogout() {
    disconnectSocket();
    logout();
    navigate("/login");
  }

  const isDashboardActive =
    location.pathname.startsWith("/dashboard") || location.pathname === "/";
  const isMonitorActive = location.pathname.startsWith("/monitor");
  const isHistoryActive = location.pathname.startsWith("/history");

  return (
    <SidebarProvider defaultOpen={true}>
      <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
        {/* Shadcn Sidebar */}
        <Sidebar collapsible="icon">
          {/* Header / Brand - h-14 aligning with the top header */}
          <SidebarHeader className="h-14 shrink-0 flex flex-row items-center px-3.5 py-0">
            <div className="flex items-center gap-2.5 w-full">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-xs flex-shrink-0 text-primary-foreground font-semibold">
                <Terminal className="w-4 h-4" />
              </div>
              <div className="flex flex-col min-w-0 flex-1 overflow-hidden transition-all duration-300 ease-in-out group-data-[collapsible=icon]:w-0 group-data-[collapsible=icon]:opacity-0">
                <span className="text-sm font-semibold tracking-tight text-sidebar-foreground leading-none truncate">
                  AutoOps
                </span>
                <span className="text-[10px] text-muted-foreground mt-1 font-medium tracking-wider uppercase truncate">
                  Self-Healing SRE
                </span>
              </div>
            </div>
          </SidebarHeader>

          {/* Sidebar Nav & Groups */}
          <SidebarContent>
            {/* Active Incident Warning Callout */}
            {activeAlerts > 0 && (
              <div className="mx-2 mt-2 px-2.5 py-2 bg-rose-500/10 border border-rose-500/20 rounded-md flex items-center gap-2 transition-all duration-300 overflow-hidden group-data-[collapsible=icon]:h-0 group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:m-0 group-data-[collapsible=icon]:opacity-0 group-data-[collapsible=icon]:border-0">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 animate-pulse flex-shrink-0" />
                <span className="text-[11px] text-rose-400 font-medium leading-none truncate">
                  {activeAlerts} active {activeAlerts === 1 ? "incident" : "incidents"}
                </span>
              </div>
            )}

            <SidebarGroup>
              <SidebarGroupLabel>Operations</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {/* Dashboard - above Live Monitor */}
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={isDashboardActive}
                      tooltip="Dashboard"
                    >
                      <NavLink to="/dashboard">
                        <LayoutDashboard className="w-4 h-4" />
                        <span>Dashboard</span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>

                  {/* Live Monitor */}
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={isMonitorActive}
                      tooltip="Live Monitor"
                    >
                      <NavLink to="/monitor">
                        <Activity className="w-4 h-4" />
                        <span>Live Monitor</span>
                      </NavLink>
                    </SidebarMenuButton>
                    {activeAlerts > 0 && (
                      <SidebarMenuBadge className="bg-rose-500 text-white animate-pulse">
                        {activeAlerts > 9 ? "9+" : activeAlerts}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>

                  {/* Incident History */}
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={isHistoryActive}
                      tooltip="Incident History"
                    >
                      <NavLink to="/history">
                        <History className="w-4 h-4" />
                        <span>Incident History</span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          {/* Footer Area */}
          <SidebarFooter className="p-3">
            {/* User Profile - expanded */}
            <div className="flex items-center gap-2.5 px-1 py-0.5 group-data-[collapsible=icon]:hidden">
              <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center flex-shrink-0">
                <span className="text-xs font-semibold text-primary">
                  {user?.name?.charAt(0) || "A"}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-sidebar-foreground truncate leading-tight">
                  {user?.name || "SRE Admin"}
                </div>
                <div className="text-[10px] text-muted-foreground truncate">
                  {user?.email || "admin@autoops.local"}
                </div>
              </div>
              <Button
                variant="ghost"
                size="iconSm"
                onClick={handleLogout}
                className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 h-8 w-8 rounded-md"
                title="Log out"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>

            {/* User Profile - collapsed (Only shows user logo, shows logout button on hover) */}
            <div className="hidden group-data-[collapsible=icon]:flex justify-center py-0.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={handleLogout}
                    className="group/user-btn relative w-8 h-8 rounded-lg bg-primary/15 border border-primary/25 hover:bg-destructive/15 hover:border-destructive/40 transition-all duration-200 flex items-center justify-center cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label="User profile and logout"
                  >
                    {/* Normal state: user initial logo */}
                    <span className="text-xs font-semibold text-primary group-hover/user-btn:hidden transition-opacity">
                      {user?.name?.charAt(0) || "A"}
                    </span>
                    {/* Hover state: Logout icon */}
                    <LogOut className="w-4 h-4 text-destructive hidden group-hover/user-btn:block transition-all" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" className="flex flex-col gap-0.5 text-xs py-1.5 px-2.5">
                  <span className="font-semibold text-foreground">{user?.name || "SRE Admin"}</span>
                  <span className="text-[10px] text-muted-foreground font-mono">{user?.email || "admin@autoops.local"}</span>
                  <span className="text-[10px] text-destructive pt-1 mt-1 border-t border-border font-medium flex items-center gap-1">
                    <LogOut className="w-3 h-3" /> Click to log out
                  </span>
                </TooltipContent>
              </Tooltip>
            </div>
          </SidebarFooter>
        </Sidebar>

        {/* Main Application Inset */}
        <SidebarInset className="flex flex-col h-screen overflow-hidden">
          {/* Top Bar with SidebarTrigger, Breadcrumb, and Controls */}
          <header className="relative z-10 flex h-14 shrink-0 items-center justify-between px-4 bg-background/95 backdrop-blur-xs shadow-[0_2px_8px_-2px_rgba(0,0,0,0.05),0_1px_3px_rgba(0,0,0,0.03)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.4)]">
            <div className="flex items-center gap-2">
              <SidebarTrigger className="-ml-1" />
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground ml-1">
                <span className="font-semibold text-foreground">AutoOps</span>
                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50" />
                <span className="capitalize font-medium text-foreground/80">
                  {location.pathname.includes("history")
                    ? "Incident History"
                    : location.pathname.includes("monitor")
                    ? "Live Monitor"
                    : "Dashboard"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Gateway Connection Status (Moved from sidebar to top header) */}
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-secondary/50 border border-border/60 text-xs">
                <span
                  className={`w-2 h-2 rounded-full ${
                    connected
                      ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]"
                      : "bg-amber-400/80 shadow-[0_0_6px_rgba(251,191,36,0.5)]"
                  }`}
                />
                <span
                  className={`text-[11px] font-medium font-mono ${
                    connected ? "text-emerald-400" : "text-muted-foreground"
                  }`}
                >
                  {connected ? "Gateway Online" : "Offline (Mock Mode)"}
                </span>
                {connected ? (
                  <Wifi className="w-3 h-3 text-emerald-400" />
                ) : (
                  <WifiOff className="w-3 h-3 text-muted-foreground" />
                )}
              </div>

              <Separator orientation="vertical" className="h-4" />

              <ThemeToggle />
              <SoundToggle />
            </div>
          </header>

          {/* Global Approval Banner */}
          {pendingApprovals.length > 0 && (
            <div className="shrink-0 bg-amber-500/15 border-b border-amber-500/30 px-4 py-2.5 flex items-center justify-between text-xs text-amber-200 shadow-xs animate-in fade-in">
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-400 animate-pulse flex-shrink-0" />
                <span className="font-semibold text-amber-300">
                  ACTION REQUIRED:
                </span>
                <span className="truncate">
                  High-risk remediation pending approval for{" "}
                  <span className="font-mono font-bold text-foreground">
                    {pendingApprovals[0].containerName || "container"}
                  </span>
                  {pendingApprovals.length > 1 && ` (+${pendingApprovals.length - 1} more)`}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-3">
                <Button
                  size="sm"
                  className="h-7 text-xs font-semibold px-3 bg-amber-500 hover:bg-amber-600 text-black shadow-xs"
                  onClick={() => {
                    const item = pendingApprovals[0];
                    setActiveApprovalModal({
                      incidentId: item._id || item.incidentId,
                      containerName: item.containerName,
                      command: item.proposedFix || item.command,
                      explanation: item.fixExplanation || item.explanation,
                      riskLevel: item.riskLevel,
                      expiresAt: item.expiresAt,
                    });
                  }}
                >
                  Review & Approve
                </Button>
              </div>
            </div>
          )}

          {/* Body Content - Clean Outlet without persistent StatsBanner */}
          <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <Outlet />
          </main>
        </SidebarInset>

        {activeApprovalModal && (
          <ApproveModal
            incident={activeApprovalModal}
            onClose={() => {
              const closedId = activeApprovalModal.incidentId;
              setActiveApprovalModal(null);
              setPendingApprovals((prev) => prev.filter((p) => (p._id || p.incidentId) !== closedId));
            }}
          />
        )}
      </div>
    </SidebarProvider>
  );
}
