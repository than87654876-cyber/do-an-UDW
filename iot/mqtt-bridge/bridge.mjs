/**
 * PARKINGO MQTT -> Laravel REST API Bridge
 *
 * Subscribes to MQTT topic `parkingo/+/devices/+/telemetry` and forwards
 * authenticated sensor payloads to POST /api/v1/devices/ingest.
 * Also polls pending device commands and relays them to `parkingo/devices/<uid>/commands`.
 */

import mqtt from 'mqtt';

const MQTT_URL = process.env.MQTT_URL || 'mqtt://127.0.0.1:1883';
const BACKEND_URL = (process.env.BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const BRIDGE_KEY = process.env.IOT_BRIDGE_KEY || 'parkingo-bridge-key';

const client = mqtt.connect(MQTT_URL, {
  clientId: `parkingo-bridge-${Date.now()}`,
  reconnectPeriod: 3000,
});

client.on('connect', () => {
  console.log(`[Bridge] Connected to MQTT broker ${MQTT_URL}`);
  client.subscribe('parkingo/+/devices/+/telemetry', { qos: 1 }, (err) => {
    if (err) {
      console.error('[Bridge] Subscribe error:', err.message);
    } else {
      console.log('[Bridge] Subscribed to parkingo/+/devices/+/telemetry');
    }
  });
});

client.on('error', (err) => {
  console.error('[Bridge] MQTT error:', err.message);
});

client.on('message', async (topic, rawPayload) => {
  try {
    const data = JSON.parse(rawPayload.toString('utf8'));
    const res = await fetch(`${BACKEND_URL}/api/v1/devices/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Device-Token': data.device_token || '',
      },
      body: JSON.stringify({
        device_uid: data.device_uid,
        slot_code: data.slot_code,
        distance_cm: data.distance_cm,
        is_occupied: Boolean(data.is_occupied),
        samples: data.samples ?? 5,
        stable_count: data.stable_count ?? 3,
        heartbeat: Boolean(data.heartbeat),
        rssi: data.rssi ?? -55,
        seq: data.seq ?? Date.now(),
        measured_at: new Date().toISOString(),
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.warn(`[Bridge] Backend rejected ${topic} (${res.status}):`, json.message || json);
    } else {
      console.log(
        `[Bridge] Ingested ${data.device_uid} (${data.slot_code}): occupied=${data.is_occupied}, dist=${data.distance_cm}cm -> slot_status=${json.data?.slot_status ?? 'ok'}`
      );
    }
  } catch (err) {
    console.error(`[Bridge] Failed processing ${topic}:`, err.message);
  }
});

// Relay pending device commands from backend to MQTT
setInterval(async () => {
  if (!client.connected) return;
  try {
    const res = await fetch(`${BACKEND_URL}/api/v1/devices/pending-commands`, {
      headers: {
        Accept: 'application/json',
        'X-Bridge-Key': BRIDGE_KEY,
      },
    });
    if (!res.ok) return;
    const body = await res.json();
    const commands = body.data || [];
    for (const cmd of commands) {
      const topic = `parkingo/devices/${cmd.device_uid}/commands`;
      client.publish(topic, JSON.stringify(cmd.payload || { command: cmd.command }));
      console.log(`[Bridge] Relayed command #${cmd.id} -> ${topic}`);
    }
  } catch {
    // Backend may be starting up; ignore transient polling error
  }
}, 4000);
