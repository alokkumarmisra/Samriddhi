import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

interface WaypointMarker {
  lat: number;
  lng: number;
  label: string;
}

interface LeafletRouteMapProps {
  coordinates: [number, number][];
  waypoints?: WaypointMarker[];
  heightClass?: string;
}

export const LeafletRouteMap: React.FC<LeafletRouteMapProps> = ({
  coordinates,
  waypoints = [],
  heightClass = 'h-80',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [26.9124, 75.7873],
      zoom: 6,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const validCoords = coordinates.filter(
      (c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])
    );

    if (validCoords.length >= 2) {
      const polyline = L.polyline(validCoords, {
        color: '#d97706',
        weight: 4,
        opacity: 0.9,
      }).addTo(group);

      const pins: WaypointMarker[] =
        waypoints.length >= 2
          ? waypoints
          : [
              { lat: validCoords[0][0], lng: validCoords[0][1], label: 'Origin' },
              {
                lat: validCoords[validCoords.length - 1][0],
                lng: validCoords[validCoords.length - 1][1],
                label: 'Destination',
              },
            ];

      pins.forEach((pt, idx) => {
        const isStart = idx === 0;
        const isEnd = idx === pins.length - 1;
        const color = isStart ? '#16a34a' : isEnd ? '#dc2626' : '#0f172a';
        const marker = L.circleMarker([pt.lat, pt.lng], {
          radius: 7,
          fillColor: color,
          color: '#ffffff',
          weight: 2,
          fillOpacity: 1,
        }).addTo(group);
        marker.bindTooltip(`${isStart ? 'Start' : isEnd ? 'Destination' : `Stop ${idx}`}: ${pt.label}`, {
          direction: 'top',
        });
      });

      map.fitBounds(polyline.getBounds(), { padding: [36, 36] });
    } else if (validCoords.length === 1) {
      L.circleMarker(validCoords[0], {
        radius: 7,
        fillColor: '#0f172a',
        color: '#ffffff',
        weight: 2,
        fillOpacity: 1,
      }).addTo(group);
      map.setView(validCoords[0], 11);
    }

    setTimeout(() => {
      map.invalidateSize();
    }, 80);
  }, [coordinates, waypoints]);

  return (
    <div
      ref={containerRef}
      data-testid="leaflet-route-map"
      className={`w-full ${heightClass} rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-900`}
    />
  );
};
