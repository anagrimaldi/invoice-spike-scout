import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { ChevronRight, FileUp, Loader2, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ReviewForm, type Draft } from "@/components/ReviewForm";
import { confirmInvoice, extractInvoice, fetchInvoices } from "@/lib/invoices.functions";

const invoicesQuery = queryOptions({ queryKey: ["invoices"], queryFn: () => fetchInvoices() });

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Alerta de precios — Controla lo que te cobran tus proveedores" },
      { name: "description", content: "Sube una factura y descubre qué productos han subido de precio y cuánto te cuesta." },
      { property: "og:title", content: "Alerta de precios" },
      { property: "og:description", content: "Detecta subidas de precio en las facturas de tus proveedores." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(invoicesQuery),
  component: Index,
  errorComponent: () => <p className="p-6">No se pudo cargar la página. Recarga para intentarlo de nuevo.</p>,
});

const ACCEPT = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
type Mime = (typeof ACCEPT)[number];

function toBase64(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] ?? "");
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
}

const toNum = (s: string) => {
  const t = s.trim().replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
const fmt = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));

function Index() {
  const { data: invoices } = useSuspenseQuery(invoicesQuery);
  const extract = useServerFn(extractInvoice);
  const confirm = useServerFn(confirmInvoice);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const read = useMutation({
    mutationFn: async (file: File) => {
      const res = await extract({ data: { fileName: file.name, mimeType: file.type as Mime, base64: await toBase64(file) } });
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    onSuccess: (x) =>
      setDraft({
        supplier: x.supplier ?? "",
        supplier_uncertain: x.supplier_uncertain || !x.supplier,
        invoice_date: x.invoice_date ?? "",
        date_uncertain: x.date_uncertain || !x.invoice_date,
        items: x.items.map((i) => ({
          product: i.product,
          quantity: fmt(i.quantity),
          unit: i.unit ?? "",
          unit_price: fmt(i.unit_price),
          uncertain: [
            ...new Set([
              ...i.uncertain_fields,
              ...(i.quantity == null ? ["quantity"] : []),
              ...(i.unit == null ? ["unit"] : []),
              ...(i.unit_price == null ? ["unit_price"] : []),
            ]),
          ],
        })),
      }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No hemos podido leer la factura."),
  });

  const save = useMutation({
    mutationFn: (d: Draft) =>
      confirm({
        data: {
          supplier: d.supplier,
          invoice_date: d.invoice_date || null,
          file_name: fileName,
          items: d.items
            .filter((i) => i.product.trim())
            .map((i) => ({
              product: i.product,
              quantity: toNum(i.quantity),
              unit: i.unit.trim() || null,
              unit_price: toNum(i.unit_price),
            })),
        },
      }),
    onSuccess: async ({ id }) => {
      await qc.invalidateQueries({ queryKey: ["invoices"] });
      navigate({ to: "/factura/$id", params: { id } });
    },
    onError: () => toast.error("No se pudo guardar. Inténtalo de nuevo."),
  });

  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (!(ACCEPT as readonly string[]).includes(file.type)) {
      toast.error("Sube un PDF o una imagen (JPG, PNG o WebP).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("El archivo pesa más de 10 MB.");
      return;
    }
    setFileName(file.name);
    read.mutate(file);
  };

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 pb-10 pt-6 sm:pt-10">
      <header className="mb-6 flex items-center gap-2">
        <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
          <Receipt className="size-5" aria-hidden />
        </span>
        <span className="font-display text-xl font-bold">Alerta de precios</span>
      </header>

      {draft ? (
        <section>
          <h1 className="font-display text-2xl font-bold">Revisa los datos</h1>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">
            {fileName} · Corrige lo que haga falta y confirma para comparar con la factura anterior.
          </p>
          <ReviewForm
            initial={draft}
            saving={save.isPending}
            onCancel={() => setDraft(null)}
            onConfirm={(d) => save.mutate(d)}
          />
        </section>
      ) : (
        <>
          <section className="mb-8">
            <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl">
              ¿Te han subido los precios?
            </h1>
            <p className="mt-2 text-muted-foreground">
              Sube la factura de un proveedor y te decimos qué ha subido más de un 5 % y cuánto te cuesta.
            </p>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,image/*"
              className="hidden"
              data-testid="file-input"
              onChange={(e) => {
                onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={read.isPending}
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                onFile(e.dataTransfer.files[0]);
              }}
              className="mt-6 flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-primary/40 bg-card px-6 py-10 text-center transition-colors hover:border-primary hover:bg-accent disabled:opacity-80"
            >
              {read.isPending ? (
                <>
                  <Loader2 className="size-10 animate-spin text-primary" aria-hidden />
                  <span className="font-semibold">Leyendo la factura…</span>
                  <span className="text-sm text-muted-foreground">Puede tardar hasta un minuto</span>
                </>
              ) : (
                <>
                  <FileUp className="size-10 text-primary" aria-hidden />
                  <span className="font-semibold">Subir factura</span>
                  <span className="text-sm text-muted-foreground">PDF o foto · hasta 10 MB</span>
                </>
              )}
            </button>
          </section>

          <section>
            <h2 className="mb-3 font-display text-lg font-semibold">Facturas guardadas</h2>
            {invoices.length === 0 ? (
              <p className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">
                Aún no hay facturas. Sube la primera: cuando subas la siguiente del mismo proveedor, compararemos los precios.
              </p>
            ) : (
              <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
                {invoices.map((inv) => (
                  <li key={inv.id}>
                    <Link
                      to="/factura/$id"
                      params={{ id: inv.id }}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-muted"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{inv.supplier}</span>
                        <span className="text-sm text-muted-foreground">
                          {inv.invoice_date ? new Date(inv.invoice_date).toLocaleDateString("es-ES") : "Sin fecha"}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
