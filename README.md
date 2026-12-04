# QuickBite

QuickBite is a full-stack restaurant ordering and food delivery app built for a database course.
It uses two databases side by side: **PostgreSQL** for relational data and **MongoDB** for document data.

## Users

The app has three roles:

| Role | What they do |
| --- | --- |
| **Customer** | Browses restaurants and menus, places orders, tracks deliveries |
| **Restaurant Manager** | Manages their restaurant's menu and handles incoming orders |
| **Admin** | Oversees restaurants, users, and platform-wide data |

There is **no real authentication**. The frontend has an "acting as" user switcher, stored in
React context, that lets you pick any existing user. Every API request is made on behalf of the
selected user.

## Stack

| Layer | Technology |
| --- | --- |
| Relational database | PostgreSQL 16 |
| NoSQL database | MongoDB 7 |
| Backend | Node.js + Express |
| SQL access | Raw SQL through the [`pg`](https://node-postgres.com/) library (no ORM) |
| MongoDB access | Official [`mongodb`](https://www.mongodb.com/docs/drivers/node/current/) Node.js driver |
| Frontend | React (Vite) |
| Local databases | Docker Compose |

## Repository layout

```
backend/            Node/Express API (see "Backend" below)
  src/queries/      All SQL query strings (see rules below)
frontend/           React (Vite) app
database/sql/       PostgreSQL schema and seed scripts (run automatically on first start)
database/mongo/     MongoDB index script (mongosh; also runs automatically on first start)
scripts/            Seed, index-explain and other helper scripts (Node)
docs/               Course deliverables: ER diagrams, schema notes, reports
docker-compose.yml  PostgreSQL and MongoDB containers
.env.example        Template for database credentials and ports
```

## Project rules

1. **All SQL lives in `backend/src/queries/*.js`** as named, commented query strings.
   Route handlers and services import these constants; they never build SQL inline.
2. **Every query has a comment naming which course requirement it satisfies.** For example:

   ```js
   // Requirement: multi-table JOIN
   // Lists every order for a customer with its restaurant name and total.
   const GET_ORDERS_FOR_CUSTOMER = `
     SELECT o.order_id, r.name AS restaurant_name,
            o.subtotal + o.delivery_fee + o.tip AS total, o.status
     FROM orders o
     JOIN restaurants r ON r.restaurant_id = o.restaurant_id
     WHERE o.customer_id = $1
     ORDER BY o.created_at DESC;
   `;
   ```

   Queries always use parameter placeholders (`$1`, `$2`, ...), never string concatenation.
3. **No hard-coded data in the frontend.** Every restaurant, menu item, user, and order shown in the
   UI comes from the API, and so do the users in the "acting as" switcher.

## Getting started

Prerequisites: Docker (with Docker Compose) and Node.js.

```bash
cp .env.example .env        # then edit the passwords in .env
docker compose up -d        # start PostgreSQL and MongoDB
docker compose ps           # wait until both services show "healthy"
```

Connect to the databases:

```bash
docker compose exec postgres psql -U quickbite -d quickbite
docker compose exec mongo mongosh -u quickbite -p <MONGO_PASSWORD>
```

Scripts in `database/sql` and `database/mongo` only run when a database volume is first created.
`npm run setup` (below) re-applies them at any time.

### One-command setup

With both containers healthy:

```bash
npm install        # once: pg, mongodb, @faker-js/faker for the scripts
npm run setup      # schema → seed:sql → seed:mongo → mongo:indexes
```

`setup` runs these four scripts in order and stops at the first one that fails. It can be
re-run at any time, and **it replaces all existing data**:

| Step | Script | What it does |
| --- | --- | --- |
| 1 | `npm run db:schema` | Applies [database/sql/01_schema.sql](database/sql/01_schema.sql): drops and recreates the 7 tables (one transaction) |
| 2 | `npm run seed:sql` | Loads the PostgreSQL demo data |
| 3 | `npm run seed:mongo` | Rebuilds `reviews` and `delivery_events` from those orders |
| 4 | `npm run mongo:indexes` | Creates the MongoDB indexes (the seed drops them) |

`db:schema` connects with Node like the seed scripts (`.env` or `DATABASE_URL`), so it needs
no local `psql`. `mongo:indexes` runs `mongosh` inside the mongo container, so Docker must be
running.

### Seed demo data

```bash
npm run seed                       # both databases (SQL first, then Mongo), no schema or indexes
npm run seed:sql                   # wipe all PostgreSQL tables and load demo data
npm run seed:mongo                 # rebuild MongoDB from the orders in PostgreSQL
npm run seed:sql -- --dry-run      # generate and check the data without a database
npm run seed:mongo -- --dry-run    # same for the MongoDB documents
```

The SQL seed creates 15 restaurants across 6 cuisines (10–20 menu items each), 200 customers,
25 drivers, one manager per restaurant, and about 30,000 orders from the last 6 months.

The Mongo seed reads those orders and creates two collections: `reviews` (about 20,000,
one per reviewed delivered order) and `delivery_events` (a tracking timeline for every order,
about 300,000 events). It drops and recreates both collections and creates **no indexes**
(only MongoDB's automatic `_id` index), so run the index script again after every reseed.
Always run `seed:mongo` after `seed:sql`, since the documents refer to SQL order ids.

### MongoDB indexes

```bash
npm run mongo:indexes   # create reviews {restaurantId: 1, createdAt: -1},
                        # delivery_events {orderId: 1, timestamp: 1},
                        # reviews {orderId: 1} unique (one review per order)
                        # and a reviews text index (title, body, tags) for search
npm run mongo:explain   # explain() the "10 newest reviews for restaurant 5" query
                        # without and with the reviews index, side by side
```

`mongo:indexes` runs [database/mongo/create-indexes.js](database/mongo/create-indexes.js) with
`mongosh` inside the mongo container, using the container's own credentials. `mongo:explain`
drops the reviews index, explains the query, recreates the index, explains again, and leaves
the index in place. Use `RESTAURANT_ID=3 npm run mongo:explain` to try another restaurant.
It uses a fixed random seed, so it produces the same data on every run apart from timestamps,
which are relative to the current time. To get a different data set, set `SEED`
(for example `SEED=7 npm run seed:sql`).

### Backend

```bash
cd backend
npm install
npm run dev          # nodemon: restarts on changes in src/
curl localhost:4000/api/health
```

The backend reads the repository-root `.env` (via dotenv). `GET /api/health` returns
`200` when both PostgreSQL and MongoDB respond and `503` otherwise, with each database's
status in the body.

```
backend/src/
  server.js           entry point: loads .env, listens, closes DB connections on shutdown
  app.js              Express app: CORS, JSON body parsing, /api routes, error handler
  env.js              loads the root .env
  db/config.js        connection settings from env (also used by /scripts)
  db/postgres.js      shared pg Pool, query(), withTransaction()
  db/mongo.js         shared MongoClient and the reviews / delivery_events collections
  queries/*.js        all SQL, as named and commented query strings
  routes/             one router per resource, mounted in routes/index.js
  middleware/errors.js  HttpError, 404 handler, central JSON error handler
```

#### API endpoints

| Method & path | Returns |
| --- | --- |
| `GET /api/health` | Status of both databases (`200` or `503`) |
| `GET /api/restaurants?search=&cuisine=&priceTier=` | Restaurants matching the optional filters, each with `avgRating` and `reviewCount` from a MongoDB aggregation (both `null` if MongoDB is unreachable) |
| `GET /api/restaurants/:id/menu?includeUnavailable=` | `{ restaurant, categories: [{ category, items }] }`; only available items unless `includeUnavailable=true`. `restaurant.deliveryFee` is the fee an order would be charged (same SQL rule as order placement) |
| `GET /api/cuisines` | Cuisine names for the filter dropdown |
| `GET /api/users` | `{ customers, managers, admins }` for the "Acting as" switcher. Admins come from `ADMIN_NAMES` in `.env` (comma-separated), since the schema has no admin table |
| `GET /api/drivers?active=` | Drivers for assignment; active only unless `active=false` |
| `POST /api/orders` | Place an order: body `{ customerId, restaurantId, items: [{ menuItemId, quantity }], tip? }`. One SQL transaction (prices are taken from the menu, never from the client), then an `ORDER_PLACED` tracking event. `201 { order, trackingEventLogged }` |
| `GET /api/orders/:id` | One order with customer (name, address), restaurant, driver, line items and totals |
| `PATCH /api/orders/:id/status` | Body `{ status, reason? }`. Allowed: placed → preparing or cancelled; preparing → out_for_delivery (driver required) or cancelled; out_for_delivery → delivered. Sets `delivered_at` and logs a tracking event. `{ order, trackingEventLogged }` |
| `PATCH /api/orders/:id/driver` | Body `{ driverId }`; active drivers only, while the order is placed or preparing |
| `GET /api/orders/:id/tracking` | `{ orderId, status, events }` from `delivery_events`, oldest first |
| `GET /api/orders/:id/review` | `{ orderId, review }`: the order's review, or `null` if it has none |
| `GET /api/restaurants/:id/orders?status=&sort=oldest\|newest&limit=&offset=` | A restaurant's orders for its manager. `status` is a comma-separated list (e.g. `placed,preparing`); newest first unless `sort=oldest`. Each order has `nextStatuses` (the moves the status rules allow) and `canAssignDriver`. Also returns `statusCounts` for every status and `total` for the filter |
| `POST /api/restaurants/:id/menu-items` | Add a menu item: body `{ name, category, price, isAvailable? }` → `201 { menuItem }` |
| `PUT /api/menu-items/:id` | Replace a menu item's `{ name, category, price, isAvailable }`; `isAvailable: true` restores a soft-deleted item. Past orders keep their old price |
| `DELETE /api/menu-items/:id` | Never ordered → removed (`result: "deleted"`). Ordered before → soft-deleted with `is_available = false` (`result: "deactivated"`), so order history is kept |
| `GET /api/analytics/revenue?restaurantId=&start=&end=&groupBy=day\|week` | Sales dashboard: `totals` (revenue, orders, avgOrderValue, customers) and a `series` of `{ periodStart, revenue, orders }` with empty periods as 0 |
| `GET /api/analytics/top-items?restaurantId=&start=&end=&limit=10` | Best sellers by units sold, using `RANK()` (tied items share a rank), each with `revenueRank` |
| `GET /api/analytics/driver-leaderboard?start=&end=&rankBy=` | Per driver: deliveries, average delivery minutes, tips, most-served restaurant. Ranked fastest first, or by `deliveries` or `tips` |
| `GET /api/restaurants/:id/reviews?page=&limit=` | Newest reviews first (10 per page by default, max 50): `{ total, totalPages, reviews }` |
| `GET /api/restaurants/:id/review-insights` | `{ reviewCount, avgRating, distribution: [{ stars, count, percent }] (1–5), topTags (5) }` |
| `POST /api/reviews` | Body `{ orderId, customerId, rating, title?, body?, tags?, dishRatings?: [{ menuItemId, rating }], photos? }`. The order must be the customer's own, delivered, and not yet reviewed. Restaurant, customer name and dish names are taken from PostgreSQL |
| `GET /api/reviews/tags` | The 12 allowed review tags |
| `GET /api/reviews/search?q=&restaurantId=&limit=` | Full-text search of title, body and tags, best matches first (needs the text index) |
| `GET /api/customers/:id/orders?status=&limit=&offset=` | Order history, newest first: `{ orders, total, limit, offset }` (limit defaults to 50, max 200). Delivered orders have `reviewed: true/false` (from MongoDB); other orders, or all of them if MongoDB is down, have `reviewed: null` |

The analytics endpoints also accept `days=` (for example `days=7`) in place of `start`: the last
N days ending on `end`, counted in `APP_TIMEZONE`. The dashboard's 7/30/90-day presets use it.

Analytics count **delivered orders only**, and revenue means `subtotal` (food sales; fees and
tips are excluded). `start` and `end` are inclusive `YYYY-MM-DD` dates in `APP_TIMEZONE`
(default `America/New_York`) and default to the last 30 days. Leave out `restaurantId` to
cover all restaurants.

Tracking events are written to MongoDB after the PostgreSQL change commits. If MongoDB is
down, the order change still succeeds and `trackingEventLogged` is `false`.

JSON fields are camelCase. Prices and other money values are numbers.

Errors are returned as `{ "error": { "status", "message", "details"? } }`. Throw
`new HttpError(status, message)` in a route for expected failures. PostgreSQL constraint
violations are mapped automatically, for example a CHECK failure → `400` with the constraint
name, and a unique or foreign key conflict → `409`.

## Frontend

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173 (the backend must be running)
```

Vite reads the root `.env`; only `VITE_*` variables reach the browser. `VITE_API_URL` is the
backend address (default `http://localhost:4000`). All requests go through `src/api.js`.

The "Acting as" menu in the navbar loads `/api/users`, groups users by role, and remembers the
choice in `localStorage`. Choosing a user of another role opens that role's first page. Pages
check the role only to show the right screen; this is not security.

The customer's cart lives in `CartContext`, saved in `localStorage` per customer. It holds
items from one restaurant at a time (an order is for one restaurant). Before checkout the cart
page re-reads the menu, so it shows current prices, flags items that are no longer available,
and blocks ordering from a closed restaurant; the server still prices the order itself.

| Route | Roles | Page |
| --- | --- | --- |
| `/` | all | Restaurant search |
| `/restaurants/:id` | all | Menu and reviews |
| `/cart` | Customer | Cart and checkout |
| `/orders` | Customer | Order history |
| `/orders/:id` | all | Order detail and tracking |
| `/manage/orders` | Manager | Incoming orders |
| `/manage/menu` | Manager | Menu editor |
| `/dashboard` | Manager, Admin | Sales dashboard (Admin sees all restaurants) |
| `/drivers` | Admin | Driver leaderboard and assignment |

Charts use [Recharts](https://recharts.org). They load only on pages that draw one (the
dashboard, and the rating chart on a restaurant page). Each chart has a Table view with the
same numbers.

```
frontend/src/
  api.js                 fetch helper (VITE_API_URL, JSON, ApiError)
  hooks/useApi.js        load an endpoint: { data, error, loading, reload }
  roles.js               roles and their nav links
  context/ActingAsContext.jsx
  components/            Navbar, ActingAsSelect, Layout, RequireRole, Status
  charts/                Recharts charts, chart card (Chart/Table), shared chart colors
  pages/                 one file per route
```
