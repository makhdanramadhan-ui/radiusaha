import { readFileSync } from "node:fs";
import path from "node:path";
import { BUSINESS_CATEGORIES, type BusinessCategory } from "@/lib/scoring";

export type PermitItem = {
  nama: string;
  instansi: string;
  wajib: boolean;
  keterangan: string;
  sumber: string;
  diverifikasiPada: string;
};

type PermitsMap = Record<BusinessCategory, PermitItem[]>;

let cachedPermits: PermitsMap | null = null;

function loadPermitsMap(): PermitsMap {
  if (cachedPermits) {
    return cachedPermits;
  }
  const filePath = path.join(process.cwd(), "data", "izin-usaha.json");
  const raw = readFileSync(filePath, "utf8");
  cachedPermits = JSON.parse(raw) as PermitsMap;
  return cachedPermits;
}

export function isBusinessCategory(value: string): value is BusinessCategory {
  return (BUSINESS_CATEGORIES as readonly string[]).includes(value);
}

export function getPermitsByCategory(kategori: string): PermitItem[] | null {
  if (!isBusinessCategory(kategori)) {
    return null;
  }
  const map = loadPermitsMap();
  return map[kategori] ?? null;
}
