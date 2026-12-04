// The portal as it was before the AWP-33 redesign, served under /classic.
import React from "react";
import App from "./App";
import { AuthProvider } from "./AuthProvider";
import "./styles/tokens.css";
import "./styles/app.css";

export default function ClassicPortal() {
  return (
    <AuthProvider>
      <App basename="/classic" />
    </AuthProvider>
  );
}
