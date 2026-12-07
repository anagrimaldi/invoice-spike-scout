import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Info, TrendingUp } from "lucide-react";
import { fetchReport } from "@/lib/invoices.functions";
import { eur, pct, type Comparison } from "@/lib/compare";
import { cn } from "@/lib/utils";

const reportQuery = (id: string) =>
  queryOptions({
    queryKey: ["report", id],
    queryFn: async () => {
      const r = await fetchReport({ data: { id } });
      if (!r) throw notFound();
      return r;
    },
  });

export const Route = createFileRoute("/factura/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(reportQuery(params.id)),
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.supplier} — Alerta de precios` : "Factura — Alerta de precios" },
      { name: "description", content: "Comparación de precios con la factura anterior del proveedor." },
      { property: "og:title", content: "Comparación de precios" },
      { property: "og:description", content: "Qué ha subido y cuánto cuesta." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReportPage,
  notFoundComponent: () => (
    <main className="mx-auto max-w-3xl p-6">
      <p>No encontramos esta factura.</p>
      <Link to="/" className="text-primary underline">Volver</Link>
    </main>
  ),
  errorComponent: () => <p className="p-6">No se pudo cargar la factura. Recarga la página.</p>,
});

const date = (d: string | null) => (d ? new Date(d).toLocaleDateString("es-ES") : "sin fecha");

function ReportPage() {
  const { id } = Route.useParams();
  const { data: r } = useSuspenseQuery(reportQuery(id));
  const rises = r.items.filter((i) => i.alert).sort((a, b) => (b.impact_eur ?? 0) - (a.impact_eur ?? 0));
  const total = rises.reduce((s, i) => s + (i.impact_eur ?? 0), 0);
  const missingQty = rises.some((i) => i.impact_eur == null);
  const unitChanges = r.items.filter((i) => i.unit_mismatch);
  const missingData = r.items.filter((i) => i.unit_price == null);
  const compared = r.items.filter((i) => i.previous_price != null);
  const newProducts = r.previous ? r.items.filter((i) => i.previous_price == null && !i.unit_mismatch) : [];

  const review: string[] = [];
  if (rises[0]) review.push(`Pregunta a ${r.supplier} por la subida de ${rises[0].product} (${pct(rises[0].change_pct ?? 0)}).`);
  if (rises.length > 1) review.push("Compara estos productos con otro proveedor antes del próximo pedido.");
  for (const u of unitChanges) review.push(`${u.product}: la unidad ha cambiado (antes ${u.unit ?? "?"}); comprueba que el precio es comparable.`);
  if (missingData.length) review.push(`Faltan precios en ${missingData.length} ${missingData.length === 1 ? "producto" : "productos"}: revísalos en la factura en papel.`);
  if (missingQty) review.push("Algunas subidas no tienen cantidad, así que su impacto no está calculado.");

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 pb-10 pt-6 sm:pt-10">
      <Link to="/" className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-primary">
        <ArrowLeft className="size-4" aria-hidden /> Subir otra factura
      </Link>
      <h1 className="font-display text-2xl font-bold sm:text-3xl">{r.supplier}</h1>
      <p className="text-sm text-muted-foreground">
        Factura del {date(r.invoice_date)}
        {r.previous ? ` · comparada con la del ${date(r.previous.invoice_date)}` : ""}
      </p>

      <section
        aria-label="Resumen"
        className={cn(
          "mt-6 rounded-2xl border p-5",
          rises.length ? "border-alert/40 bg-alert-soft" : "bg-card",
        )}
      >
        {!r.previous ? (
          <div className="flex gap-3">
            <Info className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <p>
              Es la primera factura de <strong>{r.supplier}</strong>. Guardamos estos precios y, cuando subas la siguiente,
              te avisaremos de cualquier subida.
            </p>
          </div>
        ) : rises.length === 0 ? (
          <div className="flex gap-3">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
            <p>
              Buenas noticias: ningún producto ha subido más de un 5 % respecto a la factura anterior
              {compared.length ? ` (${compared.length} comparados)` : ""}.
            </p>
          </div>
        ) : (
          <>
            <p className="text-sm font-semibold uppercase tracking-wide text-alert">Coste extra en esta factura</p>
            <p className="font-display text-4xl font-bold">{eur(total)}</p>
            <p className="mt-2">
              {rises.length === 1 ? "Ha subido 1 producto" : `Han subido ${rises.length} productos`} más de un 5 %:{" "}
              {rises
                .slice(0, 3)
                .map((i) => `${i.product} (${pct(i.change_pct ?? 0)})`)
                .join(", ")}
              {rises.length > 3 ? " y otros." : "."}
            </p>
          </>
        )}
        {review.length > 0 && (
          <div className="mt-4 border-t border-foreground/10 pt-4">
            <p className="mb-2 font-semibold">Qué revisar</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {review.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="mb-3 font-display text-lg font-semibold">Todos los productos</h2>
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {r.items.map((i, idx) => (
            <Row key={idx} i={i} hasPrevious={!!r.previous} />
          ))}
        </ul>
        {newProducts.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            “Nuevo” = no aparecía en la factura anterior con el mismo nombre.
          </p>
        )}
      </section>
    </main>
  );
}

function Row({ i, hasPrevious }: { i: Comparison; hasPrevious: boolean }) {
  return (
    <li className={cn("grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-3", i.alert && "bg-alert-soft")}>
      <div className="min-w-0">
        <p className="truncate font-medium">{i.product}</p>
        <p className="text-sm text-muted-foreground">
          {i.quantity ?? "?"} {i.unit ?? ""} · {i.unit_price != null ? `${eur(i.unit_price)}/${i.unit ?? "ud"}` : "sin precio"}
          {i.previous_price != null && ` · antes ${eur(i.previous_price)}`}
        </p>
      </div>
      <div className="shrink-0 text-right">
        {i.alert ? (
          <>
            <p className="inline-flex items-center gap-1 font-semibold text-alert">
              <TrendingUp className="size-4" aria-hidden /> {pct(i.change_pct ?? 0)}
            </p>
            <p className="text-sm">{i.impact_eur != null ? `+${eur(i.impact_eur)}` : "sin cantidad"}</p>
          </>
        ) : i.unit_mismatch ? (
          <p className="text-sm text-muted-foreground">Unidad distinta</p>
        ) : i.change_pct != null ? (
          <p className="text-sm text-muted-foreground">{pct(i.change_pct)}</p>
        ) : hasPrevious ? (
          <p className="text-sm text-muted-foreground">Nuevo</p>
        ) : null}
      </div>
    </li>
  );
}
