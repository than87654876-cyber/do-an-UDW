export type RoleName = 'admin' | 'owner' | 'staff' | 'customer';

export type SlotStatus =
  | 'available'
  | 'reserved'
  | 'occupied'
  | 'maintenance'
  | 'unknown'
  | 'unregistered';

export type VehicleType = 'motorbike' | 'car';
export type FreshnessLevel = 'fresh' | 'aging' | 'stale' | 'unknown';
export type MarkerColor = 'green' | 'amber' | 'red' | 'gray' | 'blue';
export type LotStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type OpenState = 'open' | 'closing_soon' | 'closed';

export type ReportType = 'closed' | 'wrong_location' | 'available_now' | 'full_now' | 'new_lot';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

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
  slot_code?: string;
  slot?: ParkingSlot | null;
  connection_status: 'online' | 'offline';
  last_seen_at: string | null;
  heartbeat_timeout_sec: number;
  threshold_cm: number;
  firmware_version: string;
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

export interface VehicleAvailability {
  total_capacity: number;
  occupied_count: number;
  reserved_count: number;
  maintenance_count: number;
  unknown_count: number;
  available_count: number;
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
  status?: LotStatus;
  owner_id: number;
  owner?: User;
  source?: 'parkingo' | 'osm';
  is_partner?: boolean;
  osm_url?: string;
  distance_km?: number;
  available_count?: number | null;
  total_slots?: number | null;
  occupied_count?: number;
  reserved_count?: number;
  maintenance_count?: number;
  availability_by_type?: Record<VehicleType, VehicleAvailability>;
  last_updated_at?: string | null;
  age_seconds?: number | null;
  freshness_level?: FreshnessLevel;
  marker_color?: MarkerColor;
  zones?: ParkingZone[];
}

export interface SensorLog {
  id: number;
  device_id: number;
  device_uid?: string;
  slot_id: number | null;
  distance_cm: number | null;
  is_occupied: boolean;
  samples: number;
  stable_count: number;
  is_heartbeat: boolean;
  rssi: number | null;
  seq: number | null;
  measured_at: string;
  created_at: string;
}

export interface AuditLog {
  id: number;
  actor_id: number | null;
  actor?: User | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  payload: Record<string, unknown> | null;
  created_at: string;
}

export interface LotReport {
  id: number;
  lot_id: number | null;
  lot_name: string;
  report_type: ReportType;
  note: string;
  reporter_name: string;
  latitude: number | null;
  longitude: number | null;
  status: ReportStatus;
  created_at: string;
}

export interface PeakHourPoint {
  hour: number;
  label: string;
  occupancy_pct: number;
  samples: number;
}

export interface DashboardOverview {
  total_lots: number;
  total_slots: number;
  available_slots: number;
  occupied_slots: number;
  reserved_slots: number;
  maintenance_slots: number;
  unknown_slots: number;
  online_devices: number;
  offline_devices: number;
  open_reports: number;
}
