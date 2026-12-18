'use client';

import dynamic from 'next/dynamic';
import type { MapPickerProps } from './MapPickerClient';

export const MapPicker = dynamic(() => import('./MapPickerClient'), {
  ssr: false,
  loading: () => (
    <div
      className="osm-map-wrap"
      style={{
        height: 220,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#64748b',
        fontSize: 13,
      }}
    >
      OpenStreetMap Picker...
    </div>
  ),
});

export type { MapPickerProps };
