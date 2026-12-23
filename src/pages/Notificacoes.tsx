import { Link } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/hooks/use-notifications";
import { cn } from "@/lib/utils";

const Notificacoes = () => {
  const { notifications, unread, isLoading, isError, refetch, markRead } = useNotifications();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Notificações</h1>
          <p className="text-sm text-muted-foreground">Avisos dos últimos 90 dias.</p>
        </div>
        {unread > 0 && (
          <Button variant="outline" size="sm" onClick={() => markRead.mutate(undefined)} disabled={markRead.isPending}>
            <CheckCheck className="mr-2 h-4 w-4" /> Marcar todas como lidas
          </Button>
        )}
      </div>

      {isLoading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Carregando avisos...</p>
      ) : isError ? (
        <div className="space-y-3 py-12 text-center">
          <p className="text-sm text-destructive">Não foi possível carregar os avisos.</p>
          <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-card py-16 text-center shadow-card">
          <Bell className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Nenhum aviso por enquanto.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {notifications.map((n) => (
            <li key={n.id}>
              <Link
                to={n.link ?? "/notificacoes"}
                onClick={() => { if (!n.read_at) markRead.mutate(n.id); }}
                className={cn("flex items-start gap-3 rounded-xl p-4 shadow-card transition-shadow hover:shadow-card-hover", n.read_at ? "bg-card" : "bg-accent")}
              >
                <span aria-hidden className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">
                    {n.title}{!n.read_at && <span className="sr-only"> (não lida)</span>}
                  </span>
                  {n.body && <span className="block text-sm text-muted-foreground">{n.body}</span>}
                  <span className="block text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: ptBR })}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Notificacoes;
