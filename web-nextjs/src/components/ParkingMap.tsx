'use client';

import dynamic from 'next/dynamic';
import type { ParkingMapProps } from './ParkingMapClient';

export const ParkingMap = dynamic(() => import('./ParkingMapClient'), {
  ssr: false,
  loading: () => (
    <div
      className="osm-map-wrap"
      style={{
        height: 360,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#64748b',
        fontSize: 13,
      }}
    >
      OpenStreetMap...
    </div>
  ),
});

export type { ParkingMapProps };
