export const DEFAULT_ROLE_PERMISSIONS = {
  admin: [
    'orders_view', 'orders_manage', 'customers_view', 'customers_manage',
    'ledgers_manage', 'invoices_upload', 'banners_manage', 'notifications_send',
    'chat_view', 'chat_respond', 'campaigns_view', 'campaigns_manage',
    'products_view', 'products_manage', 'categories_view', 'categories_manage'
  ],
  sales_executive: [
    'orders_view', 'orders_create', 'products_view', 'categories_view'
  ],
  sales_head: [
    'orders_view', 'customers_view', 'chat_view', 'products_view'
  ],
  tsm: [
    'orders_view', 'customers_view'
  ],
  billing_team: [
    'orders_view', 'orders_manage', 'customers_view', 'ledgers_manage', 'invoices_upload'
  ],
  billing: [
    'orders_view', 'orders_manage', 'customers_view', 'ledgers_manage', 'invoices_upload'
  ],
  warehouse: [
    'orders_view'
  ]
};

export const getDefaultRouteForRole = () => '/';

export const isAllowed = (item, userPermissions = [], userRole = '') => {
  const normalizedRole = String(userRole || '').toLowerCase();
  if (normalizedRole === 'admin') return true;
  if (Array.isArray(item.roles) && item.roles.length > 0) {
    if (!item.roles.map(r => r.toLowerCase()).includes(normalizedRole)) return false;
  }
  if (item.role && item.role.toLowerCase() !== normalizedRole) return false;
  if (item.permission && !userPermissions.includes(item.permission)) return false;
  return true;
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
  if (path === '/profile' || path === '/settings') return true;

  let checkPath = path;
  if (path.startsWith('/users/list/') || path.startsWith('/users/')) {
    checkPath = '/users';
  } else if (path.startsWith('/companies/')) {
    checkPath = '/companies';
  } else if (path.startsWith('/campaign-stats/')) {
    checkPath = '/campaign-stats';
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
  } else if (path.startsWith('/brand-routings')) {
    checkPath = '/brand-routings';
  } else if (path.startsWith('/brands')) {
    checkPath = '/brands';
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
