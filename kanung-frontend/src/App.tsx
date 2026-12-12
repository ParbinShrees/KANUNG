import { Route, Routes } from "react-router-dom";
import StorefrontPage from "./pages/StorefrontPage.tsx";
import AdminPage from "./pages/AdminPage.tsx";
import PosPage from "./pages/PosPage.tsx";
import LoginPage from "./pages/LoginPage.tsx";
import ComingSoonPage from "./pages/ComingSoonPage.tsx";
import RequireAuth from "./auth/RequireAuth.tsx";
import RequireArea from "./auth/RequireArea.tsx";
import AdminLayout from "./components/AdminLayout.tsx";
import type { Area } from "./auth/menu.ts";

// Pages whose task is not built yet: [path, area, title].
const COMING_SOON: [string, Area, string][] = [
  ["staff", "staff", "Staff"],
  ["stock", "stockMove", "Stock"],
  ["products", "products", "Products"],
  ["orders", "orders", "Orders"],
  ["reports", "reports", "Reports"],
  ["payments", "payments", "Payments"],
  ["appearance", "settings", "Appearance"],
];

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<StorefrontPage />} />
      <Route path="/admin/login" element={<LoginPage />} />
      <Route path="/admin" element={<RequireAuth />}>
        <Route element={<AdminLayout />}>
          <Route index element={<AdminPage />} />
          <Route
            path="pos"
            element={
              <RequireArea area="pos">
                <PosPage />
              </RequireArea>
            }
          />
          {COMING_SOON.map(([path, area, title]) => (
            <Route
              key={path}
              path={path}
              element={
                <RequireArea area={area}>
                  <ComingSoonPage title={title} />
                </RequireArea>
              }
            />
          ))}
        </Route>
      </Route>
    </Routes>
  );
}
