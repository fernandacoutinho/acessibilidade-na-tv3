import {BrowserRouter, Routes, Route, Navigate} from "react-router-dom";
import Home from "./pages/Home";
import TV3Home from "./pages/TV3Home";
import Profiles from "./pages/Profiles";
import ProfileSettings from "./pages/ProfileSettings";
import ContentPage from "./pages/ContentPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/tv3" element={<TV3Home />} />
        <Route path="/conteudo/:contentId" element={<ContentPage />} />
        <Route path="/perfis" element={<Profiles />} />
        <Route path="/configuracoes" element={<ProfileSettings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
