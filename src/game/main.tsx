import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { initOtaUpdater } from "./otaUpdater";

void initOtaUpdater();

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
