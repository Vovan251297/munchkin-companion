import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.munchkin.companion",
  appName: "Munchkin Companion",
  webDir: "dist",
  server: {
    // http + cleartext обязательны для локальных ws:// подключений по Wi-Fi
    // или точке доступа хоста без TLS.
    androidScheme: "http",
    cleartext: true,
  },
};

export default config;
