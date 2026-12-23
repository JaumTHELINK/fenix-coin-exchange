import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Depois de uma publicação, uma aba antiga pode pedir um arquivo que não existe mais.
// Recarrega para pegar a versão nova, no máximo uma vez por minuto para não entrar em repetição.
window.addEventListener("vite:preloadError", (event) => {
  const key = "ecoteiner-reload-at";
  try {
    if (Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 60000) return;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById("root")!).render(<App />);
