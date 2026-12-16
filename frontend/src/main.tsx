import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MantineProvider } from "@mantine/core";
import "@mantine/core/styles.css";
import "./styles/theme.css";
import "./index.css";
import App from "./App.tsx";
import { mountainHutTheme } from "./theme";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MantineProvider theme={mountainHutTheme}>
      <App />
    </MantineProvider>
  </StrictMode>,
);
