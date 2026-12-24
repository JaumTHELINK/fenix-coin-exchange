import type { ReactNode } from "react";
import { CalendarDays, MapPin, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDay, PERIOD_LABEL, STATUS_LABEL, type CollectionRequest } from "@/lib/collections";
import { formatFC, formatNumber } from "@/lib/format";
import { normalizeUnit } from "@/lib/recycling";

interface Props {
  request: CollectionRequest;
  title: string;
  children?: ReactNode;
}

/** Resumo de uma coleta, usado pelo morador, pelo coletor e pelo administrador. */
const CollectionCard = ({ request: r, title, children }: Props) => {
  const recorded = r.total_fc !== null;
  const items = r.items.filter((i) => (recorded ? i.collected_quantity !== null : i.estimated_quantity !== null));
  return (
    <li className="space-y-3 rounded-xl bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-foreground">{title}</p>
          <p className="text-xs text-muted-foreground">
            {r.origin === "avulsa" ? "Coleta avulsa" : "Pedido"} de {new Date(r.created_at).toLocaleDateString("pt-BR")}
          </p>
        </div>
        <Badge variant={r.status === "cancelado" ? "destructive" : r.status === "concluido" ? "default" : "secondary"}>{STATUS_LABEL[r.status]}</Badge>
      </div>

      <div className="space-y-1 text-sm text-muted-foreground">
        <p className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 break-words">{r.address ? `${r.address} · ` : ""}{r.neighborhood}</span>
        </p>
        {r.preferred_date && (
          <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 shrink-0" /> {formatDay(r.preferred_date)} · {PERIOD_LABEL[r.period]}</p>
        )}
        {r.phone && (
          <p className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0" /> <a href={`tel:${r.phone}`} className="hover:underline">{r.phone}</a></p>
        )}
        {r.notes && <p className="break-words">Observação: {r.notes}</p>}
      </div>

      <ul className="rounded-lg border border-border p-3 text-sm">
        {items.map((i) => (
          <li key={i.material_id} className="flex justify-between gap-3">
            <span className="text-foreground">
              {i.material}: {formatNumber(recorded ? i.collected_quantity : i.estimated_quantity)} {normalizeUnit(i.unit)}
            </span>
            {recorded && <span className="shrink-0 tabular-nums text-muted-foreground">{formatFC(i.amount)}</span>}
          </li>
        ))}
        <li className="mt-2 flex justify-between gap-3 border-t border-border pt-2 font-semibold">
          <span className="text-foreground">{recorded ? "Total" : "Estimativa"}</span>
          <span className="tabular-nums text-primary">{formatFC(recorded ? r.total_fc : r.estimated_fc)}</span>
        </li>
      </ul>
      {r.status === "aguardando_aprovacao" && r.review_reason && <p className="text-xs text-muted-foreground">Motivo da análise: {r.review_reason}.</p>}
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </li>
  );
};

export default CollectionCard;
