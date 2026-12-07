export const RISE_THRESHOLD = 0.05;

export type ItemInput = {
  product: string;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
};

export type PreviousPrice = { unit_price: number; unit: string | null; invoice_date: string | null };

export type Comparison = ItemInput & {
  previous_price: number | null;
  change_pct: number | null;
  impact_eur: number | null;
  alert: boolean;
  unit_mismatch: boolean;
};

export function normalizeKey(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Compares one line with the same product on the supplier's previous invoice. */
export function compareItem(item: ItemInput, prev: PreviousPrice | undefined): Comparison {
  const base = { ...item, previous_price: null, change_pct: null, impact_eur: null, alert: false, unit_mismatch: false };
  if (!prev || item.unit_price == null || prev.unit_price <= 0) return base;
  const unitMismatch =
    !!prev.unit && !!item.unit && normalizeKey(prev.unit) !== normalizeKey(item.unit);
  const change = (item.unit_price - prev.unit_price) / prev.unit_price;
  const impact = item.quantity != null ? (item.unit_price - prev.unit_price) * item.quantity : null;
  return {
    ...base,
    previous_price: prev.unit_price,
    change_pct: change,
    impact_eur: impact,
    alert: !unitMismatch && change > RISE_THRESHOLD,
    unit_mismatch: unitMismatch,
  };
}

export const eur = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);
export const pct = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1, signDisplay: "always" }).format(n);
