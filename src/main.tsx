import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/pt-serif/400.css";
import "@fontsource/pt-serif/700.css";
import "./styles.css";
import "./app-layout.css";
import "./styles/tavern-tokens.css";
import "./styles/tavern-ui.css";
import { App } from "./App";
import { initTheme } from "./theme";

// Тема применяется до первого рендера, чтобы не было мигания светлой темы.
initTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
