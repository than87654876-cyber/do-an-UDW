import type { ParkingLot } from '@/types/api';

export interface MapLotMarker {
  id: number;
  name: string;
  lat: number;
  lng: number;
  source: 'parkingo' | 'osm';
  avail: number;
  color: string;
}

export interface MapPayload {
  lots: MapLotMarker[];
  user: { lat: number; lng: number } | null;
  radiusKm: number;
}

export function serializeMapPayload(params: {
  lots: ParkingLot[];
  userCoords: { latitude: number; longitude: number } | null;
  radiusKm?: number;
}): MapPayload {
  return {
    lots: params.lots.map((l) => ({
      id: l.id,
      name: l.name,
      lat: l.latitude,
      lng: l.longitude,
      source: l.source || 'parkingo',
      avail: l.available_count ?? 0,
      color: l.source === 'osm' ? 'blue' : l.marker_color || ((l.available_count ?? 0) > 0 ? 'green' : 'red'),
    })),
    user: params.userCoords
      ? { lat: params.userCoords.latitude, lng: params.userCoords.longitude }
      : null,
    radiusKm: Math.min(Math.max(params.radiusKm ?? 5, 1), 15),
  };
}

/**
 * Static Leaflet HTML shell mounted ONCE — receives dynamic updates via postMessage / window.__parkingoUpdate
 * to prevent map reload flicker when search filters or slots update.
 */
export function buildLeafletShellHtml(initialPayload: MapPayload): string {
  const initialJson = JSON.stringify(initialPayload).replace(/<\/script/gi, '<\\/script');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .pk-marker { background: transparent; border: none; }
    .pk-pin {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 4px 10px;
      border-radius: 999px;
      color: #ffffff;
      font-size: 12px;
      font-weight: 800;
      border: 2px solid #ffffff;
      white-space: nowrap;
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.28);
    }
    .pk-pin.green { background: #10b981; }
    .pk-pin.amber { background: #f59e0b; }
    .pk-pin.red { background: #ef4444; }
    .pk-pin.gray { background: #64748b; }
    .pk-pin.blue { background: #2563eb; }
    .user-dot {
      width: 16px;
      height: 16px;
      border-radius: 999px;
      background: #2563eb;
      border: 3px solid #ffffff;
      box-shadow: 0 0 0 6px rgba(37, 99, 235, 0.28);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      var initial = ${initialJson};
      var centerLat = initial.user ? initial.user.lat : (initial.lots[0] ? initial.lots[0].lat : 10.7731);
      var centerLng = initial.user ? initial.user.lng : (initial.lots[0] ? initial.lots[0].lng : 106.7009);

      var map = L.map('map', { zoomControl: true }).setView([centerLat, centerLng], 14);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
      }).addTo(map);

      var userLayer = L.layerGroup().addTo(map);
      var lotLayer = L.layerGroup().addTo(map);
      var lastCenterKey = '';

      function notifySelect(lotId) {
        var msg = JSON.stringify({ type: 'selectLot', id: lotId });
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(msg);
        } else if (window.parent && window.parent !== window) {
          window.parent.postMessage(msg, '*');
        }
      }

      window.__parkingoUpdate = function (payload) {
        if (!payload) return;
        userLayer.clearLayers();
        lotLayer.clearLayers();

        var bounds = [];
        if (payload.user) {
          bounds.push([payload.user.lat, payload.user.lng]);
          L.circle([payload.user.lat, payload.user.lng], {
            radius: Math.min(payload.radiusKm || 5, 10) * 1000,
            color: '#2563eb',
            weight: 1,
            fillColor: '#3b82f6',
            fillOpacity: 0.06
          }).addTo(userLayer);

          var userIcon = L.divIcon({
            className: 'pk-marker',
            html: '<div class="user-dot"></div>',
            iconSize: [16, 16],
            iconAnchor: [8, 8]
          });
          L.marker([payload.user.lat, payload.user.lng], { icon: userIcon }).addTo(userLayer);
        }

        (payload.lots || []).forEach(function (lot) {
          bounds.push([lot.lat, lot.lng]);
          var label = lot.source === 'osm' ? 'P · OSM' : ('P · ' + lot.avail);
          var icon = L.divIcon({
            className: 'pk-marker',
            html: '<div class="pk-pin ' + lot.color + '">' + label + '</div>',
            iconSize: [76, 28],
            iconAnchor: [38, 14]
          });
          var marker = L.marker([lot.lat, lot.lng], { icon: icon }).addTo(lotLayer);
          marker.on('click', function () {
            notifySelect(lot.id);
          });
        });

        var nextCenterKey = payload.user
          ? (payload.user.lat.toFixed(4) + ',' + payload.user.lng.toFixed(4) + ',' + (payload.radiusKm || 5))
          : ('lots-' + (payload.lots || []).length);

        if (nextCenterKey !== lastCenterKey) {
          lastCenterKey = nextCenterKey;
          if (bounds.length > 1) {
            map.fitBounds(bounds, { padding: [32, 32], maxZoom: 15 });
          } else if (bounds.length === 1) {
            map.setView(bounds[0], 14, { animate: true });
          }
        }
      };

      window.addEventListener('message', function (ev) {
        try {
          var data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
          if (data && data.type === 'updateMap') {
            window.__parkingoUpdate(data.payload);
          }
        } catch (e) {}
      });

      window.__parkingoUpdate(initial);
    })();
  </script>
</body>
</html>`;
}
