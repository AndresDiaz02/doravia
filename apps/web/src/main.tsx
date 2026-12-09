import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {import.meta.env.MODE === "staging" && <div role="status" style={{background:"#fff2c2",color:"#362500",padding:"10px",textAlign:"center"}}>STAGING · Datos y resultados simulados · Sin validez fiscal · Sin cobros reales</div>}
    <App />
  </StrictMode>,
);
