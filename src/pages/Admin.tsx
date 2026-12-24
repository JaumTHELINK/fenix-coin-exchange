import { lazy } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Navigate, useSearchParams } from "react-router-dom";
import { Users, ShoppingBag, MapPin, Receipt, BarChart3, Settings, Coins, Megaphone, Mail, Store, Activity, ClipboardList, Truck } from "lucide-react";
import PageSuspense from "@/components/PageSuspense";
import { cn } from "@/lib/utils";

const AdminUsers = lazy(() => import("@/components/admin/AdminUsers"));
const AdminProducts = lazy(() => import("@/components/admin/AdminProducts"));
const AdminStores = lazy(() => import("@/components/admin/AdminStores"));
const AdminCollectionPoints = lazy(() => import("@/components/admin/AdminCollectionPoints"));
const AdminMobileCollection = lazy(() => import("@/components/admin/AdminMobileCollection"));
const AdminTransactions = lazy(() => import("@/components/admin/AdminTransactions"));
const AdminReports = lazy(() => import("@/components/admin/AdminReports"));
const AdminMaterialRates = lazy(() => import("@/components/admin/AdminMaterialRates"));
const AdminPromotions = lazy(() => import("@/components/admin/AdminPromotions"));
const AdminContacts = lazy(() => import("@/components/admin/AdminContacts"));
const AdminMonitoring = lazy(() => import("@/components/admin/AdminMonitoring"));
const AdminOrders = lazy(() => import("@/components/admin/AdminOrders"));

const tabs = [
  { id: "users", label: "Usuários", icon: Users },
  { id: "products", label: "Produtos", icon: ShoppingBag },
  { id: "orders", label: "Pedidos", icon: ClipboardList },
  { id: "stores", label: "Lojas Parceiras", icon: Store },
  { id: "rates", label: "Taxas de Material", icon: Coins },
  { id: "points", label: "Pontos de Coleta", icon: MapPin },
  { id: "mobile", label: "Coleta Móvel", icon: Truck },
  { id: "transactions", label: "Transações", icon: Receipt },
  { id: "promotions", label: "Promoções", icon: Megaphone },
  { id: "contacts", label: "Contato", icon: Mail },
  { id: "reports", label: "Relatórios", icon: BarChart3 },
  { id: "monitoring", label: "Monitoramento", icon: Activity },
];

const Admin = () => {
  const { isAdmin, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const requested = params.get("aba");
  const activeTab = tabs.some((t) => t.id === requested) ? requested : "users";

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
          <Settings className="h-6 w-6 text-muted-foreground" />
          Painel Administrativo
        </h1>
        <p className="text-sm text-muted-foreground">Gerencie usuários, produtos, pontos e transações.</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setParams({ aba: id }, { replace: true })}
            className={cn(
              "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
              activeTab === id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <PageSuspense>
      {activeTab === "users" && <AdminUsers />}
      {activeTab === "products" && <AdminProducts />}
      {activeTab === "orders" && <AdminOrders />}
      {activeTab === "stores" && <AdminStores />}
      {activeTab === "rates" && <AdminMaterialRates />}
      {activeTab === "points" && <AdminCollectionPoints />}
      {activeTab === "mobile" && <AdminMobileCollection />}
      {activeTab === "transactions" && <AdminTransactions />}
      {activeTab === "promotions" && <AdminPromotions />}
      {activeTab === "contacts" && <AdminContacts />}
      {activeTab === "reports" && <AdminReports />}
      {activeTab === "monitoring" && <AdminMonitoring />}
      </PageSuspense>
    </div>
  );
};

export default Admin;
