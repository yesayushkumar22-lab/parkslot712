// OpenStreetMap Nominatim search + OSRM driving route with Haversine fallback (0 API keys)

export function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function fallbackRouteInfo(fromLat, fromLon, toLat, toLon) {
  const distanceMeters = Math.round(haversineDistanceMeters(fromLat, fromLon, toLat, toLon));
  const durationSeconds = Math.max(60, Math.round((distanceMeters / 1000 / 25) * 3600));
  return {
    distanceMeters,
    durationSeconds,
    coordinates: [
      { latitude: fromLat, longitude: fromLon },
      { latitude: toLat, longitude: toLon },
    ],
  };
}

export async function searchPlaces(query) {
  if (!query || query.trim().length < 2) return [];
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(
      query.trim()
    )}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ParkSlot-Expo/1.0' },
    });
    const data = await res.json();
    return (data || []).map((item) => ({
      id: String(item.place_id),
      name: item.display_name,
      latitude: parseFloat(item.lat),
      longitude: parseFloat(item.lon),
    }));
  } catch {
    return [];
  }
}

export async function fetchDrivingRoute(fromLat, fromLon, toLat, toLon) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLon},${fromLat};${toLon},${toLat}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route) return fallbackRouteInfo(fromLat, fromLon, toLat, toLon);
    return {
      distanceMeters: Math.round(route.distance),
      durationSeconds: Math.round(route.duration),
      coordinates: route.geometry.coordinates.map(([lon, lat]) => ({
        latitude: lat,
        longitude: lon,
      })),
    };
  } catch {
    return fallbackRouteInfo(fromLat, fromLon, toLat, toLon);
  }
}

export function formatRouteBadge(distanceMeters, durationSeconds) {
  const distText =
    distanceMeters >= 1000
      ? `${(distanceMeters / 1000).toFixed(1)} km`
      : `${distanceMeters} m`;
  const mins = Math.max(1, Math.round(durationSeconds / 60));
  return `${distText} · ${mins} min route`;
}

export async function reverseGeocode(lat, lon) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'ParkSlot-Expo/1.0' } });
    const data = await res.json();
    const addr = data?.address || {};
    return (
      addr.suburb ||
      addr.neighbourhood ||
      addr.road ||
      addr.city_district ||
      addr.city ||
      data?.display_name?.split(',')?.[0] ||
      ''
    );
  } catch {
    return '';
  }
}
