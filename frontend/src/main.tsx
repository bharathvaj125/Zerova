import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { setWorkerUrl } from "maplibre-gl";
// MapLibre finds its worker file at runtime, which a production build does not include.
// "?worker&url" makes Vite bundle the worker (and what it imports) and give us its address.
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import "./styles/index.css";

setWorkerUrl(mapWorkerUrl);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
