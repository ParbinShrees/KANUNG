import { Route, Routes } from "react-router-dom";
import StorefrontPage from "./pages/StorefrontPage.tsx";
import AdminPage from "./pages/AdminPage.tsx";
import PosPage from "./pages/PosPage.tsx";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<StorefrontPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/admin/pos" element={<PosPage />} />
    </Routes>
  );
}
