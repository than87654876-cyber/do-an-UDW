import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP_DB = path.join(os.tmpdir(), `parkingo-test-${Date.now()}.sqlite`);

let serverProc = null;

async function waitForServer() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`${BASE}/api/v1/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Next.js test server failed to start on ${BASE}`);
}

async function api(urlPath, opts = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    ...opts,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, json };
}

describe('PARKINGO Next.js Full-Stack E2E (SQLite WAL + Security + IoT + Reports + SSE)', () => {
  before(async () => {
    const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
    serverProc = spawn(process.execPath, [nextBin, 'start', '-p', String(PORT)], {
      cwd: process.cwd(),
      env: { ...process.env, PARKINGO_DB_PATH: TMP_DB },
      stdio: 'ignore',
    });
    await waitForServer();
  });

  after(() => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
    }
    for (const suffix of ['', '-wal', '-shm']) {
      const f = `${TMP_DB}${suffix}`;
      if (fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch {
          // ignore windows file lock on exit
        }
      }
    }
  });

  it('serves SQLite WAL health check and sorted nearby lots', async () => {
    const health = await api('/api/v1/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.data.database, 'sqlite-wal');
    assert.equal(health.json.data.runtime, 'next.js');

    const nearby = await api('/api/v1/parking-lots/nearby?lat=10.7731&lng=106.7009&radius=10');
    assert.equal(nearby.status, 200);
    assert.ok(nearby.json.data.length >= 2);
    assert.equal(nearby.json.data[0].code, 'LOT-01');
  });

  it('enforces scrypt password verification, HttpOnly cookie, RBAC, and login rate limit', async () => {
    // Customer login
    const custLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'customer@parkingo.vn', password: 'Password123!' }),
    });
    assert.equal(custLogin.status, 200);
    const cookie = custLogin.headers.get('set-cookie') || '';
    assert.match(cookie, /parkingo_session=/);
    assert.match(cookie, /HttpOnly/i);

    // Customer blocked from admin/overview endpoints
    const custOv = await api('/api/v1/dashboard/overview', {
      headers: { Authorization: `Bearer ${custLogin.json.data.token}` },
    });
    assert.equal(custOv.status, 403);

    // Brute-force rate limiter triggers 429
    let hit429 = false;
    for (let i = 0; i < 12; i += 1) {
      const bad = await api('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'ratelimit-test@parkingo.vn', password: 'wrong' }),
      });
      if (bad.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true);
  });

  it('runs owner lot registration (pending) -> admin approval (approved) -> public visibility', async () => {
    const ownerLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'owner@parkingo.vn', password: 'Password123!' }),
    });
    const adminLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@parkingo.vn', password: 'Password123!' }),
    });

    const created = await api('/api/v1/owner/parking-lots', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerLogin.json.data.token}` },
      body: JSON.stringify({
        code: 'LOT-E2E-09',
        name: 'Bãi giữ xe Thảo Điền E2E',
        address: '10 Xuân Thủy, TP. Thủ Đức',
        latitude: 10.8035,
        longitude: 106.7335,
        motorbike_capacity: 4,
        car_capacity: 2,
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.data.status, 'pending');
    const newId = created.json.data.id;

    // Pending lot must not appear publicly
    const beforeApprove = await api('/api/v1/parking-lots/nearby?lat=10.8035&lng=106.7335&radius=5');
    assert.equal(beforeApprove.json.data.some((l) => l.id === newId), false);

    // Admin approves
    const approved = await api(`/api/v1/admin/parking-lots/${newId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminLogin.json.data.token}` },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.json.data.status, 'approved');

    // Now visible publicly
    const afterApprove = await api('/api/v1/parking-lots/nearby?lat=10.8035&lng=106.7335&radius=5');
    assert.equal(afterApprove.json.data.some((l) => l.id === newId), true);
  });

  it('validates IoT device auth, telemetry slot transition, and offline unknown fallback', async () => {
    const bad = await api('/api/v1/devices/ingest', {
      method: 'POST',
      headers: { 'X-Device-Token': 'invalid-secret' },
      body: JSON.stringify({ device_uid: 'ESP32-LOT1-A01', is_occupied: true }),
    });
    assert.equal(bad.status, 401);

    const occ = await api('/api/v1/devices/ingest', {
      method: 'POST',
      headers: { 'X-Device-Token': 'pk_dev_esp32_a01_secret_2026' },
      body: JSON.stringify({ device_uid: 'ESP32-LOT1-A01', distance_cm: 8.5, is_occupied: true }),
    });
    assert.equal(occ.status, 200);
    assert.equal(occ.json.data.slot_status, 'occupied');

    const adminLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@parkingo.vn', password: 'Password123!' }),
    });
    const offline = await api('/api/v1/devices/1/simulate-offline', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminLogin.json.data.token}` },
    });
    assert.equal(offline.status, 200);
    assert.equal(offline.json.data.slot.status, 'unknown');
  });

  it('handles community driver reports, admin resolution, peak hours, and SSE stream', async () => {
    const rep = await api('/api/v1/reports', {
      method: 'POST',
      body: JSON.stringify({
        lot_id: 1,
        lot_name: 'PARKINGO Smart Hub — Quận 1',
        report_type: 'full_now',
        note: 'Đang đông xe giờ tan tầm',
        reporter_name: 'Tài xế Test',
      }),
    });
    assert.equal(rep.status, 201);
    const repId = rep.json.data.id;

    const adminLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@parkingo.vn', password: 'Password123!' }),
    });
    const resolved = await api(`/api/v1/admin/reports/${repId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminLogin.json.data.token}` },
      body: JSON.stringify({ status: 'resolved' }),
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.json.data.status, 'resolved');

    const peak = await api('/api/v1/analytics/peak-hours');
    assert.equal(peak.status, 200);
    assert.equal(peak.json.data.length, 17);
    assert.ok(peak.json.data.some((p) => p.samples > 0));

    // Verify SSE initial availability frame
    const sseController = new AbortController();
    const sseRes = await fetch(`${BASE}/api/v1/stream/slots`, { signal: sseController.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const firstChunk = await reader.read();
    const text = new TextDecoder().decode(firstChunk.value);
    sseController.abort();
    assert.match(text, /event: availability/);
    assert.match(text, /"lots":\[/);
  });
});
