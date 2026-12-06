import type { LatLng } from "./types";

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineDistanceKm(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);

  const h = sinHalfLat * sinHalfLat + Math.cos(lat1) * Math.cos(lat2) * sinHalfLng * sinHalfLng;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function distanceFactor(distanceKm: number, radiusKm: number): number {
  if (radiusKm <= 0 || distanceKm < 0) {
    return 0;
  }
  return Math.max(0, 1 - distanceKm / radiusKm);
}

export function isWithinIndonesia(lat: number, lng: number): boolean {
  return lat >= -11 && lat <= 6 && lng >= 95 && lng <= 141;
}
