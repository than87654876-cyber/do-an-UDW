import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { NextResponse } from 'next/server';
import { haversineKm } from '@/lib/osm';
import { emitAvailabilityChange } from '@/lib/realtime-bus';
import { getAllowedOrigin, hashPassword, verifyPassword } from '@/lib/security';
import type {
  AuditLog,
  DashboardOverview,
  FreshnessLevel,
  LotReport,
  LotStatus,
  MarkerColor,
  ParkingDevice,
  ParkingLot,
  ParkingSlot,
  ParkingZone,
  PeakHourPoint,
  ReportStatus,
  ReportType,
  RoleName,
  SensorLog,
  SlotStatus,
  User,
  VehicleAvailability,
  VehicleType,
} from '@/types/parking';

export { fetchOsmParkingLots, haversineKm } from '@/lib/osm';

export const SESSION_COOKIE_NAME = 'parkingo_session';
const SESSION_TTL_MS = 7 * 24 * 3600_000;

interface DbSingleton {
  db: DatabaseSync;
  location: string;
}

const globalDb = globalThis as unknown as {
  __parkingoSqlite?: DbSingleton;
};

function resolveDbLocation(): string {
  if (process.env.PARKINGO_DB_PATH) {
    return process.env.PARKINGO_DB_PATH;
  }
  const dataDir = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  return path.join(dataDir, 'parkingo.sqlite');
}

function initSchemaAndSeed(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      roles_json TEXT NOT NULL,
      password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS parking_lots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      contact_phone TEXT,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      open_time TEXT NOT NULL DEFAULT '06:00',
      close_time TEXT NOT NULL DEFAULT '23:00',
      is_active INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'approved',
      owner_id INTEGER NOT NULL,
      last_availability_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS parking_zones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lot_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      floor TEXT NOT NULL,
      vehicle_type TEXT NOT NULL,
      FOREIGN KEY (lot_id) REFERENCES parking_lots(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS parking_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      zone_id INTEGER NOT NULL,
      lot_id INTEGER NOT NULL,
      slot_code TEXT NOT NULL,
      vehicle_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available',
      manual_override INTEGER NOT NULL DEFAULT 0,
      sensor_occupied INTEGER,
      last_sensor_at TEXT,
      FOREIGN KEY (zone_id) REFERENCES parking_zones(id) ON DELETE CASCADE,
      FOREIGN KEY (lot_id) REFERENCES parking_lots(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS parking_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_uid TEXT NOT NULL UNIQUE,
      slot_id INTEGER,
      connection_status TEXT NOT NULL DEFAULT 'online',
      last_seen_at TEXT,
      heartbeat_timeout_sec INTEGER NOT NULL DEFAULT 120,
      threshold_cm INTEGER NOT NULL DEFAULT 15,
      firmware_version TEXT NOT NULL DEFAULT 'v1.2.0',
      secret_token TEXT NOT NULL,
      FOREIGN KEY (slot_id) REFERENCES parking_slots(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sensor_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id INTEGER NOT NULL,
      device_uid TEXT NOT NULL,
      slot_id INTEGER,
      distance_cm REAL,
      is_occupied INTEGER NOT NULL DEFAULT 0,
      samples INTEGER NOT NULL DEFAULT 5,
      stable_count INTEGER NOT NULL DEFAULT 3,
      is_heartbeat INTEGER NOT NULL DEFAULT 0,
      rssi INTEGER,
      seq INTEGER,
      measured_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      payload_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'lot',
      read_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lot_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lot_id INTEGER,
      lot_name TEXT NOT NULL,
      report_type TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      reporter_name TEXT NOT NULL DEFAULT 'Tài xế ẩn danh',
      latitude REAL,
      longitude REAL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_slots_lot ON parking_slots(lot_id);
    CREATE INDEX IF NOT EXISTS idx_sensor_logs_device ON sensor_logs(device_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_reports_status ON lot_reports(status, id DESC);
  `);

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  if (Number(countRow.cnt) > 0) return;

  const now = new Date();
  const nowIso = now.toISOString();
  const defaultHash = hashPassword('Password123!');

  db.exec('BEGIN');
  try {
    const insUser = db.prepare(
      'INSERT INTO users (name, email, phone, status, roles_json, password_hash) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insUser.run('Admin PARKINGO', 'admin@parkingo.vn', '0901000001', 'active', JSON.stringify(['admin', 'owner']), defaultHash);
    insUser.run('Nguyễn Văn Chủ Bãi', 'owner@parkingo.vn', '0901000002', 'active', JSON.stringify(['owner']), defaultHash);
    insUser.run('Trần Nhân Viên', 'staff@parkingo.vn', '0901000003', 'active', JSON.stringify(['staff']), defaultHash);
    insUser.run('Lê Minh Tài Xế', 'customer@parkingo.vn', '0909888777', 'active', JSON.stringify(['customer']), defaultHash);

    const insLot = db.prepare(
      'INSERT INTO parking_lots (code, name, address, contact_phone, latitude, longitude, open_time, close_time, is_active, status, owner_id, last_availability_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insLot.run('LOT-01', 'PARKINGO Smart Hub — Quận 1', '123 Lê Lợi, Phường Bến Thành, Quận 1, TP.HCM', '0901000002', 10.7731, 106.7009, '05:30', '23:30', 1, 'approved', 2, nowIso);
    insLot.run('LOT-02', 'PARKINGO Nguyễn Huệ Plaza', '68 Nguyễn Huệ, Quận 1, TP.HCM', '0901000002', 10.7745, 106.7038, '06:00', '23:00', 1, 'approved', 2, nowIso);

    const insZone = db.prepare(
      'INSERT INTO parking_zones (lot_id, name, floor, vehicle_type) VALUES (?, ?, ?, ?)'
    );
    insZone.run(1, 'Khu A — Xe máy', 'Tầng trệt', 'motorbike');
    insZone.run(1, 'Khu B — Ô tô (IoT ESP32)', 'Tầng Hầm B1', 'car');
    insZone.run(2, 'Khu C — Tổng hợp', 'Tầng 1', 'car');

    const insSlot = db.prepare(
      'INSERT INTO parking_slots (zone_id, lot_id, slot_code, vehicle_type, status, manual_override, sensor_occupied, last_sensor_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insSlot.run(1, 1, 'A-01', 'motorbike', 'available', 0, 0, nowIso);
    insSlot.run(1, 1, 'A-02', 'motorbike', 'occupied', 0, 1, nowIso);
    insSlot.run(1, 1, 'A-03', 'motorbike', 'available', 0, 0, nowIso);
    insSlot.run(2, 1, 'B-01', 'car', 'available', 0, 0, nowIso);
    insSlot.run(2, 1, 'B-02', 'car', 'occupied', 0, 1, nowIso);
    insSlot.run(2, 1, 'B-03', 'car', 'maintenance', 1, null, null);
    insSlot.run(3, 2, 'C-01', 'car', 'available', 0, 0, nowIso);
    insSlot.run(3, 2, 'C-02', 'car', 'available', 0, 0, nowIso);
    insSlot.run(3, 2, 'C-03', 'motorbike', 'available', 0, 0, nowIso);
    insSlot.run(3, 2, 'C-04', 'motorbike', 'available', 0, 0, nowIso);

    const insDevice = db.prepare(
      'INSERT INTO parking_devices (device_uid, slot_id, connection_status, last_seen_at, heartbeat_timeout_sec, threshold_cm, firmware_version, secret_token) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insDevice.run('ESP32-LOT1-A01', 1, 'online', nowIso, 120, 15, 'v1.2.0', 'pk_dev_esp32_a01_secret_2026');
    insDevice.run('ESP32-LOT1-A02', 2, 'online', nowIso, 120, 15, 'v1.2.0', 'pk_dev_esp32_a02_secret_2026');
    insDevice.run('ESP32-LOT1-B01', 4, 'online', nowIso, 120, 25, 'v1.2.0', 'pk_dev_esp32_b01_secret_2026');

    // Seed realistic multi-hour sensor readings for Peak Hours analytics
    const insLog = db.prepare(
      'INSERT INTO sensor_logs (device_id, device_uid, slot_id, distance_cm, is_occupied, samples, stable_count, is_heartbeat, rssi, seq, measured_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const samplePattern: Array<[number, number, number]> = [
      [7, 1, 3],
      [8, 3, 4],
      [9, 4, 5],
      [10, 3, 5],
      [11, 4, 5],
      [12, 4, 5],
      [14, 2, 4],
      [17, 4, 5],
      [18, 5, 5],
      [19, 4, 5],
      [20, 2, 4],
    ];
    let seq = 1;
    for (const [hour, occ, total] of samplePattern) {
      for (let i = 0; i < total; i += 1) {
        const dt = new Date(now);
        dt.setHours(hour, 10 + i * 7, 0, 0);
        const occupied = i < occ ? 1 : 0;
        insLog.run(
          (i % 3) + 1,
          i % 3 === 0 ? 'ESP32-LOT1-A01' : i % 3 === 1 ? 'ESP32-LOT1-A02' : 'ESP32-LOT1-B01',
          i % 3 === 0 ? 1 : i % 3 === 1 ? 2 : 4,
          occupied ? 9.4 : 88.2,
          occupied,
          5,
          3,
          0,
          -53,
          seq,
          dt.toISOString(),
          nowIso
        );
        seq += 1;
      }
    }

    const insAudit = db.prepare(
      'INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insAudit.run(1, 'system.seed', 'parking_lot', 1, JSON.stringify({ engine: 'sqlite-wal' }), nowIso);
    insAudit.run(1, 'admin.lot_approve', 'parking_lot', 2, JSON.stringify({ code: 'LOT-02' }), nowIso);

    const insNotif = db.prepare(
      'INSERT INTO notifications (user_id, title, message, type, read_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insNotif.run(4, 'PARKINGO Smart Hub — Quận 1', 'Hiện có chỗ trống realtime cho cả xe máy và ô tô.', 'lot', null, nowIso);
    insNotif.run(2, 'Bãi xe đã được duyệt', 'Bãi xe PARKINGO Nguyễn Huệ Plaza (LOT-02) đã hiển thị công khai trên bản đồ.', 'lot', null, nowIso);

    const insReport = db.prepare(
      'INSERT INTO lot_reports (lot_id, lot_name, report_type, note, reporter_name, latitude, longitude, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insReport.run(
      1,
      'PARKINGO Smart Hub — Quận 1',
      'available_now',
      'Cổng vào đường Lê Lợi thông thoáng, còn nhiều chỗ xe máy.',
      'Tài xế Minh',
      10.7731,
      106.7009,
      'open',
      nowIso
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getDb(): DatabaseSync {
  const location = resolveDbLocation();
  if (globalDb.__parkingoSqlite && globalDb.__parkingoSqlite.location === location) {
    return globalDb.__parkingoSqlite.db;
  }
  if (globalDb.__parkingoSqlite) {
    try {
      globalDb.__parkingoSqlite.db.close();
    } catch {
      // ignore close error
    }
  }
  const db = new DatabaseSync(location);
  initSchemaAndSeed(db);
  globalDb.__parkingoSqlite = { db, location };
  return db;
}

export function closeDbForTests(): void {
  if (globalDb.__parkingoSqlite) {
    try {
      globalDb.__parkingoSqlite.db.close();
    } catch {
      // ignore
    }
    globalDb.__parkingoSqlite = undefined;
  }
}

function mapUserRow(row: Record<string, unknown>): User {
  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    phone: row.phone ? String(row.phone) : null,
    status: row.status === 'inactive' ? 'inactive' : 'active',
    roles: JSON.parse(String(row.roles_json || '["customer"]')) as RoleName[],
  };
}

function mapSlotRow(row: Record<string, unknown>): ParkingSlot {
  return {
    id: Number(row.id),
    zone_id: Number(row.zone_id),
    lot_id: Number(row.lot_id),
    slot_code: String(row.slot_code),
    vehicle_type: row.vehicle_type === 'motorbike' ? 'motorbike' : 'car',
    status: String(row.status) as SlotStatus,
    manual_override: Boolean(row.manual_override),
    sensor_occupied: row.sensor_occupied === null ? null : Boolean(row.sensor_occupied),
    last_sensor_at: row.last_sensor_at ? String(row.last_sensor_at) : null,
  };
}

function mapDeviceRow(row: Record<string, unknown>, slot?: ParkingSlot | null): ParkingDevice {
  return {
    id: Number(row.id),
    device_uid: String(row.device_uid),
    slot_id: row.slot_id === null ? null : Number(row.slot_id),
    slot_code: slot?.slot_code,
    slot: slot ?? null,
    connection_status: row.connection_status === 'offline' ? 'offline' : 'online',
    last_seen_at: row.last_seen_at ? String(row.last_seen_at) : null,
    heartbeat_timeout_sec: Number(row.heartbeat_timeout_sec),
    threshold_cm: Number(row.threshold_cm),
    firmware_version: String(row.firmware_version),
  };
}

export function addAuditLog(
  actorId: number | null,
  action: string,
  entityType: string,
  entityId: number | null,
  payload: Record<string, unknown> | null = null
): void {
  const db = getDb();
  db.prepare(
    'INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(actorId, action, entityType, entityId, payload ? JSON.stringify(payload) : null, new Date().toISOString());
}

function extractToken(req: Request): string | null {
  const auth = req.headers.get('authorization') || '';
  const bearer = auth.match(/^Bearer\s+(.+)$/i);
  if (bearer?.[1]) return bearer[1].trim();

  const cookieHeader = req.headers.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === SESSION_COOKIE_NAME && rest.length > 0) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

export function authenticateRequest(req: Request): User | null {
  const token = extractToken(req);
  if (!token) return null;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.*, s.expires_at FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!row) return null;
  if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return mapUserRow(row);
}

export function hasAnyRole(user: User | null, roles: RoleName[]): boolean {
  if (!user) return false;
  return user.roles.some((r) => roles.includes(r));
}

export function issueSessionToken(userId: number): string {
  const db = getDb();
  const token = `pk_${crypto.randomBytes(24).toString('hex')}`;
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    expiresIso,
    nowIso
  );
  return token;
}

export function revokeSessionFromRequest(req: Request): void {
  const token = extractToken(req);
  if (!token) return;
  getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function verifyCredentials(email: string, password: string): { user: User } | { error: string; status: number } {
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE lower(email) = ?').get(email.trim().toLowerCase());
  if (!row || !verifyPassword(password, String(row.password_hash))) {
    return { error: 'Email hoặc mật khẩu không chính xác.', status: 401 };
  }
  if (row.status !== 'active') {
    return { error: 'Tài khoản đang bị tạm khóa.', status: 403 };
  }
  return { user: mapUserRow(row) };
}

export function registerAccount(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
}): { user: User } | { error: string; status: number } {
  const db = getDb();
  const email = input.email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
  if (existing) return { error: 'Email này đã được đăng ký.', status: 422 };

  const hash = hashPassword(input.password);
  const res = db
    .prepare('INSERT INTO users (name, email, phone, status, roles_json, password_hash) VALUES (?, ?, ?, ?, ?, ?)')
    .run(input.name.trim(), email, input.phone?.trim() || null, 'active', JSON.stringify(['customer']), hash);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(res.lastInsertRowid))!;
  return { user: mapUserRow(row) };
}

function summarizeVehicleType(slots: ParkingSlot[]): VehicleAvailability {
  return {
    total_capacity: slots.length,
    occupied_count: slots.filter((s) => s.status === 'occupied' || s.status === 'unregistered').length,
    reserved_count: slots.filter((s) => s.status === 'reserved').length,
    maintenance_count: slots.filter((s) => s.status === 'maintenance').length,
    unknown_count: slots.filter((s) => s.status === 'unknown').length,
    available_count: slots.filter((s) => s.status === 'available').length,
  };
}

export function formatLotRow(
  lotRow: Record<string, unknown>,
  lat?: number | null,
  lng?: number | null,
  vehicleType?: VehicleType | null
): ParkingLot {
  const db = getDb();
  const lotId = Number(lotRow.id);

  const zoneRows = db.prepare('SELECT * FROM parking_zones WHERE lot_id = ? ORDER BY id ASC').all(lotId);
  const slotRows = db.prepare('SELECT * FROM parking_slots WHERE lot_id = ? ORDER BY slot_code ASC').all(lotId);
  const deviceRows = db.prepare('SELECT * FROM parking_devices WHERE slot_id IN (SELECT id FROM parking_slots WHERE lot_id = ?)').all(lotId);

  const devicesBySlot = new Map<number, ParkingDevice>();
  for (const d of deviceRows) {
    if (d.slot_id !== null) {
      devicesBySlot.set(Number(d.slot_id), mapDeviceRow(d));
    }
  }

  const allSlots: ParkingSlot[] = slotRows.map((sr) => {
    const s = mapSlotRow(sr);
    s.device = devicesBySlot.get(s.id) ?? null;
    return s;
  });

  const zones: ParkingZone[] = zoneRows.map((zr) => ({
    id: Number(zr.id),
    lot_id: lotId,
    name: String(zr.name),
    floor: String(zr.floor),
    vehicle_type: zr.vehicle_type === 'motorbike' ? 'motorbike' : 'car',
    slots: allSlots.filter((s) => s.zone_id === Number(zr.id)),
  }));

  const filteredSlots = vehicleType ? allSlots.filter((s) => s.vehicle_type === vehicleType) : allSlots;
  const motoSummary = summarizeVehicleType(allSlots.filter((s) => s.vehicle_type === 'motorbike'));
  const carSummary = summarizeVehicleType(allSlots.filter((s) => s.vehicle_type === 'car'));

  const total_slots = filteredSlots.length;
  const available_count = filteredSlots.filter((s) => s.status === 'available').length;
  const occupied_count = filteredSlots.filter((s) => s.status === 'occupied' || s.status === 'unregistered').length;
  const reserved_count = filteredSlots.filter((s) => s.status === 'reserved').length;
  const maintenance_count = filteredSlots.filter((s) => s.status === 'maintenance').length;
  const unknown_count = filteredSlots.filter((s) => s.status === 'unknown').length;

  const timestamps = [
    String(lotRow.last_availability_at),
    ...allSlots.map((s) => s.last_sensor_at).filter((v): v is string => Boolean(v)),
  ]
    .map((t) => new Date(t).getTime())
    .filter((ms) => !Number.isNaN(ms));

  const latestMs = timestamps.length > 0 ? Math.max(...timestamps) : null;
  const age_seconds = latestMs ? Math.max(0, Math.round((Date.now() - latestMs) / 1000)) : null;

  let freshness_level: FreshnessLevel = 'unknown';
  if (total_slots > 0 && unknown_count === total_slots) {
    freshness_level = 'unknown';
  } else if (age_seconds !== null) {
    if (age_seconds <= 120) freshness_level = 'fresh';
    else if (age_seconds <= 600) freshness_level = 'aging';
    else freshness_level = 'stale';
  }

  let marker_color: MarkerColor = 'gray';
  if (freshness_level === 'unknown' || total_slots === 0) {
    marker_color = 'gray';
  } else if (available_count === 0) {
    marker_color = 'red';
  } else if (available_count / total_slots <= 0.35) {
    marker_color = 'amber';
  } else {
    marker_color = 'green';
  }

  const ownerRow = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(lotRow.owner_id));
  const lotLat = Number(lotRow.latitude);
  const lotLng = Number(lotRow.longitude);
  const distance_km =
    lat !== undefined && lat !== null && lng !== undefined && lng !== null
      ? haversineKm(lat, lng, lotLat, lotLng)
      : undefined;

  return {
    id: lotId,
    code: String(lotRow.code),
    name: String(lotRow.name),
    address: String(lotRow.address),
    contact_phone: lotRow.contact_phone ? String(lotRow.contact_phone) : null,
    latitude: lotLat,
    longitude: lotLng,
    open_time: String(lotRow.open_time),
    close_time: String(lotRow.close_time),
    is_active: Boolean(lotRow.is_active),
    status: String(lotRow.status) as LotStatus,
    owner_id: Number(lotRow.owner_id),
    owner: ownerRow ? mapUserRow(ownerRow) : undefined,
    source: 'parkingo',
    is_partner: true,
    distance_km,
    available_count,
    total_slots,
    occupied_count,
    reserved_count,
    maintenance_count,
    availability_by_type: { motorbike: motoSummary, car: carSummary },
    last_updated_at: latestMs ? new Date(latestMs).toISOString() : String(lotRow.last_availability_at),
    age_seconds,
    freshness_level,
    marker_color,
    zones,
  };
}

export function listApprovedLots(lat?: number | null, lng?: number | null, vehicleType?: VehicleType | null): ParkingLot[] {
  const rows = getDb()
    .prepare("SELECT * FROM parking_lots WHERE is_active = 1 AND status = 'approved' ORDER BY id ASC")
    .all();
  return rows.map((r) => formatLotRow(r, lat, lng, vehicleType));
}

export function getLotById(id: number): ParkingLot | null {
  const row = getDb().prepare('SELECT * FROM parking_lots WHERE id = ?').get(id);
  return row ? formatLotRow(row) : null;
}

export function listOwnerLots(user: User): ParkingLot[] {
  const db = getDb();
  const isPrivileged = hasAnyRole(user, ['admin', 'staff']);
  const rows = isPrivileged
    ? db.prepare('SELECT * FROM parking_lots ORDER BY id DESC').all()
    : db.prepare('SELECT * FROM parking_lots WHERE owner_id = ? ORDER BY id DESC').all(user.id);
  return rows.map((r) => formatLotRow(r));
}

export function createParkingLot(
  user: User,
  input: {
    code: string;
    name: string;
    address: string;
    contact_phone?: string | null;
    latitude: number;
    longitude: number;
    open_time?: string;
    close_time?: string;
    motorbike_capacity?: number;
    car_capacity?: number;
  }
): { lot: ParkingLot; status: LotStatus } | { error: string; httpStatus: number } {
  const db = getDb();
  const code = input.code.trim().toUpperCase();
  const existing = db.prepare('SELECT id FROM parking_lots WHERE upper(code) = ?').get(code);
  if (existing) return { error: `Mã bãi ${code} đã tồn tại.`, httpStatus: 422 };

  const nowIso = new Date().toISOString();
  const initialStatus: LotStatus = user.roles.includes('admin') ? 'approved' : 'pending';

  let newLotId = 0;
  db.exec('BEGIN');
  try {
    const lotRes = db
      .prepare(
        'INSERT INTO parking_lots (code, name, address, contact_phone, latitude, longitude, open_time, close_time, is_active, status, owner_id, last_availability_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        code,
        input.name.trim(),
        input.address.trim(),
        input.contact_phone?.trim() || user.phone,
        input.latitude,
        input.longitude,
        input.open_time || '06:00',
        input.close_time || '23:00',
        1,
        initialStatus,
        user.id,
        nowIso
      );
    newLotId = Number(lotRes.lastInsertRowid);

    const insZone = db.prepare('INSERT INTO parking_zones (lot_id, name, floor, vehicle_type) VALUES (?, ?, ?, ?)');
    const insSlot = db.prepare(
      'INSERT INTO parking_slots (zone_id, lot_id, slot_code, vehicle_type, status, manual_override, sensor_occupied, last_sensor_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );

    const motoCap = Math.max(0, Math.min(50, Math.floor(Number(input.motorbike_capacity || 0))));
    if (motoCap > 0) {
      const zRes = insZone.run(newLotId, 'Khu A — Xe máy', 'Tầng trệt', 'motorbike');
      const zoneId = Number(zRes.lastInsertRowid);
      for (let i = 1; i <= motoCap; i += 1) {
        insSlot.run(zoneId, newLotId, `M-${String(i).padStart(2, '0')}`, 'motorbike', 'available', 0, 0, nowIso);
      }
    }

    const carCap = Math.max(0, Math.min(50, Math.floor(Number(input.car_capacity || 0))));
    if (carCap > 0) {
      const zRes = insZone.run(newLotId, 'Khu B — Ô tô', 'Tầng Hầm', 'car');
      const zoneId = Number(zRes.lastInsertRowid);
      for (let i = 1; i <= carCap; i += 1) {
        insSlot.run(zoneId, newLotId, `C-${String(i).padStart(2, '0')}`, 'car', 'available', 0, 0, nowIso);
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  addAuditLog(user.id, 'lot.create', 'parking_lot', newLotId, { code, status: initialStatus });
  emitAvailabilityChange('lot.create');

  return { lot: getLotById(newLotId)!, status: initialStatus };
}

export function updateParkingLot(
  user: User,
  lotId: number,
  patch: {
    name?: string;
    address?: string;
    contact_phone?: string | null;
    open_time?: string;
    close_time?: string;
    latitude?: number;
    longitude?: number;
  }
): { lot: ParkingLot } | { error: string; httpStatus: number } {
  const db = getDb();
  const row = db.prepare('SELECT * FROM parking_lots WHERE id = ?').get(lotId);
  if (!row) return { error: 'Không tìm thấy bãi xe.', httpStatus: 404 };
  if (Number(row.owner_id) !== user.id && !user.roles.includes('admin')) {
    return { error: 'Bạn không có quyền chỉnh sửa bãi xe này.', httpStatus: 403 };
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    'UPDATE parking_lots SET name = ?, address = ?, contact_phone = ?, open_time = ?, close_time = ?, latitude = ?, longitude = ?, last_availability_at = ? WHERE id = ?'
  ).run(
    patch.name?.trim() || String(row.name),
    patch.address?.trim() || String(row.address),
    patch.contact_phone !== undefined ? patch.contact_phone : (row.contact_phone as string | null),
    patch.open_time?.trim() || String(row.open_time),
    patch.close_time?.trim() || String(row.close_time),
    patch.latitude !== undefined && !Number.isNaN(patch.latitude) ? patch.latitude : Number(row.latitude),
    patch.longitude !== undefined && !Number.isNaN(patch.longitude) ? patch.longitude : Number(row.longitude),
    nowIso,
    lotId
  );

  addAuditLog(user.id, 'lot.update', 'parking_lot', lotId, patch);
  emitAvailabilityChange('lot.update');
  return { lot: getLotById(lotId)! };
}

export function decideParkingLot(
  actor: User,
  lotId: number,
  action: 'approve' | 'reject' | 'suspend'
): { lot: ParkingLot } | { error: string; httpStatus: number } {
  const db = getDb();
  const row = db.prepare('SELECT * FROM parking_lots WHERE id = ?').get(lotId);
  if (!row) return { error: 'Không tìm thấy bãi xe.', httpStatus: 404 };

  const statusMap: Record<'approve' | 'reject' | 'suspend', LotStatus> = {
    approve: 'approved',
    reject: 'rejected',
    suspend: 'suspended',
  };
  const nextStatus = statusMap[action];
  const nowIso = new Date().toISOString();

  db.prepare('UPDATE parking_lots SET status = ?, is_active = ?, last_availability_at = ? WHERE id = ?').run(
    nextStatus,
    action === 'approve' ? 1 : Number(row.is_active),
    nowIso,
    lotId
  );

  addAuditLog(actor.id, `admin.lot_${action}`, 'parking_lot', lotId, { code: String(row.code) });
  emitAvailabilityChange(`admin.lot_${action}`);
  return { lot: getLotById(lotId)! };
}

export function createZone(
  user: User,
  lotId: number,
  input: { name: string; floor: string; vehicle_type: VehicleType }
): ParkingZone | null {
  const db = getDb();
  const lot = db.prepare('SELECT id FROM parking_lots WHERE id = ?').get(lotId);
  if (!lot) return null;

  const res = db
    .prepare('INSERT INTO parking_zones (lot_id, name, floor, vehicle_type) VALUES (?, ?, ?, ?)')
    .run(lotId, input.name.trim(), input.floor.trim() || 'Tầng trệt', input.vehicle_type);
  const zoneId = Number(res.lastInsertRowid);
  db.prepare('UPDATE parking_lots SET last_availability_at = ? WHERE id = ?').run(new Date().toISOString(), lotId);
  addAuditLog(user.id, 'zone.create', 'parking_zone', zoneId, { name: input.name });
  return { id: zoneId, lot_id: lotId, name: input.name.trim(), floor: input.floor.trim() || 'Tầng trệt', vehicle_type: input.vehicle_type };
}

export function createSlot(
  user: User,
  lotId: number,
  input: { zone_id: number; slot_code: string; vehicle_type: VehicleType }
): ParkingSlot | null {
  const db = getDb();
  const zone = db.prepare('SELECT id FROM parking_zones WHERE id = ? AND lot_id = ?').get(input.zone_id, lotId);
  if (!zone) return null;

  const nowIso = new Date().toISOString();
  const code = input.slot_code.trim().toUpperCase();
  const res = db
    .prepare(
      'INSERT INTO parking_slots (zone_id, lot_id, slot_code, vehicle_type, status, manual_override, sensor_occupied, last_sensor_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(input.zone_id, lotId, code, input.vehicle_type, 'available', 0, 0, nowIso);
  const slotId = Number(res.lastInsertRowid);
  db.prepare('UPDATE parking_lots SET last_availability_at = ? WHERE id = ?').run(nowIso, lotId);
  addAuditLog(user.id, 'slot.create', 'parking_slot', slotId, { slot_code: code });
  emitAvailabilityChange('slot.create');
  const row = db.prepare('SELECT * FROM parking_slots WHERE id = ?').get(slotId)!;
  return mapSlotRow(row);
}

export function listSlotsByLot(lotId: number): ParkingSlot[] {
  return getDb()
    .prepare('SELECT * FROM parking_slots WHERE lot_id = ? ORDER BY slot_code ASC')
    .all(lotId)
    .map(mapSlotRow);
}

export function updateSlotStatus(
  user: User,
  slotId: number,
  status: SlotStatus,
  manualOverride: boolean
): ParkingSlot | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM parking_slots WHERE id = ?').get(slotId);
  if (!row) return null;

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE parking_slots SET status = ?, manual_override = ?, last_sensor_at = ? WHERE id = ?').run(
    status,
    manualOverride ? 1 : 0,
    nowIso,
    slotId
  );
  db.prepare('UPDATE parking_lots SET last_availability_at = ? WHERE id = ?').run(nowIso, Number(row.lot_id));
  addAuditLog(user.id, 'slot.status_update', 'parking_slot', slotId, { slot_code: String(row.slot_code), status });
  emitAvailabilityChange('slot.status_update');

  const updated = db.prepare('SELECT * FROM parking_slots WHERE id = ?').get(slotId)!;
  return mapSlotRow(updated);
}

export function listDevices(): ParkingDevice[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM parking_devices ORDER BY id ASC').all();
  return rows.map((r) => {
    const slotRow = r.slot_id !== null ? db.prepare('SELECT * FROM parking_slots WHERE id = ?').get(Number(r.slot_id)) : undefined;
    return mapDeviceRow(r, slotRow ? mapSlotRow(slotRow) : null);
  });
}

export function getDeviceLogs(deviceId: number): SensorLog[] {
  return getDb()
    .prepare('SELECT * FROM sensor_logs WHERE device_id = ? ORDER BY id DESC LIMIT 50')
    .all(deviceId)
    .map((r) => ({
      id: Number(r.id),
      device_id: Number(r.device_id),
      device_uid: String(r.device_uid),
      slot_id: r.slot_id === null ? null : Number(r.slot_id),
      distance_cm: r.distance_cm === null ? null : Number(r.distance_cm),
      is_occupied: Boolean(r.is_occupied),
      samples: Number(r.samples),
      stable_count: Number(r.stable_count),
      is_heartbeat: Boolean(r.is_heartbeat),
      rssi: r.rssi === null ? null : Number(r.rssi),
      seq: r.seq === null ? null : Number(r.seq),
      measured_at: String(r.measured_at),
      created_at: String(r.created_at),
    }));
}

export function ingestDeviceTelemetry(
  deviceToken: string,
  body: {
    device_uid?: string;
    distance_cm?: number | null;
    is_occupied?: boolean;
    samples?: number;
    stable_count?: number;
    heartbeat?: boolean;
    rssi?: number | null;
    seq?: number | null;
    measured_at?: string;
  }
): { device_uid: string; connection_status: string; slot_status: string } | { error: string; httpStatus: number } {
  const db = getDb();
  const uid = (body.device_uid || '').trim();
  const device = db.prepare('SELECT * FROM parking_devices WHERE device_uid = ?').get(uid);
  if (!device || !deviceToken || String(device.secret_token) !== deviceToken) {
    return { error: 'Xác thực thiết bị IoT thất bại.', httpStatus: 401 };
  }

  const nowIso = new Date().toISOString();
  const isOccupied = Boolean(body.is_occupied);

  db.prepare('UPDATE parking_devices SET connection_status = ?, last_seen_at = ? WHERE id = ?').run(
    'online',
    nowIso,
    Number(device.id)
  );

  let slotStatus = 'unknown';
  if (device.slot_id !== null) {
    const slot = db.prepare('SELECT * FROM parking_slots WHERE id = ?').get(Number(device.slot_id));
    if (slot) {
      const keepMaintenance = Boolean(slot.manual_override) && String(slot.status) === 'maintenance';
      slotStatus = keepMaintenance ? 'maintenance' : isOccupied ? 'occupied' : 'available';
      db.prepare(
        'UPDATE parking_slots SET sensor_occupied = ?, last_sensor_at = ?, status = ?, manual_override = ? WHERE id = ?'
      ).run(isOccupied ? 1 : 0, nowIso, slotStatus, keepMaintenance ? 1 : 0, Number(slot.id));
      db.prepare('UPDATE parking_lots SET last_availability_at = ? WHERE id = ?').run(nowIso, Number(slot.lot_id));
    }
  }

  db.prepare(
    'INSERT INTO sensor_logs (device_id, device_uid, slot_id, distance_cm, is_occupied, samples, stable_count, is_heartbeat, rssi, seq, measured_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    Number(device.id),
    uid,
    device.slot_id === null ? null : Number(device.slot_id),
    body.distance_cm !== undefined && body.distance_cm !== null ? Number(body.distance_cm) : null,
    isOccupied ? 1 : 0,
    Number(body.samples ?? 5),
    Number(body.stable_count ?? 3),
    body.heartbeat ? 1 : 0,
    body.rssi !== undefined && body.rssi !== null ? Number(body.rssi) : null,
    body.seq !== undefined && body.seq !== null ? Number(body.seq) : null,
    body.measured_at || nowIso,
    nowIso
  );

  emitAvailabilityChange('iot.ingest');
  return { device_uid: uid, connection_status: 'online', slot_status: slotStatus };
}

export function simulateDeviceOffline(actor: User, deviceId: number): ParkingDevice | null {
  const db = getDb();
  const device = db.prepare('SELECT * FROM parking_devices WHERE id = ?').get(deviceId);
  if (!device) return null;

  db.prepare('UPDATE parking_devices SET connection_status = ? WHERE id = ?').run('offline', deviceId);
  let slotObj: ParkingSlot | null = null;
  if (device.slot_id !== null) {
    const slot = db.prepare('SELECT * FROM parking_slots WHERE id = ?').get(Number(device.slot_id));
    if (slot) {
      if (!slot.manual_override) {
        db.prepare('UPDATE parking_slots SET status = ? WHERE id = ?').run('unknown', Number(slot.id));
        db.prepare('UPDATE parking_lots SET last_availability_at = ? WHERE id = ?').run(
          new Date().toISOString(),
          Number(slot.lot_id)
        );
      }
      const freshSlot = db.prepare('SELECT * FROM parking_slots WHERE id = ?').get(Number(slot.id))!;
      slotObj = mapSlotRow(freshSlot);
    }
  }

  addAuditLog(actor.id, 'iot.simulate_offline', 'parking_device', deviceId, { device_uid: String(device.device_uid) });
  emitAvailabilityChange('iot.simulate_offline');
  const updated = db.prepare('SELECT * FROM parking_devices WHERE id = ?').get(deviceId)!;
  return mapDeviceRow(updated, slotObj);
}

export function sweepDeviceHeartbeats(): { checked: number; offline_count: number } {
  const db = getDb();
  const devices = db.prepare('SELECT * FROM parking_devices').all();
  const now = Date.now();
  let offlineCount = 0;

  for (const d of devices) {
    const lastMs = d.last_seen_at ? new Date(String(d.last_seen_at)).getTime() : 0;
    const elapsedSec = (now - lastMs) / 1000;
    if (!lastMs || elapsedSec > Number(d.heartbeat_timeout_sec)) {
      db.prepare('UPDATE parking_devices SET connection_status = ? WHERE id = ?').run('offline', Number(d.id));
      offlineCount += 1;
      if (d.slot_id !== null) {
        db.prepare('UPDATE parking_slots SET status = ? WHERE id = ? AND manual_override = 0').run('unknown', Number(d.slot_id));
      }
    }
  }

  if (offlineCount > 0) emitAvailabilityChange('iot.heartbeat_sweep');
  return { checked: devices.length, offline_count: offlineCount };
}

export function buildOverview(): DashboardOverview {
  const db = getDb();
  const totalLots = Number((db.prepare('SELECT COUNT(*) AS c FROM parking_lots WHERE is_active = 1').get() as { c: number }).c);
  const slots = db.prepare('SELECT status FROM parking_slots').all();
  const devices = db.prepare('SELECT connection_status FROM parking_devices').all();
  const openReports = Number((db.prepare("SELECT COUNT(*) AS c FROM lot_reports WHERE status = 'open'").get() as { c: number }).c);

  return {
    total_lots: totalLots,
    total_slots: slots.length,
    available_slots: slots.filter((s) => s.status === 'available').length,
    occupied_slots: slots.filter((s) => s.status === 'occupied' || s.status === 'unregistered').length,
    reserved_slots: slots.filter((s) => s.status === 'reserved').length,
    maintenance_slots: slots.filter((s) => s.status === 'maintenance').length,
    unknown_slots: slots.filter((s) => s.status === 'unknown').length,
    online_devices: devices.filter((d) => d.connection_status === 'online').length,
    offline_devices: devices.filter((d) => d.connection_status === 'offline').length,
    open_reports: openReports,
  };
}

export function getPeakHours(lotId?: number | null): PeakHourPoint[] {
  const db = getDb();
  const rows = lotId
    ? db
        .prepare(
          `SELECT sl.measured_at, sl.is_occupied FROM sensor_logs sl
           JOIN parking_slots ps ON ps.id = sl.slot_id
           WHERE ps.lot_id = ?
           ORDER BY sl.id DESC LIMIT 500`
        )
        .all(lotId)
    : db.prepare('SELECT measured_at, is_occupied FROM sensor_logs ORDER BY id DESC LIMIT 500').all();

  const buckets = new Map<number, { occ: number; total: number }>();
  for (let h = 6; h <= 22; h += 1) {
    buckets.set(h, { occ: 0, total: 0 });
  }

  for (const r of rows) {
    const dt = new Date(String(r.measured_at));
    if (Number.isNaN(dt.getTime())) continue;
    const h = dt.getHours();
    const b = buckets.get(h);
    if (!b) continue;
    b.total += 1;
    if (r.is_occupied) b.occ += 1;
  }

  return Array.from(buckets.entries()).map(([hour, stats]) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}h`,
    occupancy_pct: stats.total > 0 ? Math.round((stats.occ / stats.total) * 100) : 0,
    samples: stats.total,
  }));
}

export function createCommunityReport(input: {
  lot_id?: number | null;
  lot_name: string;
  report_type: ReportType;
  note?: string;
  reporter_name?: string;
  latitude?: number | null;
  longitude?: number | null;
}): LotReport {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      'INSERT INTO lot_reports (lot_id, lot_name, report_type, note, reporter_name, latitude, longitude, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      input.lot_id ?? null,
      input.lot_name.trim(),
      input.report_type,
      (input.note || '').trim(),
      (input.reporter_name || 'Tài xế cộng đồng').trim(),
      input.latitude ?? null,
      input.longitude ?? null,
      'open',
      nowIso
    );
  const row = db.prepare('SELECT * FROM lot_reports WHERE id = ?').get(Number(res.lastInsertRowid))!;
  return mapReportRow(row);
}

function mapReportRow(r: Record<string, unknown>): LotReport {
  return {
    id: Number(r.id),
    lot_id: r.lot_id === null ? null : Number(r.lot_id),
    lot_name: String(r.lot_name),
    report_type: String(r.report_type) as ReportType,
    note: String(r.note || ''),
    reporter_name: String(r.reporter_name || 'Tài xế cộng đồng'),
    latitude: r.latitude === null ? null : Number(r.latitude),
    longitude: r.longitude === null ? null : Number(r.longitude),
    status: String(r.status) as ReportStatus,
    created_at: String(r.created_at),
  };
}

export function listCommunityReports(limit = 50): LotReport[] {
  return getDb()
    .prepare('SELECT * FROM lot_reports ORDER BY id DESC LIMIT ?')
    .all(limit)
    .map(mapReportRow);
}

export function updateCommunityReportStatus(
  actor: User,
  reportId: number,
  status: ReportStatus
): LotReport | null {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM lot_reports WHERE id = ?').get(reportId);
  if (!existing) return null;
  db.prepare('UPDATE lot_reports SET status = ? WHERE id = ?').run(status, reportId);
  addAuditLog(actor.id, 'admin.report_update', 'lot_report', reportId, { status });
  const updated = db.prepare('SELECT * FROM lot_reports WHERE id = ?').get(reportId)!;
  return mapReportRow(updated);
}

export function listUsers(): User[] {
  return getDb().prepare('SELECT * FROM users ORDER BY id ASC').all().map(mapUserRow);
}

export function updateUserRoles(actor: User, userId: number, roles: RoleName[]): User | null {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!existing) return null;
  const unique = Array.from(new Set(roles));
  db.prepare('UPDATE users SET roles_json = ? WHERE id = ?').run(JSON.stringify(unique), userId);
  addAuditLog(actor.id, 'admin.roles_update', 'user', userId, { roles: unique });
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)!;
  return mapUserRow(updated);
}

export function listAuditLogs(limit = 50): AuditLog[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?').all(limit);
  const usersById = new Map<number, User>();
  for (const u of listUsers()) usersById.set(u.id, u);

  return rows.map((r) => ({
    id: Number(r.id),
    actor_id: r.actor_id === null ? null : Number(r.actor_id),
    actor: r.actor_id === null ? null : (usersById.get(Number(r.actor_id)) ?? null),
    action: String(r.action),
    entity_type: String(r.entity_type),
    entity_id: r.entity_id === null ? null : Number(r.entity_id),
    payload: r.payload_json ? (JSON.parse(String(r.payload_json)) as Record<string, unknown>) : null,
    created_at: String(r.created_at),
  }));
}

export function listNotifications(userId: number) {
  return getDb()
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30')
    .all(userId)
    .map((r) => ({
      id: Number(r.id),
      user_id: Number(r.user_id),
      title: String(r.title),
      message: String(r.message),
      type: String(r.type),
      read_at: r.read_at ? String(r.read_at) : null,
      created_at: String(r.created_at),
    }));
}

function corsHeaders(req?: Request): Record<string, string> {
  const origin = getAllowedOrigin(req);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Device-Token',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  };
  if (origin !== '*') {
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

export function jsonOk<T>(data: T, status = 200, extra?: Record<string, unknown>, req?: Request) {
  return NextResponse.json({ ...extra, data }, { status, headers: corsHeaders(req) });
}

export function jsonError(message: string, status = 400, req?: Request) {
  return NextResponse.json({ message }, { status, headers: corsHeaders(req) });
}

export function jsonOptions(req?: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}

export function attachSessionCookie(res: NextResponse, token: string): NextResponse {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.HTTPS === 'true',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}

export function validSlotStatus(value: unknown): value is SlotStatus {
  return (
    value === 'available' ||
    value === 'reserved' ||
    value === 'occupied' ||
    value === 'maintenance' ||
    value === 'unknown' ||
    value === 'unregistered'
  );
}
