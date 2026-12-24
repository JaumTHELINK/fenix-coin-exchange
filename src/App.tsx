import { lazy } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import ErrorBoundary from "@/components/ErrorBoundary";
import PageSuspense from "@/components/PageSuspense";
import Login from "./pages/Login";
import DashboardLayout from "./components/DashboardLayout";

// Cada página é baixada só quando aberta; o login fica no pacote inicial.
const Register = lazy(() => import("./pages/Register"));
const RecuperarSenha = lazy(() => import("./pages/RecuperarSenha"));
const RedefinirSenha = lazy(() => import("./pages/RedefinirSenha"));
const Sobre = lazy(() => import("./pages/Sobre"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Loja = lazy(() => import("./pages/Loja"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const Pedidos = lazy(() => import("./pages/Pedidos"));
const PontosColeta = lazy(() => import("./pages/PontosColeta"));
const ColetaEmCasa = lazy(() => import("./pages/ColetaEmCasa"));
const Coletor = lazy(() => import("./pages/Coletor"));
const Simulador = lazy(() => import("./pages/Simulador"));
const Conquistas = lazy(() => import("./pages/Conquistas"));
const Extrato = lazy(() => import("./pages/Extrato"));
const Notificacoes = lazy(() => import("./pages/Notificacoes"));
const Perfil = lazy(() => import("./pages/Perfil"));
const Operador = lazy(() => import("./pages/Operador"));
const MinhaLoja = lazy(() => import("./pages/MinhaLoja"));
const Admin = lazy(() => import("./pages/Admin"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

const App = () => (
  <ErrorBoundary>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <PageSuspense>
            <Routes>
              <Route path="/" element={<Login />} />
              <Route path="/cadastro" element={<Register />} />
              <Route path="/recuperar-senha" element={<RecuperarSenha />} />
              <Route path="/redefinir-senha" element={<RedefinirSenha />} />
              <Route path="/sobre" element={<Sobre />} />
              <Route element={<DashboardLayout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/loja" element={<Loja />} />
                <Route path="/loja/:id" element={<ProductDetail />} />
                <Route path="/pedidos" element={<Pedidos />} />
                <Route path="/pontos" element={<PontosColeta />} />
                <Route path="/coleta" element={<ColetaEmCasa />} />
                <Route path="/coletor" element={<Coletor />} />
                <Route path="/simulador" element={<Simulador />} />
                <Route path="/conquistas" element={<Conquistas />} />
                <Route path="/extrato" element={<Extrato />} />
                <Route path="/notificacoes" element={<Notificacoes />} />
                <Route path="/perfil" element={<Perfil />} />
                <Route path="/operador" element={<Operador />} />
                <Route path="/minha-loja" element={<MinhaLoja />} />
                <Route path="/admin" element={<Admin />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </PageSuspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
