export type LatLng = {
  lat: number;
  lng: number;
};

const zipGeo: Record<string, LatLng> = {
  "10001": { lat: 40.7506, lng: -73.9972 },
  "94105": { lat: 37.7898, lng: -122.3942 },
  "60601": { lat: 41.8853, lng: -87.6229 },
  "90001": { lat: 33.9731, lng: -118.2479 },
  "560001": { lat: 12.9716, lng: 77.5946 },
};

export function getLatLngForZip(zip: string): LatLng | undefined {
  return zipGeo[zip];
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(a: LatLng, b: LatLng): number {
  const earthRadiusKm = 6371;
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return earthRadiusKm * c;
}

export function estimateDistanceKmFromZip(params: {
  fromZip: string;
  to: LatLng;
}): number {
  const fromGeo = getLatLngForZip(params.fromZip);
  if (fromGeo) return haversineDistanceKm(fromGeo, params.to);

  const fromZipNum = Number(params.fromZip);
  if (!Number.isFinite(fromZipNum)) return 9999;

  const approx = Math.abs(fromZipNum - Number(String(fromZipNum).slice(0, 3))) / 10;
  return Math.min(9999, Math.max(5, approx));
}
