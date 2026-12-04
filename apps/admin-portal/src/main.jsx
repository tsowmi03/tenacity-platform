import React from "react";
import { createRoot } from "react-dom/client";
import { initAnalytics } from "./analytics";
import { registerServiceWorker } from "./pwa";

initAnalytics();

// The redesigned portal (AWP-33) owns the site. The portal it replaced stays
// reachable under /classic for the few screens not yet rebuilt, and as a way
// back if something is missing. Each is loaded on its own so only one set of
// styles is ever on the page; moving between them is a full page load.
const classic = /^\/classic(\/|$)/.test(window.location.pathname);
const root = createRoot(document.getElementById("root"));

(classic ? import("./classic.jsx") : import("./next/live/LiveApp.jsx")).then(({ default: Portal }) => {
  root.render(
    <React.StrictMode>
      <Portal />
    </React.StrictMode>
  );
});

registerServiceWorker();
