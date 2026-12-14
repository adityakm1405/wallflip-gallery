import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Overlay } from "./Overlay";
import "../shared.css";
import "./overlay.css";
import { installFrontendErrorLogging, logFrontend } from "../lib/diagnostics";

installFrontendErrorLogging("Gallery");
logFrontend("INFO", "Gallery", "Gallery WebView initialized");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Overlay />
  </StrictMode>,
);
