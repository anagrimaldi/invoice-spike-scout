import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { extractFromFile, getReport, listInvoices, saveInvoice } from "./invoices.server";

const MAX_BASE64 = 14_000_000; // ~10 MB file

export const extractInvoice = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        fileName: z.string().max(200),
        mimeType: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]),
        base64: z.string().min(1).max(MAX_BASE64),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    try {
      return { ok: true as const, data: await extractFromFile(data.fileName, data.mimeType, data.base64) };
    } catch (e) {
      console.error("extract failed", e);
      return { ok: false as const, error: "No hemos podido leer la factura. Prueba con una foto más nítida." };
    }
  });

const num = z.number().finite().nullable();

export const confirmInvoice = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        supplier: z.string().trim().min(1).max(200),
        invoice_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
        file_name: z.string().max(200).nullable(),
        items: z
          .array(
            z.object({
              product: z.string().trim().min(1).max(300),
              quantity: num,
              unit: z.string().max(40).nullable(),
              unit_price: num,
            }),
          )
          .max(300),
      })
      .parse(d),
  )
  .handler(async ({ data }) => ({ id: await saveInvoice(data) }));

export const fetchReport = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => getReport(data.id));

export const fetchInvoices = createServerFn({ method: "GET" }).handler(async () => listInvoices());
