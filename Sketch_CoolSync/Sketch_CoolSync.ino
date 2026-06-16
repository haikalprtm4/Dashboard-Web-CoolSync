#include <WiFi.h>
#include <DHT.h>
#include <EEPROM.h>
#include <Firebase_ESP_Client.h>

// ===== WIFI =====
char ssid[] = "Haikal_4G";
char pass[] = "satusampaitujuh";

// ===== FIREBASE =====
#define API_KEY "AIzaSyBNzjPRjUM6uDNfKw4lKefv_fELSB1fY8k"
#define DATABASE_URL "https://smart-ac-alpha-tech-default-rtdb.firebaseio.com/"

FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;

// ===== PIN =====
#define DHTPIN 4
#define DHTTYPE DHT22
#define PIR_PIN 13
#define SSR_PIN 26
#define ACS_PIN 34   // sensor arus

DHT dht(DHTPIN, DHTTYPE);

// ===== DATA =====
float suhu = 0;
float arus = 0;
int gerak = 0;
bool acState = false;
bool manualMode = false;

unsigned long lastTime = 0;

// ===== SENSOR ARUS =====
float sensitivity = 0.1;
float offset = 2.5;

// ===== EEPROM =====
#define EEPROM_SIZE 10

void saveState() {
  EEPROM.write(0, acState);
  EEPROM.write(1, manualMode);
  EEPROM.commit();
}

void loadState() {
  acState = EEPROM.read(0);
  manualMode = EEPROM.read(1);
  digitalWrite(SSR_PIN, acState ? HIGH : LOW);
}

// ===== AI CONTROL =====
void smartControl() {
  if (!manualMode) {
    if (suhu > 28 && gerak == HIGH) {
      acState = true;
    } else if (suhu < 25) {
      acState = false;
    }
    digitalWrite(SSR_PIN, acState ? HIGH : LOW);
  }
}

// ===== FIREBASE CONTROL =====
void firebaseControl() {
  if (Firebase.RTDB.getBool(&fbdo, "/smartac/ac")) {
    acState = fbdo.boolData();
    digitalWrite(SSR_PIN, acState ? HIGH : LOW);
  }

  if (Firebase.RTDB.getBool(&fbdo, "/smartac/manual")) {
    manualMode = fbdo.boolData();
  }
}

// ===== SETUP =====
void setup() {
  Serial.begin(115200);

  pinMode(PIR_PIN, INPUT);
  pinMode(SSR_PIN, OUTPUT);
  digitalWrite(SSR_PIN, LOW);

  EEPROM.begin(EEPROM_SIZE);
  loadState();

  dht.begin();

  WiFi.begin(ssid, pass);
  Serial.print("Connecting WiFi");

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println("\nConnected!");
  Serial.println(WiFi.localIP());

  // FIREBASE
  config.api_key = API_KEY;
  config.database_url = DATABASE_URL;

  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);
}

// ===== LOOP =====
void loop() {

  if (millis() - lastTime > 2000) {
    lastTime = millis();

    // ===== SENSOR =====
    suhu = dht.readTemperature();
    gerak = digitalRead(PIR_PIN);

    // ===== HITUNG ARUS =====
    float sum = 0;
    for (int i = 0; i < 50; i++) {
      float v = analogRead(ACS_PIN) * (3.3 / 4095.0);
      float c = (v - offset) / sensitivity;
      sum += c * c;
    }
    arus = sqrt(sum / 50);

    smartControl();
    firebaseControl();

    // ===== FIREBASE WRITE =====
    if (WiFi.status() == WL_CONNECTED) {

      Firebase.RTDB.setFloat(&fbdo, "/smartac/suhu", suhu);
      Firebase.RTDB.setFloat(&fbdo, "/smartac/arus", arus);
      Firebase.RTDB.setInt(&fbdo, "/smartac/gerak", gerak);
      Firebase.RTDB.setBool(&fbdo, "/smartac/ac", acState);
      Firebase.RTDB.setBool(&fbdo, "/smartac/manual", manualMode);

      // ===== LOG (AMAN) =====
      String path = "/smartac/log/" + String(millis());

      FirebaseJson json;
      json.set("suhu", suhu);
      json.set("arus", arus);
      json.set("gerak", gerak);
      json.set("ac", acState);
      json.set("time", millis());

      Firebase.RTDB.setJSON(&fbdo, path, &json);
    }

    saveState();

    Serial.println("Data terkirim");
  }
}