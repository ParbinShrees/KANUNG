import { Route, Routes } from "react-router-dom";
import StorefrontPage from "./pages/StorefrontPage.tsx";
import ShopListPage from "./pages/ShopListPage.tsx";
import ProductDetailPage from "./pages/ProductDetailPage.tsx";
import ShopLayout from "./components/ShopLayout.tsx";
import CartPage from "./pages/CartPage.tsx";
import CheckoutPage from "./pages/CheckoutPage.tsx";
import OrderPage from "./pages/OrderPage.tsx";
import TrackOrderPage from "./pages/TrackOrderPage.tsx";
import LabelsPage from "./pages/LabelsPage.tsx";
import { AccountPage, CustomerForgotPasswordPage, CustomerResetPasswordPage, CustomerSignInPage, CustomerSignUpPage } from "./pages/AccountPages.tsx";
import PaymentsPage from "./pages/PaymentsPage.tsx";
import AppearancePage from "./pages/AppearancePage.tsx";
import EmailSettingsPage from "./pages/EmailSettingsPage.tsx";
import OrdersPage from "./pages/OrdersPage.tsx";
import OrderDetailPage from "./pages/OrderDetailPage.tsx";
import AdminPage from "./pages/AdminPage.tsx";
import PosPage from "./pages/PosPage.tsx";
import { ForgotPasswordPage, ResetPasswordPage } from "./pages/PasswordResetPages.tsx";
import LoginPage from "./pages/LoginPage.tsx";
import StaffPage from "./pages/StaffPage.tsx";
import ProductsPage from "./pages/ProductsPage.tsx";
import ImportPage from "./pages/ImportPage.tsx";
import DiscountsPage from "./pages/DiscountsPage.tsx";
import ProductFormPage from "./pages/ProductFormPage.tsx";
import StockPage from "./pages/StockPage.tsx";
import ReportsPage from "./pages/ReportsPage.tsx";
import ChangePasswordPage from "./pages/ChangePasswordPage.tsx";
import RequireAuth from "./auth/RequireAuth.tsx";
import RequireArea from "./auth/RequireArea.tsx";
import AdminLayout from "./components/AdminLayout.tsx";

export default function App() {
  return (
    <Routes>
      <Route element={<ShopLayout />}>
        <Route path="/" element={<StorefrontPage />} />
        <Route path="/products" element={<ShopListPage />} />
        <Route path="/products/:slug" element={<ProductDetailPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/order/:orderNumber" element={<OrderPage />} />
        <Route path="/track" element={<TrackOrderPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/account/sign-in" element={<CustomerSignInPage />} />
        <Route path="/account/sign-up" element={<CustomerSignUpPage />} />
        <Route path="/account/forgot-password" element={<CustomerForgotPasswordPage />} />
        <Route path="/account/reset-password" element={<CustomerResetPasswordPage />} />
      </Route>
      <Route path="/admin/login" element={<LoginPage />} />
      <Route path="/admin/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/admin/reset-password" element={<ResetPasswordPage />} />
      <Route path="/admin" element={<RequireAuth />}>
        <Route element={<AdminLayout />}>
          <Route index element={<AdminPage />} />
          <Route path="password" element={<ChangePasswordPage />} />
          <Route
            path="pos"
            element={
              <RequireArea area="pos">
                <PosPage />
              </RequireArea>
            }
          />
          <Route
            path="staff"
            element={
              <RequireArea area="staff">
                <StaffPage />
              </RequireArea>
            }
          />
          {[
            ["products", <ProductsPage />],
            ["products/new", <ProductFormPage />],
            ["products/import", <ImportPage />],
            ["discounts", <DiscountsPage />],
            ["labels", <LabelsPage />],
            ["products/:id", <ProductFormPage key="edit" />],
          ].map(([path, page]) => (
            <Route key={path as string} path={path as string} element={<RequireArea area="products">{page}</RequireArea>} />
          ))}
          <Route path="stock" element={<RequireArea area="stockMove"><StockPage /></RequireArea>} />
          <Route path="orders" element={<RequireArea area="orders"><OrdersPage /></RequireArea>} />
          <Route path="reports" element={<RequireArea area="reports"><ReportsPage /></RequireArea>} />
          <Route path="appearance" element={<RequireArea area="settings"><AppearancePage /></RequireArea>} />
          <Route path="email" element={<RequireArea area="settings"><EmailSettingsPage /></RequireArea>} />
          <Route path="payments" element={<RequireArea area="payments"><PaymentsPage /></RequireArea>} />
          <Route path="orders/:id" element={<RequireArea area="orders"><OrderDetailPage /></RequireArea>} />
        </Route>
      </Route>
    </Routes>
  );
}
