import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.minddoodlers.brokenworld",
  appName: "MindDoodlers",
  webDir: "dist",
  android: {
    allowMixedContent: true,
    backgroundColor: "#0d1322",
  },
  plugins: {
    CapacitorUpdater: {
      autoUpdate: false,
      statsUrl: "",
      appReadyTimeout: 10000,
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      resetWhenUpdate: true,
      httpsOnly: true,
      builtinMinimum: true,
    },
  },
};

export default config;
