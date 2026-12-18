/**
 * PARKINGO Interactive ESP32 + HC-SR04 Sensor Simulator
 *
 * Usage:
 *   node simulate-sensors.mjs                  # Direct HTTP mode to Backend API
 *   MODE=mqtt node simulate-sensors.mjs        # Publish via MQTT broker
 */

const BACKEND_URL = (process.env.BACKEND_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const MODE = process.env.MODE || 'http';
const MQTT_URL = process.env.MQTT_URL || 'mqtt://127.0.0.1:1883';

const SIM_DEVICES = [
  {
    device_uid: 'ESP32-LOT1-A01',
    device_token: 'pk_dev_esp32_a01_secret_2026',
    lot_code: 'LOT-01',
    slot_code: 'A-01',
    occupied: false,
    seq: 100,
  },
  {
    device_uid: 'ESP32-LOT1-A02',
    device_token: 'pk_dev_esp32_a02_secret_2026',
    lot_code: 'LOT-01',
    slot_code: 'A-02',
    occupied: true,
    seq: 200,
  },
  {
    device_uid: 'ESP32-LOT1-B01',
    device_token: 'pk_dev_esp32_b01_secret_2026',
    lot_code: 'LOT-01',
    slot_code: 'B-01',
    occupied: false,
    seq: 300,
  },
];

let mqttClient = null;
if (MODE === 'mqtt') {
  const { default: mqtt } = await import('mqtt');
  mqttClient = mqtt.connect(MQTT_URL);
  await new Promise((resolve) => mqttClient.once('connect', resolve));
  console.log(`[Simulator] Connected to MQTT at ${MQTT_URL}`);
} else {
  console.log(`[Simulator] Sending telemetry via HTTP to ${BACKEND_URL}/api/v1/devices/ingest`);
}

async function emitReading(dev, isHeartbeat = true) {
  dev.seq += 1;
  const distanceCm = dev.occupied
    ? Number((6 + Math.random() * 6).toFixed(1))
    : Number((85 + Math.random() * 40).toFixed(1));

  const payload = {
    device_uid: dev.device_uid,
    device_token: dev.device_token,
    lot_code: dev.lot_code,
    slot_code: dev.slot_code,
    distance_cm: distanceCm,
    is_occupied: dev.occupied,
    samples: 5,
    stable_count: 3,
    heartbeat: isHeartbeat,
    rssi: -52 - Math.floor(Math.random() * 14),
    seq: dev.seq,
    measured_at: new Date().toISOString(),
  };

  if (MODE === 'mqtt' && mqttClient) {
    const topic = `parkingo/${dev.lot_code}/devices/${dev.device_uid}/telemetry`;
    mqttClient.publish(topic, JSON.stringify(payload));
    console.log(`[MQTT] ${dev.device_uid} -> occupied=${dev.occupied} (${distanceCm}cm)`);
    return;
  }

  try {
    const res = await fetch(`${BACKEND_URL}/api/v1/devices/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Device-Token': dev.device_token,
      },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    console.log(
      `[HTTP ${res.status}] ${dev.device_uid} (${dev.slot_code}) dist=${distanceCm}cm occ=${dev.occupied} => slot=${json.data?.slot_status ?? json.message}`
    );
  } catch (err) {
    console.error(`[HTTP ERR] ${dev.device_uid}: ${err.message}`);
  }
}

// Send initial heartbeats and toggle one demo slot every 12 seconds
for (const dev of SIM_DEVICES) {
  await emitReading(dev, true);
}

setInterval(async () => {
  const target = SIM_DEVICES[Math.floor(Math.random() * SIM_DEVICES.length)];
  target.occupied = !target.occupied;
  await emitReading(target, false);
}, 12000);

setInterval(async () => {
  for (const dev of SIM_DEVICES) {
    await emitReading(dev, true);
  }
}, 8000);
