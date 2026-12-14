import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Settings } from "./Settings";
import "../shared.css";
import "./settings.css";
import { installFrontendErrorLogging, logFrontend } from "../lib/diagnostics";

installFrontendErrorLogging("Settings");
logFrontend("INFO", "Settings", "Settings WebView initialized");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Settings />
  </StrictMode>,
);
