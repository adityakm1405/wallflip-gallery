import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { UpdateNotification } from "./UpdateNotification";
import "../shared.css";
import "./notification.css";

createRoot(document.getElementById("root")!).render(<StrictMode><UpdateNotification /></StrictMode>);
