import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import ProtectedRoute from '@/components/layout/ProtectedRoute';
import Layout from '@/components/layout/Layout';
import { ConfirmationProvider } from '@/context/ConfirmationContext';
import { ToastProvider } from '@/context/ToastContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { NavigationHistoryProvider } from '@/context/NavigationHistoryContext';

// Lazy Loaded Pages (Clean Architecture)
const Login = lazy(() => import('@/pages/auth/Login'));
const Dashboard = lazy(() => import('@/pages/dashboard/Dashboard'));
const Categories = lazy(() => import('@/pages/products/Categories'));
const Companies = lazy(() => import('@/pages/companies/Companies'));
const Firms = lazy(() => import('@/pages/firms/Firms'));
const FirmOnboarding = lazy(() => import('@/pages/firms/FirmOnboarding'));
const FirmAdminOnboarding = lazy(() => import('@/pages/firms/FirmAdminOnboarding'));
const Notifications = lazy(() => import('@/pages/notifications/Notifications'));
const EmailNotifications = lazy(() => import('@/pages/notifications/EmailNotifications'));
const Products = lazy(() => import('@/pages/products/Products'));
const ProductRequests = lazy(() => import('@/pages/products/ProductRequests'));
const Brands = lazy(() => import('@/pages/brands/Brands'));
const BrandRoutings = lazy(() => import('@/pages/brandRoutings/BrandRoutings'));
const PurchaseOrders = lazy(() => import('@/pages/orders/PurchaseOrders'));
const BillingQueue = lazy(() => import('@/pages/orders/BillingQueue'));
const WorkflowPipeline = lazy(() => import('@/pages/orders/WorkflowPipeline'));
const Reports = lazy(() => import('@/pages/common/Reports'));
const TeamActivity = lazy(() => import('@/pages/common/TeamActivity'));
const Trash = lazy(() => import('@/pages/common/Trash'));
const Users = lazy(() => import('@/pages/users/Users'));
const UserPermissions = lazy(() => import('@/pages/users/UserPermissions'));
const Roles = lazy(() => import('@/pages/users/Roles'));
const Profile = lazy(() => import('@/pages/common/Profile'));
const Settings = lazy(() => import('@/pages/settings/Settings'));
const Maintenance = lazy(() => import('@/pages/settings/Maintenance'));
const CustomFields = lazy(() => import('@/pages/settings/CustomFields'));
const SupportChat = lazy(() => import('@/pages/support/SupportChat'));
const InternalChat = lazy(() => import('@/pages/support/InternalChat'));

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <ConfirmationProvider>
            <BrowserRouter>
              <NavigationHistoryProvider>
                <Suspense fallback={null}>
                  <Routes>
                    {/* Public Auth Route */}
                    <Route path="/login" element={<Login />} />

                    {/* Base Protection */}
                    <Route element={<ProtectedRoute />}>
                      <Route element={<Layout />}>
                        {/* Main Target Menus */}
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/categories" element={<Categories />} />
                        <Route path="/companies" element={<Companies />} />
                        <Route path="/companies/:id" element={<Companies />} />
                        <Route path="/firms" element={<Firms />} />
                        <Route path="/firms/onboarding" element={<FirmOnboarding />} />
                        <Route path="/firms/onboarding-requests" element={<Navigate to="/firms/onboarding" replace />} />
                        <Route path="/firms/admin-onboard" element={<FirmAdminOnboarding />} />
                        <Route path="/firms/admin-onboarding" element={<Navigate to="/firms/admin-onboard" replace />} />
                        <Route path="/firms/creators" element={<Navigate to="/firms/admin-onboard" replace />} />
                        <Route path="/firms/creators/:salesExecutiveId" element={<FirmAdminOnboarding />} />
                        <Route path="/firms/list" element={<Navigate to="/firms" replace />} />
                        <Route path="/notifications" element={<Notifications />} />
                        <Route path="/notifications/emails" element={<EmailNotifications />} />
                        <Route path="/support-chat" element={<SupportChat />} />
                        <Route path="/internal-chat" element={<InternalChat />} />
                        <Route path="/emails" element={<Navigate to="/notifications/emails" replace />} />
                        <Route path="/emails/logs" element={<Navigate to="/notifications/emails" replace />} />
                        <Route path="/emails/recipients" element={<Navigate to="/notifications/emails" replace />} />
                        <Route path="/products" element={<Products />} />
                        <Route path="/products/requests" element={<ProductRequests />} />
                        <Route path="/product-requests" element={<Navigate to="/products/requests" replace />} />
                        <Route path="/brands" element={<Brands />} />
                        <Route path="/brand-routings" element={<BrandRoutings />} />
                        <Route path="/brand-routings/matrix" element={<BrandRoutings />} />
                        <Route path="/brandRoutings" element={<Navigate to="/brand-routings" replace />} />
                        <Route path="/brand-routing" element={<Navigate to="/brand-routings" replace />} />
                        <Route path="/purchase-orders" element={<PurchaseOrders />} />
                        <Route path="/purchase-orders/billing" element={<BillingQueue />} />
                        <Route path="/purchase-orders/workflow" element={<WorkflowPipeline />} />
                        <Route path="/workflow-stages" element={<Navigate to="/purchase-orders/workflow" replace />} />
                        <Route path="/purchase-orders/billing-queue" element={<Navigate to="/purchase-orders/billing" replace />} />
                        <Route path="/billing-queue" element={<Navigate to="/purchase-orders/billing" replace />} />
                        <Route path="/purchaseOrders" element={<Navigate to="/purchase-orders" replace />} />
                        <Route path="/orders" element={<Navigate to="/purchase-orders" replace />} />
                        <Route path="/reports" element={<Reports />} />
                        <Route path="/reports/team-activity" element={<TeamActivity />} />
                        <Route path="/trash" element={<Trash />} />
                        <Route path="/users" element={<Users />} />
                        <Route path="/users/roles" element={<Roles />} />
                        <Route path="/users/permissions" element={<UserPermissions />} />
                        <Route path="/users/:id" element={<Users />} />

                        {/* Common & Backward-compatible aliases */}
                        <Route path="/profile" element={<Profile />} />
                        <Route path="/settings" element={<Settings />} />
                        <Route path="/custom-fields" element={<CustomFields />} />
                        <Route path="/maintenance" element={<Maintenance />} />
                        <Route path="/settings/maintenance" element={<Navigate to="/maintenance" replace />} />
                        <Route path="/panel-settings" element={<Navigate to="/settings" replace />} />
                        <Route path="/users/list" element={<Navigate to="/users" replace />} />
                        <Route path="/users/list/:id" element={<Users />} />
                        <Route path="/products/list" element={<Navigate to="/products" replace />} />
                        <Route path="/products/categories" element={<Navigate to="/categories" replace />} />
                      </Route>
                    </Route>

                    {/* Catch-all: Redirect unknown URLs to Dashboard */}
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </NavigationHistoryProvider>
            </BrowserRouter>
          </ConfirmationProvider>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
