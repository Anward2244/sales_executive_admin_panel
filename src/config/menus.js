import { 
  FiHome, FiGrid, FiBriefcase, FiServer, 
  FiBell, FiBox, FiShoppingCart, FiPieChart, FiUsers, FiSettings,
  FiUserCheck, FiList, FiMail, FiGitBranch, FiUserPlus, FiTag, FiFileText, FiShield, FiTool
} from 'react-icons/fi';
import { filterAccessibleMenus } from '../utils/rbac';

const PAGES = {
  DASHBOARD: {
    path: '/',
    name: 'Dashboard',
    icon: FiHome,
    baseRoles: ['sales_executive'],
    permissions: ['VIEW_DASHBOARD'],
  },
  USERS: {
    path: '/users',
    name: 'Users',
    icon: FiUsers,
    adminOnly: true,
    subMenus: [
      { path: '/users', name: 'All Users', icon: FiList, adminOnly: true },
      { path: '/users/permissions', name: 'Permissions', icon: FiShield, adminOnly: true },
    ]
  },
  FIRMS: {
    path: '/firms',
    name: 'Firms',
    icon: FiServer,
    permissions: ['VIEW_FIRMS', 'REVIEW_FIRMS', 'MANAGE_FIRMS'],
    subMenus: [
      { path: '/firms', name: 'All Firms', icon: FiList, permissions: ['VIEW_FIRMS', 'MANAGE_FIRMS'] },
      { path: '/firms/onboarding', name: 'Onboarding Requests', icon: FiUserCheck, permissions: ['VIEW_FIRMS', 'REVIEW_FIRMS'] },
      { path: '/firms/admin-onboard', name: 'Admin Onboarding', icon: FiUserPlus, permissions: ['VIEW_FIRMS', 'MANAGE_FIRMS'] },
    ]
  },
  COMPANIES: {
    path: '/companies',
    name: 'Companies',
    icon: FiBriefcase,
    permissions: ['VIEW_COMPANIES', 'MANAGE_COMPANIES'],
  },
  CATEGORIES: {
    path: '/categories',
    name: 'Categories',
    icon: FiGrid,
    baseRoles: ['sales_executive'],
    permissions: ['MANAGE_CATEGORIES', 'VIEW_PRODUCTS', 'MANAGE_PRODUCTS'],
  },
  PRODUCTS: {
    path: '/products',
    name: 'Products',
    icon: FiBox,
    baseRoles: ['sales_executive'],
    permissions: ['VIEW_PRODUCTS', 'MANAGE_PRODUCTS'],
  },
  BRANDS: {
    path: '/brands',
    name: 'Brands',
    icon: FiTag,
    permissions: ['MANAGE_BRANDS', 'MANAGE_BRAND_ROUTINGS'],
    subMenus: [
      { path: '/brands', name: 'All Brands', icon: FiList, permissions: ['MANAGE_BRANDS'] },
      { path: '/brand-routings', name: 'Brand Routings', icon: FiGitBranch, permissions: ['MANAGE_BRAND_ROUTINGS'] },
    ]
  },
  PURCHASE_ORDERS: {
    path: '/purchase-orders',
    name: 'Purchase Orders',
    icon: FiShoppingCart,
    baseRoles: ['sales_executive'],
    permissions: [
      'VIEW_PURCHASE_ORDERS',
      'APPROVE_PURCHASE_ORDERS',
      'REJECT_PURCHASE_ORDERS',
      'DISPATCH_PURCHASE_ORDERS',
      'MANAGE_INVOICES',
    ],
    subMenus: [
      {
        path: '/purchase-orders',
        name: 'All Purchase Orders',
        icon: FiList,
        baseRoles: ['sales_executive'],
        permissions: [
          'VIEW_PURCHASE_ORDERS',
          'APPROVE_PURCHASE_ORDERS',
          'REJECT_PURCHASE_ORDERS',
          'DISPATCH_PURCHASE_ORDERS',
        ],
      },
      {
        path: '/purchase-orders/billing',
        name: 'Billing Queue',
        icon: FiFileText,
        permissions: ['MANAGE_INVOICES'],
      },
    ]
  },
  NOTIFICATIONS: {
    path: '/notifications',
    name: 'Notifications',
    icon: FiBell,
    permissions: ['VIEW_EMAIL_LOGS'],
    subMenus: [
      { path: '/notifications', name: 'In-App Notifications', icon: FiBell, adminOnly: true },
      { path: '/notifications/emails', name: 'Email Notifications', icon: FiMail, permissions: ['VIEW_EMAIL_LOGS'] },
    ]
  },
  REPORTS: {
    path: '/reports',
    name: 'Reports',
    icon: FiPieChart,
    permissions: ['VIEW_REPORTS'],
  },
  MAINTENANCE: {
    path: '/maintenance',
    name: 'Maintenance',
    icon: FiTool,
    adminOnly: true,
  },
  SETTINGS: {
    path: '/settings',
    name: 'Settings',
    icon: FiSettings,
    roles: ['admin', 'sales_executive', 'billing_team', 'billing', 'procurement_team', 'sales_head', 'tsm', 'warehouse'],
  },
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
    PAGES.MAINTENANCE,
    PAGES.SETTINGS,
  ];

  return filterAccessibleMenus(allMenus, userPermissions, userRole);
};