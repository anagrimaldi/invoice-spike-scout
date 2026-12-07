import { describe, expect, it } from "vitest";
import { compareItem } from "@/lib/compare";

const prev = { unit_price: 10, unit: "kg", invoice_date: "2026-11-01" };

describe("compareItem", () => {
  it("alerts on a rise above 5% with impact = difference × quantity", () => {
    const r = compareItem({ product: "Tomate", quantity: 20, unit: "kg", unit_price: 10.6 }, prev);
    expect(r.alert).toBe(true);
    expect(r.impact_eur).toBeCloseTo(12);
  });
  it("does not alert on a rise of exactly 5%", () => {
    expect(compareItem({ product: "Tomate", quantity: 1, unit: "kg", unit_price: 10.5 }, prev).alert).toBe(false);
  });
  it("does not alert when the unit changed", () => {
    const r = compareItem({ product: "Tomate", quantity: 1, unit: "caja", unit_price: 20 }, prev);
    expect(r.alert).toBe(false);
    expect(r.unit_mismatch).toBe(true);
  });
  it("has no comparison without a previous invoice", () => {
    expect(compareItem({ product: "X", quantity: 1, unit: "kg", unit_price: 5 }, undefined).previous_price).toBeNull();
  });
});
