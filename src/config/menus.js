import { 
  FiHome, FiGrid, FiBriefcase, FiServer, 
  FiBell, FiBox, FiShoppingCart, FiPieChart, FiUsers, FiSettings,
  FiUserCheck, FiList, FiMail, FiGitBranch, FiUserPlus, FiTag, FiFileText, FiShield, FiTool, FiMessageSquare, FiMessageCircle, FiKey, FiSliders, FiInbox, FiActivity, FiTrash2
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
    permissions: ['VIEW_USERS', 'MANAGE_USERS', 'MANAGE_ROLES', 'MANAGE_USER_SESSIONS'],
    subMenus: [
      { path: '/users', name: 'All Users', icon: FiList, permissions: ['VIEW_USERS', 'MANAGE_USERS', 'MANAGE_USER_SESSIONS'] },
      { path: '/users/roles', name: 'Roles', icon: FiKey, permissions: ['MANAGE_ROLES'] },
      { path: '/users/permissions', name: 'Permissions', icon: FiShield, permissions: ['MANAGE_USERS', 'MANAGE_ROLES'] },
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
    permissions: ['VIEW_PRODUCTS', 'MANAGE_PRODUCTS', 'MANAGE_PRODUCT_REQUESTS'],
    subMenus: [
      {
        path: '/products',
        name: 'All Products',
        icon: FiList,
        baseRoles: ['sales_executive'],
        permissions: ['VIEW_PRODUCTS', 'MANAGE_PRODUCTS'],
      },
      {
        path: '/products/requests',
        name: 'Product Requests',
        icon: FiInbox,
        baseRoles: ['sales_executive'],
        permissions: ['MANAGE_PRODUCT_REQUESTS', 'VIEW_PRODUCTS', 'MANAGE_PRODUCTS'],
      },
    ]
  },
  BRANDS: {
    path: '/brands',
    name: 'Brands',
    icon: FiTag,
    baseRoles: ['procurement_team'],
    permissions: ['MANAGE_BRANDS', 'MANAGE_BRAND_ROUTINGS'],
    subMenus: [
      { path: '/brands', name: 'All Brands', icon: FiList, baseRoles: ['procurement_team'], permissions: ['MANAGE_BRANDS'] },
      { path: '/brand-routings', name: 'Brand Routings', icon: FiGitBranch, baseRoles: ['procurement_team'], permissions: ['MANAGE_BRAND_ROUTINGS'] },
    ]
  },
  PURCHASE_ORDERS: {
    path: '/purchase-orders',
    name: 'Purchase Orders',
    icon: FiShoppingCart,
    baseRoles: ['sales_executive'],
    permissions: [
      'VIEW_PURCHASE_ORDERS',
      'CREATE_PURCHASE_ORDERS',
      'APPROVE_PURCHASE_ORDERS',
      'REJECT_PURCHASE_ORDERS',
      'DISPATCH_PURCHASE_ORDERS',
      'MODIFY_PURCHASE_ORDERS',
      'MANAGE_INVOICES',
      'VIEW_WORKFLOW_STAGES',
      'MANAGE_WORKFLOW_STAGES',
      'ASSIGN_ORDER_WORKFLOW',
    ],
    subMenus: [
      {
        path: '/purchase-orders',
        name: 'All Purchase Orders',
        icon: FiList,
        baseRoles: ['sales_executive'],
        permissions: [
          'VIEW_PURCHASE_ORDERS',
          'CREATE_PURCHASE_ORDERS',
          'APPROVE_PURCHASE_ORDERS',
          'REJECT_PURCHASE_ORDERS',
          'DISPATCH_PURCHASE_ORDERS',
          'MODIFY_PURCHASE_ORDERS',
        ],
      },
      {
        path: '/purchase-orders/billing',
        name: 'Billing Queue',
        icon: FiFileText,
        permissions: ['MANAGE_INVOICES'],
      },
      {
        path: '/purchase-orders/workflow',
        name: 'Workflow Pipeline',
        icon: FiGitBranch,
        permissions: ['VIEW_WORKFLOW_STAGES', 'MANAGE_WORKFLOW_STAGES', 'ASSIGN_ORDER_WORKFLOW'],
      },
    ]
  },
  NOTIFICATIONS: {
    path: '/notifications',
    name: 'Notifications',
    icon: FiBell,
    permissions: ['BROADCAST_NOTIFICATIONS', 'VIEW_EMAIL_LOGS', 'MANAGE_EMAIL_SETTINGS'],
    subMenus: [
      { path: '/notifications', name: 'In-App Notifications', icon: FiBell, permissions: ['BROADCAST_NOTIFICATIONS'] },
      { path: '/notifications/emails', name: 'Email Notifications', icon: FiMail, permissions: ['VIEW_EMAIL_LOGS', 'MANAGE_EMAIL_SETTINGS'] },
    ]
  },
  SUPPORT_CHAT: {
    path: '/support-chat',
    name: 'Support Chat',
    icon: FiMessageSquare,
    baseRoles: ['sales_executive'],
    permissions: ['MANAGE_SUPPORT_CHAT'],
  },
  INTERNAL_CHAT: {
    path: '/internal-chat',
    name: 'Internal Chat',
    icon: FiMessageCircle,
    baseRoles: ['sales_executive', 'billing_team', 'procurement_team', 'accounts_team', 'warehouse_team', 'chennai_billing_team'],
    permissions: ['MANAGE_INTERNAL_CHAT_ACCESS', 'VIEW_DASHBOARD'],
  },
  REPORTS: {
    path: '/reports',
    name: 'Reports',
    icon: FiPieChart,
    permissions: ['VIEW_REPORTS'],
    subMenus: [
      { path: '/reports', name: 'Analytics & Reports', icon: FiPieChart, permissions: ['VIEW_REPORTS'] },
      { path: '/reports/team-activity', name: 'Team Activity', icon: FiActivity, permissions: ['VIEW_REPORTS'] },
    ]
  },
  CUSTOM_FIELDS: {
    path: '/custom-fields',
    name: 'Custom Fields',
    icon: FiSliders,
    permissions: ['MANAGE_CUSTOM_FIELDS'],
  },
  MAINTENANCE: {
    path: '/maintenance',
    name: 'Maintenance',
    icon: FiTool,
    permissions: ['MANAGE_APP_SETTINGS'],
  },
  TRASH: {
    path: '/trash',
    name: 'Trash',
    icon: FiTrash2,
    permissions: ['DELETE_PURCHASE_ORDERS'],
  },
  SETTINGS: {
    path: '/settings',
    name: 'Settings',
    icon: FiSettings,
    permissions: ['MANAGE_APP_SETTINGS', 'MANAGE_EMAIL_SETTINGS'],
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
    PAGES.SUPPORT_CHAT,
    PAGES.INTERNAL_CHAT,
    PAGES.REPORTS,
    PAGES.CUSTOM_FIELDS,
    PAGES.TRASH,
    PAGES.MAINTENANCE,
    PAGES.SETTINGS,
  ];

  return filterAccessibleMenus(allMenus, userPermissions, userRole);
};