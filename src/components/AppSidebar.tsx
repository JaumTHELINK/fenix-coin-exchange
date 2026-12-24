import { BrandLogo } from "@/components/BrandLogo";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, ShoppingBag, MapPin, Receipt, LogOut, Shield, Menu, X, Store, Bell, Calculator, ClipboardList, Recycle, Trophy, Truck, House } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCoins } from "@/lib/format";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useNotifications } from "@/hooks/use-notifications";

const navItems = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
  { label: "Loja", icon: ShoppingBag, path: "/loja" },
  { label: "Meus Pedidos", icon: ClipboardList, path: "/pedidos" },
  { label: "Pontos de Coleta", icon: MapPin, path: "/pontos" },
  { label: "Coleta em Casa", icon: House, path: "/coleta" },
  { label: "Simulador", icon: Calculator, path: "/simulador" },
  { label: "Metas e Conquistas", icon: Trophy, path: "/conquistas" },
  { label: "Extrato", icon: Receipt, path: "/extrato" },
  { label: "Notificações", icon: Bell, path: "/notificacoes" },
];

const adminItems = [
  { label: "Painel Admin", icon: Shield, path: "/admin" },
];

const lojistaItems = [
  { label: "Minha Loja", icon: Store, path: "/minha-loja" },
];

const operadorItems = [
  { label: "Registrar Coleta", icon: Recycle, path: "/operador" },
];

const coletorItems = [
  { label: "Coleta Móvel", icon: Truck, path: "/coletor" },
];

const UnreadBadge = ({ count }: { count: number }) => (
  <span className="rounded-full bg-destructive px-1.5 text-xs font-semibold tabular-nums text-destructive-foreground">{count > 9 ? "9+" : count}</span>
);

const AppSidebar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut, isAdmin, isLojista, isOperador, isColetor } = useAuth();
  const { unread } = useNotifications();
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", user!.id)
        .single();
      return data;
    },
    enabled: !!user,
  });

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const displayName = profile?.full_name || user?.email?.split("@")[0] || "Usuário";
  const balance = profile?.balance ?? 0;

  const allNavItems = [...navItems, ...(isOperador ? operadorItems : []), ...(isColetor ? coletorItems : []), ...(isLojista ? lojistaItems : []), ...(isAdmin ? adminItems : [])];

  const sidebarContent = (
    <>
      <div className="flex items-center justify-between px-5 py-6">
        <div className="flex items-center gap-2">
          <BrandLogo className="w-40" />
        </div>
        <button className="lg:hidden" onClick={() => setMobileOpen(false)}>
          <X className="h-5 w-5 text-muted-foreground" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3">
        {allNavItems.map(({ label, icon: Icon, path }) => {
          const isActive = location.pathname.startsWith(path);
          return (
            <Link
              key={path}
              to={path}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="flex-1">{label}</span>
              {path === "/notificacoes" && unread > 0 && <UnreadBadge count={unread} />}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <Link to="/perfil" onClick={() => setMobileOpen(false)} title="Meu Perfil" className="mb-2 flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-sidebar-accent">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{displayName}</p>
            <p className="text-xs text-muted-foreground tabular-nums">{formatCoins(balance)} Fênix Coins</p>
            <p className="text-xs font-medium text-primary">Meu Perfil</p>
          </div>
        </Link>
        <button
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <LogOut className="h-4 w-4" />
          Sair
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile hamburger */}
      <button
        className="fixed left-4 top-4 z-50 rounded-lg bg-card p-2 shadow-card lg:hidden"
        aria-label="Abrir menu"
        onClick={() => setMobileOpen(true)}
      >
        <Menu className="h-5 w-5 text-foreground" />
      </button>

      <Link
        to="/notificacoes"
        aria-label={unread > 0 ? `Notificações: ${unread} não lidas` : "Notificações"}
        className="fixed right-4 top-4 z-30 flex items-center gap-1 rounded-lg bg-card p-2 shadow-card lg:hidden"
      >
        <Bell className="h-5 w-5 text-foreground" />
        {unread > 0 && <UnreadBadge count={unread} />}
      </Link>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-foreground/20 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed left-0 top-0 z-50 flex h-screen w-60 flex-col border-r border-sidebar-border bg-sidebar transition-transform lg:translate-x-0 lg:z-30",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {sidebarContent}
      </aside>
    </>
  );
};

export default AppSidebar;
