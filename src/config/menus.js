import { 
  FiHome, FiGrid, FiBriefcase, FiServer, 
  FiBell, FiBox, FiShoppingCart, FiPieChart, FiUsers, FiSettings,
  FiUserCheck, FiList, FiMail, FiGitBranch, FiUserPlus, FiTag
} from 'react-icons/fi';
import { filterAccessibleMenus } from '../utils/rbac';

const PAGES = {
  DASHBOARD: { path: '/', name: 'Dashboard', icon: FiHome, roles: ['admin', 'sales_executive'] },
  USERS: { path: '/users', name: 'Users', icon: FiUsers, roles: ['admin'] },
  FIRMS: {
    path: '/firms',
    name: 'Firms',
    icon: FiServer,
    roles: ['admin'],
    subMenus: [
      { path: '/firms', name: 'All Firms', icon: FiList, roles: ['admin'] },
      { path: '/firms/onboarding', name: 'Onboarding Requests', icon: FiUserCheck, roles: ['admin'] },
      { path: '/firms/admin-onboard', name: 'Admin Onboarding', icon: FiUserPlus, roles: ['admin'] },
    ]
  },
  COMPANIES: { path: '/companies', name: 'Companies', icon: FiBriefcase, roles: ['admin'] },
  CATEGORIES: { path: '/categories', name: 'Categories', icon: FiGrid, roles: ['admin', 'sales_executive'], permission: 'categories_view' },
  PRODUCTS: { path: '/products', name: 'Products', icon: FiBox, roles: ['admin', 'sales_executive'], permission: 'products_view' },
  BRANDS: {
    path: '/brands',
    name: 'Brands',
    icon: FiTag,
    roles: ['admin'],
    subMenus: [
      { path: '/brands', name: 'All Brands', icon: FiList, roles: ['admin'] },
      { path: '/brand-routings', name: 'Brand Routings', icon: FiGitBranch, roles: ['admin'] },
    ]
  },
  PURCHASE_ORDERS: { path: '/purchase-orders', name: 'Purchase Orders', icon: FiShoppingCart, roles: ['admin', 'sales_executive'], permission: 'orders_view' },
  NOTIFICATIONS: {
    path: '/notifications',
    name: 'Notifications',
    icon: FiBell,
    roles: ['admin'],
    subMenus: [
      { path: '/notifications', name: 'In-App Notifications', icon: FiBell, roles: ['admin'] },
      { path: '/notifications/emails', name: 'Email Notifications', icon: FiMail, roles: ['admin'] },
    ]
  },
  REPORTS: { path: '/reports', name: 'Reports', icon: FiPieChart, roles: ['admin'] },
  SETTINGS: { path: '/settings', name: 'Settings', icon: FiSettings, roles: ['admin', 'sales_executive'] },
};

export const getAccessibleMenus = (userPermissions = [], userRole = '') => {
  const allMenus = [
    PAGES.DASHBOARD,
    PAGES.USERS,
    PAGES.FIRMS,
    PAGES.COMPANIES,
    PAGES.BRANDS,
    PAGES.CATEGORIES,
    PAGES.PRODUCTS,
    PAGES.PURCHASE_ORDERS,
    PAGES.NOTIFICATIONS,
    PAGES.REPORTS,
    PAGES.SETTINGS,
  ];

  return filterAccessibleMenus(allMenus, userPermissions, userRole);
};