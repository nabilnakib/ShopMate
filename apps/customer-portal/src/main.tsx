import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { configureApiClient } from "@shopmate/api-client";
configureApiClient(import.meta.env.VITE_API_URL ?? "http://localhost:8000/api");

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
