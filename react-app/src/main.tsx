import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

async function start() {
  if (import.meta.env.VITE_DEMO) await import("./demo/fakeapi.js"); // sample data in memory, no accounts needed
  else {
    const g = document.createElement("script");
    g.src = "https://accounts.google.com/gsi/client"; g.async = true; g.defer = true;
    document.head.appendChild(g);
  }
  createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
}
start();
