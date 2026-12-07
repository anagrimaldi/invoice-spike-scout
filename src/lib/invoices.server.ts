import { streamResponse } from "@lovable.dev/ai-gateway";
import { compareItem, normalizeKey, type Comparison, type ItemInput, type PreviousPrice } from "./compare";

export type Extracted = {
  supplier: string | null;
  supplier_uncertain: boolean;
  invoice_date: string | null;
  date_uncertain: boolean;
  items: Array<ItemInput & { uncertain_fields: string[] }>;
};

const nullable = (t: string) => ({ type: [t, "null"] });

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["supplier", "supplier_uncertain", "invoice_date", "date_uncertain", "items"],
  properties: {
    supplier: nullable("string"),
    supplier_uncertain: { type: "boolean" },
    invoice_date: { type: ["string", "null"], description: "YYYY-MM-DD" },
    date_uncertain: { type: "boolean" },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["product", "quantity", "unit", "unit_price", "uncertain_fields"],
        properties: {
          product: { type: "string" },
          quantity: nullable("number"),
          unit: nullable("string"),
          unit_price: nullable("number"),
          uncertain_fields: {
            type: "array",
            items: { type: "string", enum: ["product", "quantity", "unit", "unit_price"] },
          },
        },
      },
    },
  },
};

const PROMPT = `Eres un asistente que lee facturas de proveedores de restaurantes en España.
Extrae: proveedor (nombre comercial del emisor), fecha de la factura (YYYY-MM-DD) y cada línea de producto con cantidad, unidad (kg, l, ud, caja...) y precio unitario en euros SIN IVA si se distingue.
Reglas estrictas:
- NUNCA inventes ni deduzcas un dato que no se lea claramente. Si no se lee o no aparece, pon null.
- Si un dato se lee pero no estás seguro (borroso, ambiguo, calculado), inclúyelo y añade su nombre a uncertain_fields (o marca supplier_uncertain / date_uncertain).
- Si el precio unitario no aparece pero sí el importe total y la cantidad, puedes calcularlo, pero márcalo como dudoso.
- Ignora líneas de impuestos, portes y descuentos globales.`;

export async function extractFromFile(fileName: string, mimeType: string, base64: string): Promise<Extracted> {
  const dataUrl = `data:${mimeType};base64,${base64}`;
  const fileContent =
    mimeType === "application/pdf"
      ? ({ type: "input_file", filename: fileName, file_data: dataUrl } as const)
      : ({ type: "input_image", image_url: dataUrl, detail: "high" } as const);

  const stream = await streamResponse({
    model: "openai/gpt-6.1-sol",
    instructions: PROMPT,
    input: [
      {
        role: "user",
        content: [{ type: "input_text", text: "Extrae los datos de esta factura." }, fileContent],
      },
    ],
    text: { format: { type: "json_schema", name: "factura", schema, strict: true } },
  });

  let text = "";
  for await (const ev of stream) {
    if (ev.type === "response.output_text.delta") text += ev.delta;
  }
  return JSON.parse(text) as Extracted;
}

export type SaveInput = {
  supplier: string;
  invoice_date: string | null;
  file_name: string | null;
  items: ItemInput[];
};

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function saveInvoice(input: SaveInput): Promise<string> {
  const sb = await db();
  const { data: inv, error } = await sb
    .from("invoices")
    .insert({
      supplier: input.supplier.trim(),
      supplier_key: normalizeKey(input.supplier),
      invoice_date: input.invoice_date,
      file_name: input.file_name,
    })
    .select("id")
    .single();
  if (error || !inv) throw new Error("No se pudo guardar la factura");
  const rows = input.items.map((it, i) => ({
    invoice_id: inv.id,
    product: it.product.trim(),
    product_key: normalizeKey(it.product),
    quantity: it.quantity,
    unit: it.unit,
    unit_price: it.unit_price,
    position: i,
  }));
  if (rows.length) {
    const { error: e2 } = await sb.from("invoice_items").insert(rows);
    if (e2) throw new Error("No se pudieron guardar las líneas");
  }
  return inv.id;
}

export type Report = {
  id: string;
  supplier: string;
  invoice_date: string | null;
  previous: { id: string; invoice_date: string | null } | null;
  items: Comparison[];
};

export async function getReport(id: string): Promise<Report | null> {
  const sb = await db();
  const { data: inv } = await sb.from("invoices").select("*").eq("id", id).maybeSingle();
  if (!inv) return null;
  const { data: items } = await sb
    .from("invoice_items")
    .select("*")
    .eq("invoice_id", id)
    .order("position");

  // Previous invoice of the same supplier: earlier date, or same date but saved earlier.
  const { data: candidates } = await sb
    .from("invoices")
    .select("id, invoice_date, created_at")
    .eq("supplier_key", inv.supplier_key)
    .neq("id", id)
    .order("invoice_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  const myDate = inv.invoice_date ?? "";
  const prevInv =
    (candidates ?? []).find((c) => {
      const d = c.invoice_date ?? "";
      return d < myDate || (d === myDate && c.created_at < inv.created_at);
    }) ?? null;

  const prevMap = new Map<string, PreviousPrice>();
  if (prevInv) {
    const { data: prevItems } = await sb
      .from("invoice_items")
      .select("product_key, unit_price, unit")
      .eq("invoice_id", prevInv.id);
    for (const p of prevItems ?? []) {
      if (p.unit_price != null)
        prevMap.set(p.product_key, { unit_price: Number(p.unit_price), unit: p.unit, invoice_date: prevInv.invoice_date });
    }
  }

  return {
    id: inv.id,
    supplier: inv.supplier,
    invoice_date: inv.invoice_date,
    previous: prevInv ? { id: prevInv.id, invoice_date: prevInv.invoice_date } : null,
    items: (items ?? []).map((it) =>
      compareItem(
        {
          product: it.product,
          quantity: it.quantity == null ? null : Number(it.quantity),
          unit: it.unit,
          unit_price: it.unit_price == null ? null : Number(it.unit_price),
        },
        prevMap.get(it.product_key),
      ),
    ),
  };
}

export async function listInvoices() {
  const sb = await db();
  const { data } = await sb
    .from("invoices")
    .select("id, supplier, invoice_date, created_at")
    .order("created_at", { ascending: false })
    .limit(20);
  return data ?? [];
}
