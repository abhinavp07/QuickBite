# QuickBite

QuickBite is a restaurant ordering and food delivery web app for CS 4400 Phase IV. It uses
**PostgreSQL** for structured data (restaurants, menus, orders) and **MongoDB** for
variable-shape data (reviews, delivery tracking events).

There are three kinds of users. There is no login: pick a user in the **Acting as** menu at the
top right of the app.

- **Customer:** search restaurants, order, track deliveries, write reviews
- **Restaurant Manager:** edit the menu, advance or cancel orders, view the sales dashboard
- **Administrator:** view the driver leaderboard and the sales dashboard for all restaurants

## Tech stack

| Part | Technology |
| --- | --- |
| Relational database | PostgreSQL 16, raw SQL through `pg` (no ORM) |
| NoSQL database | MongoDB 7, official `mongodb` driver |
| Backend | Node.js, Express 5 |
| Frontend | React 19, Vite, React Router, Recharts |
| Databases run in | Docker Compose |
| Seed data | `@faker-js/faker` |

## Prerequisites

- **Node.js 22.12 or newer** (includes npm)
- **Docker Desktop** (or Docker Engine with Docker Compose v2), running

All other dependencies are npm packages, installed in the steps below.

## Setup and run

Run these from the repository root.

1. **Get the code and create the config file**

   ```bash
   git clone https://github.com/abhinavp07/phase4.git quickbite
   cd quickbite
   cp .env.example .env
   ```

   The defaults in `.env` work as they are.

2. **Start the databases**

   ```bash
   docker compose up -d
   docker compose ps          # wait until postgres and mongo both show "healthy"
   ```

3. **Create the schema, load seed data, and create the MongoDB indexes**

   ```bash
   npm install
   npm run setup
   ```

   `setup` runs four steps in order. It can be re-run, and it replaces all data each time.

   1. `db:schema`: create the 7 tables
   2. `seed:sql`: load about 30,000 orders
   3. `seed:mongo`: load 20,000 reviews and about 300,000 delivery events
   4. `mongo:indexes`: create the MongoDB indexes

4. **Start the backend** (first terminal)

   ```bash
   cd backend
   npm install
   npm run dev                # API on http://localhost:4000 (check /api/health)
   ```

5. **Start the frontend** (second terminal)

   ```bash
   cd frontend
   npm install
   npm run dev                # open http://localhost:5173
   ```

6. **Optional: run the index demo.** `npm run mongo:explain` (from the root) shows a MongoDB
   query before and after its index. The output is [below](#mongodb-explain-before-and-after).

## Where to find each component

| Component | Location |
| --- | --- |
| Frontend source | [frontend/src/](frontend/src/): pages in `pages/`, charts in `charts/`, API calls in `api.js` |
| Backend / application logic | [backend/src/](backend/src/): HTTP endpoints in `routes/`, database queries in `queries/` |
| SQL schema / setup script | [database/sql/01_schema.sql](database/sql/01_schema.sql), applied by `npm run db:schema` ([scripts/apply-schema.js](scripts/apply-schema.js)) |
| SQL seed data | [scripts/seed-sql.js](scripts/seed-sql.js) (`npm run seed:sql`) |
| NoSQL seed data | [scripts/seed-mongo.js](scripts/seed-mongo.js) (`npm run seed:mongo`) |
| NoSQL index script | [database/mongo/create-indexes.js](database/mongo/create-indexes.js) (`npm run mongo:indexes`) |
| NoSQL explain script | [scripts/explain-index.js](scripts/explain-index.js) (`npm run mongo:explain`) |
| Database containers | [docker-compose.yml](docker-compose.yml), settings in [.env.example](.env.example) |

All SQL is in `backend/src/queries/*.js` as named query strings. Each query has a comment that
names the requirement it meets, for example `// Requirement: CUD #1 — "Place order (transaction)"`.

## Where to find each requirement

The requirement names follow the Requirement Mapping in our design document. Routes are pages
in the app at http://localhost:5173. Pick a user of the listed role in **Acting as** first.

### SQL

| Requirement | Code | Where to see it |
| --- | --- | --- |
| 5+ entities, keys, constraints (7 tables, PK/FK with ON DELETE rules, CHECK, UNIQUE, B-tree indexes) | [database/sql/01_schema.sql](database/sql/01_schema.sql) | — |
| 3+ table op #1: order history/detail | `GET_ORDER`, `GET_CUSTOMER_ORDERS`, `GET_RESTAURANT_ORDERS` in [backend/src/queries/orders.js](backend/src/queries/orders.js) | `/orders`, `/orders/:id` (Customer); `/manage/orders` (Manager) |
| 3+ table op #2: sales dashboard / top items | `TOP_ITEMS` in [backend/src/queries/analytics.js](backend/src/queries/analytics.js) | `/dashboard` (Manager or Admin) |
| Aggregation #1: top items ranked with `RANK()` | `TOP_ITEMS` in [backend/src/queries/analytics.js](backend/src/queries/analytics.js) | `/dashboard`, "Top 10 items" |
| Aggregation #2: revenue over time; driver leaderboard | `REVENUE_OVER_TIME`, `REVENUE_TOTALS`, `DRIVER_LEADERBOARD` in [backend/src/queries/analytics.js](backend/src/queries/analytics.js) | `/dashboard`, `/drivers` (Admin) |
| CUD #1: place order (transaction) | `LOCK_RESTAURANT_FOR_ORDER` … `SET_ORDER_SUBTOTAL` in [backend/src/queries/orders.js](backend/src/queries/orders.js); transaction in `POST /api/orders`, [backend/src/routes/orders.js](backend/src/routes/orders.js) | `/cart` → Place order (Customer) |
| CUD #2: menu item CRUD | `INSERT_MENU_ITEM`, `UPDATE_MENU_ITEM`, `DELETE_MENU_ITEM`, `SOFT_DELETE_MENU_ITEM` in [backend/src/queries/menu-items.js](backend/src/queries/menu-items.js) | `/manage/menu` (Manager) |
| CUD #2: update / cancel order | `UPDATE_ORDER_STATUS`, `ASSIGN_DRIVER` in [backend/src/queries/orders.js](backend/src/queries/orders.js) | `/manage/orders` (Manager) |
| User query #1: restaurant search + filters | `SEARCH_RESTAURANTS` in [backend/src/queries/restaurants.js](backend/src/queries/restaurants.js) | `/`: search box, cuisine, price |
| User query #2: dashboard date range | `REVENUE_OVER_TIME`, `REVENUE_TOTALS`, `TOP_ITEMS` in [backend/src/queries/analytics.js](backend/src/queries/analytics.js) | `/dashboard`, `/drivers`: date range |
| User query #2: order status filter | `GET_CUSTOMER_ORDERS`, `GET_RESTAURANT_ORDERS` in [backend/src/queries/orders.js](backend/src/queries/orders.js) | `/orders`, `/manage/orders`: status buttons |
| SQL seed data | [scripts/seed-sql.js](scripts/seed-sql.js), with insert queries in [backend/src/queries/seed.js](backend/src/queries/seed.js) | `npm run seed:sql` |

### NoSQL (MongoDB)

| Requirement | Code | Where to see it |
| --- | --- | --- |
| Collections `reviews` and `delivery_events` | Document shapes in [scripts/seed-mongo.js](scripts/seed-mongo.js) | — |
| Seed data | [scripts/seed-mongo.js](scripts/seed-mongo.js) | `npm run seed:mongo` |
| Index script | [database/mongo/create-indexes.js](database/mongo/create-indexes.js) | `npm run mongo:indexes` |
| Explain script | [scripts/explain-index.js](scripts/explain-index.js) | `npm run mongo:explain` (output below) |
| Access pattern 1: newest reviews for a restaurant, paginated | `newestReviewsFilter`, `newestReviewsSort` in [backend/src/queries/reviews.mongo.js](backend/src/queries/reviews.mongo.js) | `/restaurants/:id`, Reviews |
| Access pattern 2: rating distribution, average rating, top tags | `reviewInsightsPipeline`, `ratingSummaryPipeline` in [backend/src/queries/reviews.mongo.js](backend/src/queries/reviews.mongo.js) | `/restaurants/:id` insights panel; average ratings on `/` |
| Access pattern 3: order tracking timeline | `trackingFilter`, `trackingSort` in [backend/src/queries/delivery-events.mongo.js](backend/src/queries/delivery-events.mongo.js) | `/orders/:id`, Tracking |
| App writes NoSQL: review form | `POST /api/reviews` in [backend/src/routes/reviews.js](backend/src/routes/reviews.js) | `/orders/:id` on a delivered order (Customer) |
| App writes NoSQL: order events | `orderPlacedEvent`, `statusChangeEvent` in [backend/src/queries/delivery-events.mongo.js](backend/src/queries/delivery-events.mongo.js) | Placing an order or changing its status |

### Dynamic outputs

| Output | Code | Where to see it |
| --- | --- | --- |
| (A) Restaurant Sales Dashboard: revenue chart, top items, KPIs; restaurant, date range and day/week inputs | [frontend/src/pages/DashboardPage.jsx](frontend/src/pages/DashboardPage.jsx) + [backend/src/queries/analytics.js](backend/src/queries/analytics.js) | `/dashboard` |
| (B) Driver Leaderboard: sortable, date range input | [frontend/src/pages/DriversPage.jsx](frontend/src/pages/DriversPage.jsx) + `DRIVER_LEADERBOARD` | `/drivers` (Admin) |
| (C) Review Insights: rating distribution chart and top tags (MongoDB) | [frontend/src/components/ReviewInsights.jsx](frontend/src/components/ReviewInsights.jsx) + `reviewInsightsPipeline` | `/restaurants/:id` |

## MongoDB explain(): before and after

`npm run mongo:explain` runs the "10 newest reviews for a restaurant" query (access pattern 1)
twice: without the `{ restaurantId: 1, createdAt: -1 }` index, then with it. Output on the seed
data:

```
Query: db.reviews.find({ restaurantId: 5 }).sort({ createdAt: -1 }).limit(10)
Collection: 20000 reviews, 1086 for restaurant 5

Without index
  Winning plan:          SORT → COLLSCAN
  Search method:         COLLSCAN
  In-memory SORT stage:  yes
  totalDocsExamined:     20000
  totalKeysExamined:     0
  nReturned:             10

With index
  Winning plan:          LIMIT → FETCH → IXSCAN
  Search method:         IXSCAN
  In-memory SORT stage:  no
  totalDocsExamined:     10
  totalKeysExamined:     10
  nReturned:             10

Documents examined: 2,000x fewer with the index.
Same 10 reviews returned in the same order: yes
```

Without the index, MongoDB reads all 20,000 reviews and sorts them in memory. With the index, it
reads only the 10 it returns, already in date order. The script leaves the index in place.
