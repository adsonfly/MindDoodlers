import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.minddoodlers.brokenworld",
  appName: "MindDoodlers",
  webDir: "dist",
  android: {
    allowMixedContent: true,
    backgroundColor: "#0d1322",
  },
};

export default config;
