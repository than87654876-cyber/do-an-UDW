export type RoleName = 'admin' | 'owner' | 'staff' | 'customer';

export type SlotStatus =
  | 'available'
  | 'reserved'
  | 'occupied'
  | 'maintenance'
  | 'unknown'
  | 'unregistered';

export type VehicleType = 'motorbike' | 'car';
export type OpenState = 'open' | 'closing_soon' | 'closed';

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  status: 'active' | 'inactive';
  roles: RoleName[];
}

export interface ParkingDevice {
  id: number;
  device_uid: string;
  slot_id: number | null;
  connection_status: 'online' | 'offline';
  last_seen_at: string | null;
  heartbeat_timeout_sec: number;
  threshold_cm: number;
}

export interface ParkingSlot {
  id: number;
  zone_id: number;
  lot_id: number;
  slot_code: string;
  vehicle_type: VehicleType;
  status: SlotStatus;
  manual_override: boolean;
  sensor_occupied: boolean | null;
  last_sensor_at: string | null;
  device?: ParkingDevice | null;
}

export interface ParkingZone {
  id: number;
  lot_id: number;
  name: string;
  floor: string;
  vehicle_type: VehicleType;
  slots?: ParkingSlot[];
}

export interface ParkingLot {
  id: number;
  code: string;
  name: string;
  address: string;
  contact_phone?: string | null;
  latitude: number;
  longitude: number;
  open_time: string;
  close_time: string;
  is_active: boolean;
  source?: 'parkingo' | 'osm';
  is_partner?: boolean;
  marker_color?: 'green' | 'amber' | 'red' | 'gray' | 'blue';
  freshness_level?: 'fresh' | 'aging' | 'stale' | 'unknown';
  osm_url?: string;
  distance_km?: number;
  available_count?: number | null;
  total_slots?: number | null;
  zones?: ParkingZone[];
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: string;
  read_at: string | null;
  created_at: string;
}
