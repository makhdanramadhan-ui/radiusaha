import type { RawPoi } from "@/lib/scoring";

export const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
] as const;

export type OverpassElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: {
    lat: number;
    lon: number;
  };
  tags?: Record<string, string>;
};

export type OverpassResponse = {
  elements?: OverpassElement[];
};

const PER_SERVER_TIMEOUT_MS = 15000;

export function buildOverpassQuery(lat: number, lng: number, radiusKm: number): string {
  const radiusMeters = Math.round(radiusKm * 1000);
  const around = `(around:${radiusMeters},${lat},${lng})`;

  return `[out:json][timeout:25];
(
  nwr["amenity"~"^(restaurant|fast_food|food_court|cafe|pharmacy|university|college|school|townhall|hospital|clinic|bus_station)$"]${around};
  nwr["shop"~"^(convenience|supermarket|laundry|dry_cleaning|copyshop|stationery|chemist|hairdresser|beauty|motorcycle_repair|motorcycle)$"]${around};
  nwr["office"]${around};
  nwr["building"~"^(house|residential|apartment|dormitory)$"]${around};
  nwr["railway"="station"]${around};
  nwr["public_transport"="station"]${around};
);
out center;`;
}

export function parseOverpassElements(elements: OverpassElement[]): RawPoi[] {
  const pois: RawPoi[] = [];

  for (const el of elements) {
    const lat = el.type === "node" ? el.lat : el.center?.lat;
    const lng = el.type === "node" ? el.lon : el.center?.lon;
    if (typeof lat !== "number" || typeof lng !== "number" || !el.tags) {
      continue;
    }

    pois.push({
      id: `${el.type}/${el.id}`,
      name: el.tags.name ?? null,
      lat,
      lng,
      tags: el.tags,
    });
  }

  return pois;
}

export class OverpassError extends Error {
  constructor(
    message: string,
    public readonly errors: string[],
  ) {
    super(message);
    this.name = "OverpassError";
  }
}

export async function fetchOverpassPois(
  lat: number,
  lng: number,
  radiusKm: number,
): Promise<{ elements: OverpassElement[]; pois: RawPoi[]; endpoint: string }> {
  const query = buildOverpassQuery(lat, lng, radiusKm);
  const body = `data=${encodeURIComponent(query)}`;
  const errors: string[] = [];

  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PER_SERVER_TIMEOUT_MS);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "User-Agent": "Radiusaha/1.0 (https://github.com/makhdanramadhan-ui/radiusaha)",
        },
        body,
        signal: controller.signal,
        cache: "no-store",
      });

      if (response.status === 429 || response.status >= 500) {
        errors.push(`${endpoint}: HTTP ${response.status}`);
        continue;
      }

      if (!response.ok) {
        errors.push(`${endpoint}: HTTP ${response.status}`);
        continue;
      }

      const data = (await response.json()) as OverpassResponse;
      const elements = Array.isArray(data.elements) ? data.elements : [];
      return {
        elements,
        pois: parseOverpassElements(elements),
        endpoint,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      errors.push(`${endpoint}: ${msg}`);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new OverpassError("All Overpass endpoints failed", errors);
}
