/*
 * PARKINGO - ESP32 + HC-SR04 Smart Parking Sensor Node
 * Supports 1 to 3 ultrasonic sensors per ESP32 board.
 *
 * Features (per PARKINGO Design Spec Section 10 & 12):
 * - Multi-sample median filter to eliminate single-reading ultrasonic noise
 * - Consecutive-reading stability threshold before emitting state changes
 * - Periodic heartbeat with device_uid, slot_code, distance_cm, seq, token
 * - Remote command subscription (update threshold, force calibration, ping)
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

// ===================== CONFIGURATION =====================
const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

const char* MQTT_HOST     = "192.168.1.100";
const int   MQTT_PORT     = 1883;

const char* LOT_CODE      = "LOT-01";
const char* DEVICE_UID    = "ESP32-LOT1-A01";
const char* DEVICE_TOKEN  = "pk_dev_esp32_a01_secret_2026";

// Configure 1..3 parking slots wired to this ESP32
struct SlotSensor {
  const char* slotCode;
  uint8_t trigPin;
  uint8_t echoPin;
  uint8_t ledPin;
  float thresholdCm;
  bool lastStableOccupied;
  bool candidateOccupied;
  uint8_t consecutiveCount;
};

SlotSensor sensors[] = {
  // { slotCode, trigPin, echoPin, ledPin, thresholdCm, lastStable, candidate, count }
  { "A-01", 5,  18, 2,  15.0f, false, false, 0 },
  // Uncomment below to attach 2nd & 3rd HC-SR04 sensors for demo:
  // { "A-02", 17, 16, 4,  15.0f, false, false, 0 },
  // { "B-01", 19, 21, 15, 25.0f, false, false, 0 },
};
const size_t NUM_SENSORS = sizeof(sensors) / sizeof(sensors[0]);

const uint8_t SAMPLES_PER_CYCLE       = 5;     // Median of 5 pings
const uint8_t REQUIRED_STABLE_COUNT   = 3;     // 3 consecutive matching cycles
const unsigned long MEASURE_INTERVAL  = 1000;  // 1s measurement loop
const unsigned long HEARTBEAT_INTERVAL = 15000; // 15s heartbeat

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

unsigned long lastMeasureMs   = 0;
unsigned long lastHeartbeatMs = 0;
unsigned long messageSeq      = 0;

// Measure single ultrasonic distance in cm (returns -1 on timeout/invalid)
float readSingleDistanceCm(uint8_t trigPin, uint8_t echoPin) {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  long duration = pulseIn(echoPin, HIGH, 30000); // 30ms timeout (~5m)
  if (duration <= 0) return -1.0f;
  return (duration * 0.0343f) / 2.0f;
}

// Take SAMPLES_PER_CYCLE readings and return the median valid distance
float readFilteredDistanceCm(uint8_t trigPin, uint8_t echoPin) {
  float samples[SAMPLES_PER_CYCLE];
  uint8_t valid = 0;

  for (uint8_t i = 0; i < SAMPLES_PER_CYCLE; i++) {
    float d = readSingleDistanceCm(trigPin, echoPin);
    if (d > 1.0f && d < 400.0f) {
      samples[valid++] = d;
    }
    delay(35);
  }

  if (valid == 0) return -1.0f;

  // Insertion sort for median
  for (uint8_t i = 1; i < valid; i++) {
    float key = samples[i];
    int j = i - 1;
    while (j >= 0 && samples[j] > key) {
      samples[j + 1] = samples[j];
      j--;
    }
    samples[j + 1] = key;
  }

  return samples[valid / 2];
}

void publishTelemetry(const SlotSensor& s, float distanceCm, bool isHeartbeat) {
  if (!mqtt.connected()) return;

  StaticJsonDocument<320> doc;
  doc["device_uid"]   = DEVICE_UID;
  doc["device_token"] = DEVICE_TOKEN;
  doc["lot_code"]     = LOT_CODE;
  doc["slot_code"]    = s.slotCode;
  doc["distance_cm"]  = round(distanceCm * 10.0f) / 10.0f;
  doc["is_occupied"]  = s.lastStableOccupied;
  doc["samples"]      = SAMPLES_PER_CYCLE;
  doc["stable_count"] = s.consecutiveCount;
  doc["heartbeat"]    = isHeartbeat;
  doc["rssi"]         = WiFi.RSSI();
  doc["seq"]          = ++messageSeq;
  doc["uptime_ms"]    = millis();

  char payload[320];
  serializeJson(doc, payload);

  String topic = String("parkingo/") + LOT_CODE + "/devices/" + DEVICE_UID + "/telemetry";
  mqtt.publish(topic.c_str(), payload);
}

void handleMqttCommand(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<256> doc;
  DeserializationError err = deserializeJson(doc, payload, length);
  if (err) return;

  const char* cmd = doc["command"] | "";
  if (strcmp(cmd, "set_threshold") == 0) {
    float newThreshold = doc["threshold_cm"] | 15.0f;
    const char* targetSlot = doc["slot_code"] | "";
    for (size_t i = 0; i < NUM_SENSORS; i++) {
      if (strlen(targetSlot) == 0 || strcmp(sensors[i].slotCode, targetSlot) == 0) {
        sensors[i].thresholdCm = newThreshold;
      }
    }
  } else if (strcmp(cmd, "ping") == 0) {
    for (size_t i = 0; i < NUM_SENSORS; i++) {
      float d = readFilteredDistanceCm(sensors[i].trigPin, sensors[i].echoPin);
      publishTelemetry(sensors[i], d, true);
    }
  }
}

void ensureConnections() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    unsigned long start = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - start < 10000) {
      delay(250);
    }
  }

  if (WiFi.status() == WL_CONNECTED && !mqtt.connected()) {
    String clientId = String(DEVICE_UID) + "-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    if (mqtt.connect(clientId.c_str())) {
      String cmdTopic = String("parkingo/devices/") + DEVICE_UID + "/commands";
      mqtt.subscribe(cmdTopic.c_str());
    }
  }
}

void setup() {
  Serial.begin(115200);
  for (size_t i = 0; i < NUM_SENSORS; i++) {
    pinMode(sensors[i].trigPin, OUTPUT);
    pinMode(sensors[i].echoPin, INPUT);
    pinMode(sensors[i].ledPin, OUTPUT);
    digitalWrite(sensors[i].ledPin, LOW);
  }

  WiFi.mode(WIFI_STA);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(handleMqttCommand);
  ensureConnections();
}

void loop() {
  ensureConnections();
  mqtt.loop();

  unsigned long now = millis();
  if (now - lastMeasureMs >= MEASURE_INTERVAL) {
    lastMeasureMs = now;
    bool sendHeartbeat = (now - lastHeartbeatMs >= HEARTBEAT_INTERVAL);
    if (sendHeartbeat) lastHeartbeatMs = now;

    for (size_t i = 0; i < NUM_SENSORS; i++) {
      SlotSensor& s = sensors[i];
      float distanceCm = readFilteredDistanceCm(s.trigPin, s.echoPin);
      if (distanceCm < 0) {
        // Sensor read error; keep last stable state and only send heartbeat if due
        if (sendHeartbeat) publishTelemetry(s, -1.0f, true);
        continue;
      }

      bool detected = (distanceCm <= s.thresholdCm);
      if (detected == s.candidateOccupied) {
        if (s.consecutiveCount < REQUIRED_STABLE_COUNT) {
          s.consecutiveCount++;
        }
      } else {
        s.candidateOccupied = detected;
        s.consecutiveCount = 1;
      }

      bool stateChanged = false;
      if (s.consecutiveCount >= REQUIRED_STABLE_COUNT && s.lastStableOccupied != s.candidateOccupied) {
        s.lastStableOccupied = s.candidateOccupied;
        digitalWrite(s.ledPin, s.lastStableOccupied ? HIGH : LOW);
        stateChanged = true;
      }

      if (stateChanged || sendHeartbeat) {
        publishTelemetry(s, distanceCm, !stateChanged);
      }
    }
  }
}
