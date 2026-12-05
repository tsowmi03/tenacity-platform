import React from "react";
import { createRoot } from "react-dom/client";
import { initAnalytics } from "./analytics";
import { registerServiceWorker } from "./pwa";

initAnalytics();

// The redesigned portal (AWP-33) owns the site and does everything the old
// one did (AWP-37). The portal it replaced stays reachable under /classic
// only as a way back. Each is loaded on its own so only one set of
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
