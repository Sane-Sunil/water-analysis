#include <WiFi.h>

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n--- ESP32 ID Helper ---");
  
  // Get MAC Address
  String mac = WiFi.macAddress();
  Serial.print("MAC Address: ");
  Serial.println(mac);
  
  // Format for the web app: ESP_XXXXXXXXXXXX
  // The scanner in the web app looks for the "ESP_" prefix
  String deviceId = mac;
  deviceId.replace(":", "");
  Serial.print("Your Device ID: ESP_");
  Serial.println(deviceId);
  
  Serial.println("------------------------");
  Serial.println("You can now copy the 'ESP_...' ID above and paste it into the Web App.");
}

void loop() {
  // Restart every 10 seconds to keep printing if needed
  delay(10000);
  ESP.restart();
}
