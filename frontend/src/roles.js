// The three user types from the design doc and the navigation each one sees.
// (UI configuration only; the users themselves come from GET /api/users.)

export const ROLES = {
  customer: {
    label: 'Customer',
    group: 'Customers', // <optgroup> label in the "Acting as" dropdown
    usersKey: 'customers', // key in the /api/users response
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
