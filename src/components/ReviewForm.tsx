import { useState } from "react";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type DraftItem = {
  product: string;
  quantity: string;
  unit: string;
  unit_price: string;
  uncertain: string[];
};

export type Draft = {
  supplier: string;
  supplier_uncertain: boolean;
  invoice_date: string;
  date_uncertain: boolean;
  items: DraftItem[];
};

const flag = (on: boolean) =>
  on ? "border-warning bg-warning-soft focus-visible:ring-warning" : "";

function Doubt({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="ml-1 inline-flex items-center gap-1 text-xs font-medium text-foreground">
      <AlertTriangle className="size-3 text-warning" aria-hidden /> Revisar
    </span>
  );
}

export function ReviewForm({
  initial,
  saving,
  onCancel,
  onConfirm,
}: {
  initial: Draft;
  saving: boolean;
  onCancel: () => void;
  onConfirm: (d: Draft) => void;
}) {
  const [d, setD] = useState(initial);
  const pending =
    (d.supplier_uncertain ? 1 : 0) + (d.date_uncertain ? 1 : 0) + d.items.reduce((n, i) => n + i.uncertain.length, 0);

  const setItem = (idx: number, key: keyof Omit<DraftItem, "uncertain">, value: string) =>
    setD((s) => ({
      ...s,
      items: s.items.map((it, i) =>
        i === idx ? { ...it, [key]: value, uncertain: it.uncertain.filter((u) => u !== key) } : it,
      ),
    }));

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        onConfirm(d);
      }}
    >
      {pending > 0 && (
        <div className="flex gap-3 rounded-xl border border-warning bg-warning-soft p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <p>
            La IA no está segura de <strong>{pending} {pending === 1 ? "dato" : "datos"}</strong>. Están marcados en
            amarillo: compruébalos con la factura. Al editarlos se quita la marca.
          </p>
        </div>
      )}

      <div className="grid gap-4 rounded-2xl border bg-card p-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="supplier">
            Proveedor <Doubt show={d.supplier_uncertain} />
          </Label>
          <Input
            id="supplier"
            required
            value={d.supplier}
            className={flag(d.supplier_uncertain)}
            onChange={(e) => setD({ ...d, supplier: e.target.value, supplier_uncertain: false })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="date">
            Fecha <Doubt show={d.date_uncertain} />
          </Label>
          <Input
            id="date"
            type="date"
            value={d.invoice_date}
            className={flag(d.date_uncertain)}
            onChange={(e) => setD({ ...d, invoice_date: e.target.value, date_uncertain: false })}
          />
        </div>
      </div>

      <div>
        <h2 className="mb-2 font-display text-lg font-semibold">Productos ({d.items.length})</h2>
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="hidden grid-cols-[minmax(0,1fr)_6rem_6rem_7rem_2.5rem] gap-2 border-b bg-muted px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:grid">
            <span>Producto</span>
            <span>Cantidad</span>
            <span>Unidad</span>
            <span>Precio ud. (€)</span>
            <span className="sr-only">Quitar</span>
          </div>
          <ul className="divide-y">
            {d.items.map((it, i) => (
              <li
                key={i}
                className="grid grid-cols-3 gap-2 p-3 md:grid-cols-[minmax(0,1fr)_6rem_6rem_7rem_2.5rem] md:items-center"
              >
                <div className="col-span-3 flex items-center gap-2 md:col-span-1">
                  <Input
                    aria-label={`Producto ${i + 1}`}
                    required
                    value={it.product}
                    className={cn("min-w-0", flag(it.uncertain.includes("product")))}
                    onChange={(e) => setItem(i, "product", e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="shrink-0 md:hidden"
                    aria-label={`Quitar ${it.product || "línea"}`}
                    onClick={() => setD({ ...d, items: d.items.filter((_, j) => j !== i) })}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                {(
                  [
                    ["quantity", "Cantidad", "decimal"],
                    ["unit", "Unidad", "text"],
                    ["unit_price", "Precio ud. (€)", "decimal"],
                  ] as const
                ).map(([key, label, mode]) => (
                  <div key={key} className="space-y-1 md:space-y-0">
                    <span className="text-xs text-muted-foreground md:hidden">{label}</span>
                    <Input
                      aria-label={`${label} ${i + 1}`}
                      inputMode={mode}
                      value={it[key]}
                      placeholder={it.uncertain.includes(key) ? "¿?" : ""}
                      className={flag(it.uncertain.includes(key))}
                      onChange={(e) => setItem(i, key, e.target.value)}
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="hidden md:inline-flex"
                  aria-label={`Quitar ${it.product || "línea"}`}
                  onClick={() => setD({ ...d, items: d.items.filter((_, j) => j !== i) })}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
          <div className="border-t p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setD({ ...d, items: [...d.items, { product: "", quantity: "", unit: "", unit_price: "", uncertain: [] }] })
              }
            >
              <Plus className="size-4" /> Añadir línea
            </Button>
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t bg-background/95 p-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <Button type="button" variant="outline" className="flex-1 sm:flex-none" onClick={onCancel} disabled={saving}>
          Descartar
        </Button>
        <Button type="submit" className="flex-1 sm:flex-none" disabled={saving || d.items.length === 0}>
          {saving ? "Guardando…" : "Confirmar y comparar"}
        </Button>
      </div>
    </form>
  );
}
