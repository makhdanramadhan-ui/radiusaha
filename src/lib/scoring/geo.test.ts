import { describe, expect, it } from "vitest";
import { isWithinIndonesia } from "./geo";

describe("isWithinIndonesia", () => {
  it("accepts points inside Indonesia", () => {
    expect(isWithinIndonesia(-6.4086, 108.282)).toBe(true);
    expect(isWithinIndonesia(-6.2, 106.8166)).toBe(true);
    expect(isWithinIndonesia(-11, 95)).toBe(true);
    expect(isWithinIndonesia(6, 141)).toBe(true);
  });

  it("rejects points just outside Indonesia bounds", () => {
    expect(isWithinIndonesia(-11.01, 108.282)).toBe(false);
    expect(isWithinIndonesia(6.01, 108.282)).toBe(false);
    expect(isWithinIndonesia(-6.4086, 94.99)).toBe(false);
    expect(isWithinIndonesia(-6.4086, 141.01)).toBe(false);
  });

  it("rejects Tokyo", () => {
    expect(isWithinIndonesia(35.68, 139.69)).toBe(false);
  });
});
