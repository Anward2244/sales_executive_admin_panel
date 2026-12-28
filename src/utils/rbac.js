export const DEFAULT_ROLE_PERMISSIONS = {
  admin: [
    'VIEW_DASHBOARD',
    'VIEW_REPORTS',
    'VIEW_EMAIL_LOGS',
    'VIEW_PURCHASE_ORDERS',
    'CREATE_PURCHASE_ORDERS',
    'APPROVE_PURCHASE_ORDERS',
    'REJECT_PURCHASE_ORDERS',
    'DISPATCH_PURCHASE_ORDERS',
    'MODIFY_PURCHASE_ORDERS',
    'MANAGE_INVOICES',
    'VIEW_FIRMS',
    'MANAGE_FIRMS',
    'REVIEW_FIRMS',
    'VIEW_COMPANIES',
    'MANAGE_COMPANIES',
    'VIEW_PRODUCTS',
    'MANAGE_PRODUCTS',
    'MANAGE_BRANDS',
    'MANAGE_CATEGORIES',
    'MANAGE_BRAND_ROUTINGS',
    'VIEW_USERS',
    'MANAGE_USERS',
    'MANAGE_ROLES',
    'MANAGE_USER_SESSIONS',
    'MANAGE_SUPPORT_CHAT',
    'MANAGE_PRODUCT_REQUESTS',
    'BROADCAST_NOTIFICATIONS',
    'MANAGE_EMAIL_SETTINGS',
    'MANAGE_APP_SETTINGS',
    'MANAGE_CUSTOM_FIELDS'
  ],
  billing_team: [
    'VIEW_DASHBOARD',
    'VIEW_PURCHASE_ORDERS',
    'DISPATCH_PURCHASE_ORDERS',
    'MANAGE_INVOICES',
    'VIEW_FIRMS',
    'VIEW_COMPANIES',
    'VIEW_PRODUCTS'
  ],
  billing: [
    'VIEW_DASHBOARD',
    'VIEW_PURCHASE_ORDERS',
    'DISPATCH_PURCHASE_ORDERS',
    'MANAGE_INVOICES',
    'VIEW_FIRMS',
    'VIEW_COMPANIES',
    'VIEW_PRODUCTS'
  ],
  procurement_team: [
    'VIEW_DASHBOARD',
    'VIEW_PURCHASE_ORDERS',
    'VIEW_FIRMS',
    'VIEW_COMPANIES',
    'VIEW_PRODUCTS',
    'VIEW_REPORTS',
    'VIEW_USERS',
    'MANAGE_SUPPORT_CHAT',
    'MANAGE_PRODUCT_REQUESTS'
  ],
  sales_executive: []
};

export const checkPermission = (permissionOrList, userPermissions = [], userRole = '') => {
  const normalizedRole = String(userRole || '').toLowerCase();
  if (normalizedRole === 'admin') return true;
  if (!permissionOrList) return true;
  const userSet = new Set((userPermissions || []).map((p) => String(p).toUpperCase()));
  if (Array.isArray(permissionOrList)) {
    return permissionOrList.some((p) => userSet.has(String(p).toUpperCase()));
  }
  return userSet.has(String(permissionOrList).toUpperCase());
};

export const getDefaultRouteForRole = (userRole = '', accessibleMenus = []) => {
  if (String(userRole || '').toLowerCase() === 'admin') return '/';
  if (Array.isArray(accessibleMenus) && accessibleMenus.length > 0) {
    const first = accessibleMenus[0];
    if (first?.subMenus?.length > 0) return first.subMenus[0].path;
    if (first?.path) return first.path;
  }
  return '/';
};

export const isAllowed = (item, userPermissions = [], userRole = '') => {
  const normalizedRole = String(userRole || '').toLowerCase();
  if (normalizedRole === 'admin') return true;
  if (item.adminOnly) return false;

  if (
    Array.isArray(item.baseRoles) &&
    item.baseRoles.map((r) => r.toLowerCase()).includes(normalizedRole)
  ) {
    return true;
  }

  const requiredPerms = item.permissions || (item.permission ? [item.permission] : null);
  if (Array.isArray(requiredPerms) && requiredPerms.length > 0) {
    return checkPermission(requiredPerms, userPermissions, userRole);
  }

  if (Array.isArray(item.roles) && item.roles.length > 0) {
    return item.roles.map((r) => r.toLowerCase()).includes(normalizedRole);
  }
  return false;
};

export const filterAccessibleMenus = (allMenus = [], userPermissions = [], userRole = '') => {
  return allMenus
    .map(menu => {
      if (!isAllowed(menu, userPermissions, userRole)) return null;
      if (menu.subMenus) {
        const filteredSubs = menu.subMenus.filter(sub => isAllowed(sub, userPermissions, userRole));
        if (filteredSubs.length === 0) return null;
        return { ...menu, subMenus: filteredSubs };
      }
      return menu;
    })
    .filter(Boolean);
};

export const isRouteAllowed = (path, userMenus = [], userRole = '') => {
  const normalizedRole = String(userRole || '').toLowerCase();
  if (normalizedRole === 'admin') return true;
  if (path === '/profile') return true;

  let checkPath = path;
  if (path.startsWith('/users/roles')) {
    checkPath = '/users/roles';
  } else if (path.startsWith('/users/permissions')) {
    checkPath = '/users/permissions';
  } else if (path.startsWith('/users/list/') || path.startsWith('/users/')) {
    checkPath = '/users';
  } else if (path.startsWith('/companies/')) {
    checkPath = '/companies';
  } else if (path.startsWith('/campaign-stats/')) {
    checkPath = '/campaign-stats';
  } else if (path.startsWith('/products/requests') || path.startsWith('/product-requests')) {
    checkPath = '/products/requests';
  } else if (path.startsWith('/products/variants/') || path.startsWith('/products/list')) {
    checkPath = '/products';
  } else if (path.startsWith('/products/categories')) {
    checkPath = '/categories';
  } else if (path.startsWith('/dashboard/details/')) {
    checkPath = '/';
  } else if (path.startsWith('/firms/onboarding')) {
    checkPath = '/firms/onboarding';
  } else if (path.startsWith('/firms/admin-onboard') || path.startsWith('/firms/admin-onboarding') || path.startsWith('/firms/creators')) {
    checkPath = '/firms/admin-onboard';
  } else if (path.startsWith('/firms')) {
    checkPath = '/firms';
  } else if (path.startsWith('/notifications/emails') || path.startsWith('/emails')) {
    checkPath = '/notifications/emails';
  } else if (path.startsWith('/notifications')) {
    checkPath = '/notifications';
  } else if (path.startsWith('/support-chat')) {
    checkPath = '/support-chat';
  } else if (path.startsWith('/custom-fields')) {
    checkPath = '/custom-fields';
  } else if (path.startsWith('/brand-routings')) {
    checkPath = '/brand-routings';
  } else if (path.startsWith('/brands')) {
    checkPath = '/brands';
  } else if (path.startsWith('/settings/maintenance') || path.startsWith('/maintenance')) {
    checkPath = '/maintenance';
  } else if (path.startsWith('/panel-settings') || path.startsWith('/settings')) {
    checkPath = '/settings';
  } else if (path.startsWith('/purchase-orders/billing')) {
    checkPath = '/purchase-orders/billing';
  } else if (path.startsWith('/purchase-orders') || path.startsWith('/purchaseOrders') || path.startsWith('/orders')) {
    checkPath = '/purchase-orders';
  }

  return userMenus.some(menu => {
    if (menu.path === checkPath) return true;
    if (menu.subMenus) {
      return menu.subMenus.some(sub => sub.path === checkPath);
    }
    return false;
  });
};
