import PagePlaceholder from '../components/PagePlaceholder.jsx';

// "/drivers" — Administrator: driver leaderboard (Dynamic Output B) and
// driver assignment.
export default function DriversPage() {
  return (
    <PagePlaceholder
      title="Drivers"
      endpoints={[
        'GET /api/analytics/driver-leaderboard?start=&end=&rankBy=',
        'GET /api/drivers',
        'PATCH /api/orders/:id/driver',
      ]}
    >
      The driver leaderboard (average delivery time, deliveries, tips) for a date range, and
      assigning drivers to orders.
    </PagePlaceholder>
  );
}
