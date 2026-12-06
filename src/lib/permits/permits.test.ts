import { describe, expect, it } from "vitest";
import { BUSINESS_CATEGORIES } from "@/lib/scoring";
import { getPermitsByCategory } from "./permits";

describe("getPermitsByCategory", () => {
  it("returns valid permit items for every scoring category", () => {
    for (const category of BUSINESS_CATEGORIES) {
      const items = getPermitsByCategory(category);
      expect(items).not.toBeNull();
      expect(items!.length).toBeGreaterThan(0);
      for (const item of items!) {
        expect(item.nama.length).toBeGreaterThan(0);
        expect(item.instansi.length).toBeGreaterThan(0);
        expect(typeof item.wajib).toBe("boolean");
        expect(item.keterangan.length).toBeGreaterThan(0);
        expect(item.sumber).toMatch(/^https:\/\//);
        expect(item.diverifikasiPada).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it("returns null for unknown categories", () => {
    expect(getPermitsByCategory("kasino")).toBeNull();
    expect(getPermitsByCategory("")).toBeNull();
  });
});
