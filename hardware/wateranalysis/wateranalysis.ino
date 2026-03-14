#include <WiFi.h>
#include <FirebaseESP32.h>
#include <vector>
#include "addons/TokenHelper.h"
#include "addons/RTDBHelper.h"
#include "secrets.h"

#define TdsSensorPin 35
#define tdspower 4
#define VREF 3.3              // analog reference voltage(Volt) of the ADC
#define SCOUNT  5            // sum of sample points

int analogBuffer[SCOUNT];     // store the analog value in the array, read from ADC
int analogBufferTemp[SCOUNT];
int analogBufferIndex = 0;
int copyIndex = 0;
int pH_pin = 34;
int interval;
int tdsValue = 0;
float voltage = 0;
float pHValue = 0;
float V2 = 2.02;  // voltage in pH 2 solution
float V12 = 1.30; // voltage in pH 12 solution
float slope = 0;
float offset = 0;
float averageVoltage = 0;
float temperature = 25; // current temperature for compensation
bool signupOK = false;
bool esp_send = false;
String macid;
String fbrtdb_path;
unsigned long previousMillis = 0;
unsigned long currentMillis;
const long switchinterval = 10000;

FirebaseData fbdo;
FirebaseConfig config;
FirebaseAuth auth;

// median filtering algorithm
int getMedianNum(int bArray[], int iFilterLen){
  int bTab[iFilterLen];
  for (byte i = 0; i<iFilterLen; i++)
    bTab[i] = bArray[i];
  int i, j, bTemp;
  for (j = 0; j < iFilterLen - 1; j++) {
    for (i = 0; i < iFilterLen - j - 1; i++) {
      if (bTab[i] > bTab[i + 1]) {
        bTemp = bTab[i];
        bTab[i] = bTab[i + 1];
        bTab[i + 1] = bTemp;
      }
    }
  }
  if ((iFilterLen & 1) > 0){
    bTemp = bTab[(iFilterLen - 1) / 2];
  }
  else {
    bTemp = (bTab[iFilterLen / 2] + bTab[iFilterLen / 2 - 1]) / 2;
  }
  return bTemp;
}

void initializeFirebase() {
    config.api_key = API_KEY;
    config.database_url = DATABASE_URL;
    if (Firebase.signUp(&config, &auth, "", "")) {
        Serial.println(F("Firebase signup OK"));
        signupOK = true;
    }
    config.token_status_callback = tokenStatusCallback;  // Now this will work
    Firebase.begin(&config, &auth);
    Firebase.reconnectWiFi(true);
    delay(1000);
}

void sendDataToFirebase(String macid) {
  if (Firebase.ready()) {
    if (Firebase.setInt(fbdo, "/devices/ESP_" + macid + "/sensor_data/ph", pHValue) &&
        Firebase.setInt(fbdo, "/devices/ESP_" + macid + "/sensor_data/tds", tdsValue))
        {
          Serial.println(F("Data sent to Firebase successfully"));
        } 
        else 
        {
          Serial.println(F("Failed to send data to Firebase"));
          Serial.println("Reason: " + fbdo.errorReason());
        }
    }
}

void receiveDataFromFirebase(String macid) {
  if (Firebase.getBool(fbdo, fbrtdb_path + "/control/esp_send"))
  {
    if (fbdo.dataType() == "boolean")
    {
      esp_send = fbdo.boolData();
    }
  }
  if(Firebase.getInt(fbdo, fbrtdb_path + "/control/interval"))
  {
    if (fbdo.dataType() == "int")
    {
      interval = fbdo.intData();
    }
  }
}

void setup(){
  Serial.begin(115200);
  analogSetAttenuation(ADC_11db); // Full 3.3V range
  pinMode(TdsSensorPin,INPUT);
  pinMode(pH_pin, INPUT);
  pinMode(tdspower, OUTPUT);

  delay(1000);
  // Calculate slope and offset for pH
  slope = (12.0 - 2.0) / (V12 - V2);
  offset = 12.0 - slope * V12;
  Serial.println("pH Sensor Calibration Done!");
  Serial.print("Slope: "); Serial.println(slope, 5);
  Serial.print("Offset: "); Serial.println(offset, 5);

  WiFi.mode(WIFI_MODE_STA);
  WiFi.begin(ssid, password); // Connect to WiFi
  Serial.println("Connecting to WiFi...");

  while (WiFi.status() != WL_CONNECTED) {
  delay(500);
  Serial.print(".");
  }
  Serial.println("\nConnected to WiFi!");
  macid = WiFi.macAddress();
  macid.replace(":", "");
  fbrtdb_path = "/devices/ESP_" + macid;
  initializeFirebase();
}

void loop(){
  receiveDataFromFirebase(macid);
  currentMillis = millis();
  if(currentMillis - previousMillis >= switchinterval)
  {
    digitalWrite(tdspower, HIGH);
    previousMillis = currentMillis;
    for(int i = 0; i < 50; i++)
    {
      
      // ------------------ TDS Sensor Reading ------------------
      static unsigned long analogSampleTimepoint = millis();
      if(millis()-analogSampleTimepoint > 40U){     
        analogSampleTimepoint = millis();
        analogBuffer[analogBufferIndex] = analogRead(TdsSensorPin);
        analogBufferIndex++;
        if(analogBufferIndex == SCOUNT){ 
          analogBufferIndex = 0;
        }
      }   

      static unsigned long printTimepoint = millis();
      if(millis()-printTimepoint > 800U){
        printTimepoint = millis();
        for(copyIndex=0; copyIndex<SCOUNT; copyIndex++){
          analogBufferTemp[copyIndex] = analogBuffer[copyIndex];
          
          // median filtering for stable voltage
          averageVoltage = getMedianNum(analogBufferTemp,SCOUNT) * (float)VREF / 4095.0;
          
          // temperature compensation
          float compensationCoefficient = 1.0 + 0.02 * (temperature - 25.0);
          float compensationVoltage = averageVoltage / compensationCoefficient;
          
          // convert voltage to TDS
          tdsValue = (133.42*compensationVoltage*compensationVoltage*compensationVoltage 
                    - 255.86*compensationVoltage*compensationVoltage 
                    + 857.39*compensationVoltage) * 0.5;
        }
      }
      // Serial.print("TDS: ");
      // Serial.print(tdsValue,0);
      // Serial.println(" ppm");  
      delay(100);
    }
    
  }
  digitalWrite(tdspower, LOW);
  delay(1000);
  // ------------------ pH Sensor Reading ------------------
  int sensorValue = analogRead(pH_pin);
  voltage = sensorValue * 3.3 / 4095.0;
  pHValue = slope * voltage + offset;
  pHValue -= 1;  // for callibration when both sensors are used
  

  

  // Serial.print("TDS: ");
  // Serial.print(tdsValue,0);
  // Serial.print(" ppm, ");
  // Serial.print("pH: ");
  // Serial.println(pHValue,2);
  if(esp_send)
  {
    sendDataToFirebase(macid);
  }
  else
  {
    Serial.println("esp_send disabled");
  }
  delay(interval * 1000);
}