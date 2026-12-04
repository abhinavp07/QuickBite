import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import Layout from './components/Layout.jsx';
import RequireRole from './components/RequireRole.jsx';
import RestaurantsPage from './pages/RestaurantsPage.jsx';
import RestaurantPage from './pages/RestaurantPage.jsx';
import CartPage from './pages/CartPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import OrderDetailPage from './pages/OrderDetailPage.jsx';
import ManageMenuPage from './pages/ManageMenuPage.jsx';
import ManageOrdersPage from './pages/ManageOrdersPage.jsx';
import DriversPage from './pages/DriversPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import Status from './components/Status.jsx';

// The dashboard pulls in the charting library; load it only when opened.
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const dashboard = <Suspense fallback={<Status loading />}><DashboardPage /></Suspense>;

// Which roles may open each page. Browsing restaurants is open to everyone.
const guard = (roles, page) => <RequireRole roles={roles}>{page}</RequireRole>;

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<RestaurantsPage />} />
        <Route path="restaurants/:id" element={<RestaurantPage />} />

        <Route path="cart" element={guard(['customer'], <CartPage />)} />
        <Route path="orders" element={guard(['customer'], <OrdersPage />)} />
        <Route path="orders/:id" element={guard(['customer', 'manager', 'admin'], <OrderDetailPage />)} />

        <Route path="manage/menu" element={guard(['manager'], <ManageMenuPage />)} />
        <Route path="manage/orders" element={guard(['manager'], <ManageOrdersPage />)} />
        <Route path="dashboard" element={guard(['manager', 'admin'], dashboard)} />

        <Route path="drivers" element={guard(['admin'], <DriversPage />)} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
