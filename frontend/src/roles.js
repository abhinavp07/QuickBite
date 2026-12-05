export const ROLES = {
  customer: {
    label: 'Customer',
    group: 'Customers',
    usersKey: 'customers',
    idKey: 'customerId',
    nav: [
      { to: '/', label: 'Restaurants', end: true },
      { to: '/cart', label: 'Cart' },
      { to: '/orders', label: 'My orders' },
    ],
  },
  manager: {
    label: 'Restaurant Manager',
    group: 'Restaurant managers',
    usersKey: 'managers',
    idKey: 'managerId',
    nav: [
      { to: '/manage/orders', label: 'Incoming orders' },
      { to: '/manage/menu', label: 'Menu' },
      { to: '/dashboard', label: 'Sales dashboard' },
    ],
  },
  admin: {
    label: 'Administrator',
    group: 'Administrators',
    usersKey: 'admins',
    idKey: 'adminId',
    nav: [
      { to: '/drivers', label: 'Drivers' },
      { to: '/dashboard', label: 'Sales dashboard' },
      { to: '/', label: 'Restaurants', end: true },
    ],
  },
};

export const ROLE_ORDER = ['customer', 'manager', 'admin'];
