import { useId } from "react";
import { Input } from "@/components/ui/input";
import type { MaterialRate, Quantities } from "@/lib/collections";
import { formatFC, formatNumber } from "@/lib/format";
import { normalizeUnit } from "@/lib/recycling";
import { parseQuantity, simulateFC } from "@/lib/simulator";
import { cn } from "@/lib/utils";

interface Props {
  rates: readonly MaterialRate[];
  value: Quantities;
  onChange: (value: Quantities) => void;
}

/** Quantidade por material, com o valor em FC de cada linha. */
const QuantityFields = ({ rates, value, onChange }: Props) => {
  const id = useId();
  return (
    <ul className="divide-y divide-border">
      {rates.map((r) => {
        const fc = simulateFC(parseQuantity(value[r.id] ?? ""), r);
        const unit = normalizeUnit(r.unit);
        return (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <label htmlFor={`${id}-${r.id}`} className="min-w-0 flex-1 basis-40">
              <span className="block text-sm font-medium text-foreground">{r.material}</span>
              <span className="block text-xs text-muted-foreground">
                {formatNumber(r.quantity_per_fenix)} {unit} = {formatFC(r.fenix_per_unit)}
              </span>
            </label>
            <div className="flex items-center gap-2">
              <Input
                id={`${id}-${r.id}`}
                inputMode="decimal"
                placeholder="0"
                className="w-24 text-right"
                value={value[r.id] ?? ""}
                onChange={(e) => onChange({ ...value, [r.id]: e.target.value })}
              />
              <span className="w-8 text-sm text-muted-foreground">{unit}</span>
              <span className={cn("w-24 text-right text-sm font-bold tabular-nums", fc > 0 ? "text-primary" : "text-muted-foreground")}>{formatFC(fc)}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
};

export default QuantityFields;
