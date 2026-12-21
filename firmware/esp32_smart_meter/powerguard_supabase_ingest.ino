/*
 * PowerGuard ESP32 -> Supabase Edge Function Telemetry Client
 * Reads live PZEM-004T metrics (voltage, current_amps, power_watts, cumulative_kwh,
 * frequency, power_factor) and posts over TLS-pinned HTTPS authenticated by the
 * one-time plain-text x-device-token generated in the dashboard.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <PZEM004Tv30.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

// Replace with your Wi-Fi credentials
const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// Deployed Supabase Edge Function URL and one-time device token
const char* INGEST_URL   = "https://egvgaohplvjrldfkhlkq.supabase.co/functions/v1/ingest-telemetry";
const char* DEVICE_TOKEN = "pgd_your_one_time_device_token";

// Hardware Serial 2 pins for PZEM-004T v3.0
#if !defined(PZEM_RX_PIN) && !defined(PZEM_TX_PIN)
#define PZEM_RX_PIN 16
#define PZEM_TX_PIN 17
#endif

// TLS verification is ENABLED by default using pinned Root CA certificates.
// Only set -DPOWERGUARD_ALLOW_INSECURE_TLS=1 for isolated local lab debugging.
#ifndef POWERGUARD_ALLOW_INSECURE_TLS
#define POWERGUARD_ALLOW_INSECURE_TLS 0
#endif

// Pinned Root CA bundle for *.supabase.co (GlobalSign Root CA + GTS Root R4)
static const char* SUPABASE_ROOT_CA =
"-----BEGIN CERTIFICATE-----\n"
"MIIDdTCCAl2gAwIBAgILBAAAAAABFUtaw5QwDQYJKoZIhvcNAQEFBQAwVzELMAkG\n"
"A1UEBhMCQkUxGTAXBgNVBAoTEEdsb2JhbFNpZ24gbnYtc2ExEDAOBgNVBAsTB1Jv\n"
"b3QgQ0ExGzAZBgNVBAMTEkdsb2JhbFNpZ24gUm9vdCBDQTAeFw05ODA5MDExMjAw\n"
"MDBaFw0yODAxMjgxMjAwMDBaMFcxCzAJBgNVBAYTAkJFMRkwFwYDVQQKExBHbG9i\n"
"YWxTaWduIG52LXNhMRAwDgYDVQQLEwdSb290IENBMRswGQYDVQQDExJHbG9iYWxT\n"
"aWduIFJvb3QgQ0EwggEiMA0GCSqGSIb3DQEBAQUAA4IBDwAwggEKAoIBAQDaDuaZ\n"
"jc6j40+Kfvvxi4Mla+pIH/EqsLmVEQS98GPR4mdmzxzdzxtIK+6NiY6arymAZavp\n"
"xy0Sy6scTHAHoT0KMM0VjU/43dSMUBUc71DuxC73/OlS8pF94G3VNTCOXkNz8kHp\n"
"1Wrjsok6Vjk4bwY8iGlbKk3Fp1S4bInMm/k8yuX9ifUSPJJ4ltbcdG6TRGHRjcdG\n"
"snUOhugZitVtbNV4FpWi6cgKOOvyJBNPc1STE4U6G7weNLWLBYy5d4ux2x8gkasJ\n"
"U26Qzns3dLlwR5EiUWMWea6xrkEmCMgZK9FGqkjWZCrXgzT/LCrBbBlDSgeF59N\n"
"89iFo7+ryUp9/k5DPAgMBAAGjQjBAMA4GA1UdDwEB/wQEAwIBBjAPBgNVHRMBAf8E\n"
"BTADAQH/MB0GA1UdDgQWBBRge2YaRQ2XyolQL30EzTSo//z9SzANBgkqhkiG9w0B\n"
"AQUFAAOCAQEA1nPnfE920I2/7LqivjTFKDK1fPxsnCwrvQmeU79rXqoRSLblCKOz\n"
"yj1hTdNGCbM+w6DjY1Ub8rrvrTnhQ7k4o+YviiY776BQVvnGCv04zcQLcFGUl5gE\n"
"38NflNUVyRRBnMRddWQVDf9VMOyGj/8N7yy5Y0b2qvzfvGn9LhJIZJrglfCm7ymP\n"
"AbEVtQwdpf5pLGkkeB6zpxxxYu7KyJesF12KwvhHhm4qxFYxldBniYUr+WymXUad\n"
"DKqC5JlR3XC321Y9YeRq4VzW9v493kHMB65jUr9TU/Qr6cf9tveCX4XSQRjbgbME\n"
"HMUfpIBvFSDJ3gyICh3WZlXi/EjJKSZp4A==\n"
"-----END CERTIFICATE-----\n"
"-----BEGIN CERTIFICATE-----\n"
"MIICCTCCAY6gAwIBAgINAgPlwGjvYxqccpBQUjAKBggqhkjOPQQDAzBHMQswCQYD\n"
"VQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEUMBIG\n"
"A1UEAxMLR1RTIFJvb3QgUjQwHhcNMTYwNjIyMDAwMDAwWhcNMzYwNjIyMDAwMDAw\n"
"WjBHMQswCQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2Vz\n"
"IExMQzEUMBIGA1UEAxMLR1RTIFJvb3QgUjQwdjAQBgcqhkjOPQIBBgUrgQQAIgNi\n"
"AATzdHOnaItgrkO4NcWBMHtLSZ37wWHO5t5GvWvVYRg1rkDdc/eJkTBa6zzuhXyi\n"
"QHY7qca4R9gq55KRanPpsXI5nymfopjTX15YhmUPoYRlBtHci8nHc8iMai/lxKvR\n"
"HYqjQjBAMA4GA1UdDwEB/wQEAwIBhjAPBgNVHRMBAf8EBTADAQH/MB0GA1UdDgQW\n"
"BBSATNbrdP9JNqPV2Py1PsVq8JQdjDAKBggqhkjOPQQDAwNpADBmAjEA6ED/g94D\n"
"9J+uHXqnLrmvT/aDHQ4thQEd0dlq7A/Cr8deVl5c1RxYIigL9zC2L7F8AjEA8GE8\n"
"p/SgguMh1YQdc4acLa/KNJvxn7kjNuK8YAOdgLOaVsjh4rsUecrNIdSUtUlD\n"
"-----END CERTIFICATE-----\n";

// Sampling, timeout, and offline ring buffer configuration
const unsigned long PUBLISH_INTERVAL_MS = 10000;
const unsigned long WIFI_RETRY_BACKOFF_MS = 15000;
const uint8_t MAX_WIFI_WAIT_ATTEMPTS = 30;
const uint16_t HTTP_TIMEOUT_MS = 8000;
const size_t OFFLINE_BUFFER_CAPACITY = 32;

struct TelemetrySample {
  float voltage;
  float currentAmps;
  float powerWatts;
  float cumulativeKwh;
  float frequency;
  float powerFactor;
  bool hasCumulativeKwh;
  bool hasFrequency;
  bool hasPowerFactor;
};

PZEM004Tv30 pzem(Serial2, PZEM_RX_PIN, PZEM_TX_PIN);
TelemetrySample offlineRing[OFFLINE_BUFFER_CAPACITY];
size_t ringHead = 0;
size_t ringCount = 0;

unsigned long lastPublishMs = 0;
unsigned long lastWifiAttemptMs = 0;

bool connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return true;

  unsigned long now = millis();
  if (lastWifiAttemptMs != 0 && (now - lastWifiAttemptMs) < WIFI_RETRY_BACKOFF_MS) {
    return false;
  }
  lastWifiAttemptMs = now;

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("[PowerGuard] Connecting to WiFi");

  uint8_t attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < MAX_WIFI_WAIT_ATTEMPTS) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[PowerGuard] WiFi connected. IP: " + WiFi.localIP().toString());
    return true;
  }

  Serial.println("\n[PowerGuard] WiFi connect timeout; will retry after backoff.");
  WiFi.disconnect(false);
  return false;
}

bool readSensorMetrics(TelemetrySample& sample) {
  float voltage = pzem.voltage();
  float currentAmps = pzem.current();
  float powerWatts = pzem.power();
  float cumulativeKwh = pzem.energy();
  float frequency = pzem.frequency();
  float powerFactor = pzem.pf();

  if (
    isnan(voltage) || !isfinite(voltage) || voltage < 0.0f || voltage > 500.0f ||
    isnan(currentAmps) || !isfinite(currentAmps) || currentAmps < 0.0f || currentAmps > 200.0f ||
    isnan(powerWatts) || !isfinite(powerWatts) || powerWatts < 0.0f || powerWatts > 999999.99f
  ) {
    Serial.println("[PowerGuard] Invalid or unavailable PZEM-004T reading; skipping sample.");
    return false;
  }

  sample.voltage = voltage;
  sample.currentAmps = currentAmps;
  sample.powerWatts = powerWatts;

  sample.hasCumulativeKwh =
    !isnan(cumulativeKwh) && isfinite(cumulativeKwh) && cumulativeKwh >= 0.0f;
  sample.cumulativeKwh = sample.hasCumulativeKwh ? cumulativeKwh : 0.0f;

  sample.hasFrequency =
    !isnan(frequency) && isfinite(frequency) && frequency >= 30.0f && frequency <= 70.0f;
  sample.frequency = sample.hasFrequency ? frequency : 0.0f;

  sample.hasPowerFactor =
    !isnan(powerFactor) && isfinite(powerFactor) && powerFactor >= 0.0f && powerFactor <= 1.0f;
  sample.powerFactor = sample.hasPowerFactor ? powerFactor : 0.0f;

  return true;
}

void enqueueOffline(const TelemetrySample& sample) {
  size_t idx = (ringHead + ringCount) % OFFLINE_BUFFER_CAPACITY;
  if (ringCount == OFFLINE_BUFFER_CAPACITY) {
    ringHead = (ringHead + 1) % OFFLINE_BUFFER_CAPACITY;
  } else {
    ringCount++;
  }
  offlineRing[idx] = sample;
}

bool buildTelemetryJson(
  const TelemetrySample& sample,
  const char* provenance,
  char* outBuf,
  size_t outSize
) {
  int pos = snprintf(
    outBuf,
    outSize,
    "{\"voltage\":%.2f,\"current_amps\":%.2f,\"power_watts\":%.2f,\"provenance\":\"%s\"",
    sample.voltage,
    sample.currentAmps,
    sample.powerWatts,
    provenance
  );
  if (pos < 0 || static_cast<size_t>(pos) >= outSize) return false;

  if (sample.hasCumulativeKwh) {
    int n = snprintf(outBuf + pos, outSize - static_cast<size_t>(pos), ",\"cumulative_kwh\":%.3f", sample.cumulativeKwh);
    if (n < 0 || static_cast<size_t>(pos + n) >= outSize) return false;
    pos += n;
  }
  if (sample.hasFrequency) {
    int n = snprintf(outBuf + pos, outSize - static_cast<size_t>(pos), ",\"frequency\":%.2f", sample.frequency);
    if (n < 0 || static_cast<size_t>(pos + n) >= outSize) return false;
    pos += n;
  }
  if (sample.hasPowerFactor) {
    int n = snprintf(outBuf + pos, outSize - static_cast<size_t>(pos), ",\"power_factor\":%.3f", sample.powerFactor);
    if (n < 0 || static_cast<size_t>(pos + n) >= outSize) return false;
    pos += n;
  }

  int endN = snprintf(outBuf + pos, outSize - static_cast<size_t>(pos), "}");
  return endN > 0 && static_cast<size_t>(pos + endN) < outSize;
}

bool postTelemetry(const TelemetrySample& sample, const char* provenance, int& outHttpCode) {
  outHttpCode = 0;
  if (WiFi.status() != WL_CONNECTED) return false;

  char payload[384];
  if (!buildTelemetryJson(sample, provenance, payload, sizeof(payload))) {
    Serial.println("[PowerGuard] Telemetry JSON serialization overflow.");
    outHttpCode = 400;
    return false;
  }

  WiFiClientSecure client;
  client.setTimeout(HTTP_TIMEOUT_MS / 1000);

#if POWERGUARD_ALLOW_INSECURE_TLS
  Serial.println("[PowerGuard][WARN] POWERGUARD_ALLOW_INSECURE_TLS=1: TLS certificate verification disabled!");
  client.setInsecure();
#else
  client.setCACert(SUPABASE_ROOT_CA);
#endif

  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);
  if (!http.begin(client, INGEST_URL)) {
    Serial.println("[PowerGuard] Failed to initialize HTTPS connection.");
    return false;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-token", DEVICE_TOKEN);

  int httpCode = http.POST(reinterpret_cast<uint8_t*>(payload), strlen(payload));
  outHttpCode = httpCode;

  if (httpCode > 0) {
    String responseBody = http.getString();
    Serial.printf("[PowerGuard] POST (%s) -> HTTP %d | %s\n", provenance, httpCode, responseBody.c_str());
  } else {
    Serial.printf("[PowerGuard] POST (%s) -> transport error %d (%s)\n",
                  provenance, httpCode, http.errorToString(httpCode).c_str());
  }

  http.end();
  return httpCode >= 200 && httpCode < 300;
}

void flushOfflineBuffer() {
  if (WiFi.status() != WL_CONNECTED || ringCount == 0) return;

  // Flush at most 3 cached samples per loop to avoid starving live readings
  for (uint8_t i = 0; i < 3 && ringCount > 0; i++) {
    int httpCode = 0;
    if (postTelemetry(offlineRing[ringHead], "CACHED", httpCode)) {
      ringHead = (ringHead + 1) % OFFLINE_BUFFER_CAPACITY;
      ringCount--;
    } else if (httpCode >= 400 && httpCode < 500 && httpCode != 429) {
      // Drop permanently rejected 4xx sample so it cannot block the queue
      Serial.printf("[PowerGuard] Dropping rejected cached sample (HTTP %d).\n", httpCode);
      ringHead = (ringHead + 1) % OFFLINE_BUFFER_CAPACITY;
      ringCount--;
    } else {
      break;
    }
  }
}

void setup() {
  Serial.begin(115200);
  connectWiFi();
}

void loop() {
  bool wifiReady = connectWiFi();
  if (wifiReady) {
    flushOfflineBuffer();
  }

  unsigned long now = millis();
  if (now - lastPublishMs < PUBLISH_INTERVAL_MS) {
    delay(100);
    return;
  }
  lastPublishMs = now;

  TelemetrySample sample;
  if (!readSensorMetrics(sample)) {
    return;
  }

  if (!wifiReady) {
    enqueueOffline(sample);
    Serial.printf("[PowerGuard] Offline; buffered sample (%u/%u).\n",
                  static_cast<unsigned>(ringCount),
                  static_cast<unsigned>(OFFLINE_BUFFER_CAPACITY));
    return;
  }

  int httpCode = 0;
  if (!postTelemetry(sample, "LIVE", httpCode)) {
    if (httpCode <= 0 || httpCode >= 500 || httpCode == 429) {
      enqueueOffline(sample);
      Serial.printf("[PowerGuard] Buffered sample after transient failure (%u/%u).\n",
                    static_cast<unsigned>(ringCount),
                    static_cast<unsigned>(OFFLINE_BUFFER_CAPACITY));
    }
  }
}
