import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./App.css";
import App from "./App";
import { configureApiClient } from "@shopmate/api-client";
configureApiClient(import.meta.env.VITE_API_URL ?? "http://localhost:8000/api");

const rootElement = document.getElementById("root");

if (!rootElement) {
throw new Error("Root element not found.");
}

createRoot(rootElement).render(
<StrictMode>
<App />
</StrictMode>,
);