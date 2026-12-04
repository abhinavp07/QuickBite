-- =====================================================================
-- QuickBite — PostgreSQL schema
-- Runs automatically on first start of the postgres container
-- (mounted at /docker-entrypoint-initdb.d). Safe to re-run by hand
-- (drops and recreates every table, so all data is lost):
--   docker compose exec -T postgres psql -U quickbite -d quickbite < database/sql/01_schema.sql
--
-- Constraints marked "(addition)" are not in the original design notes;
-- they protect data the app will write but change no columns.
-- =====================================================================

BEGIN;

-- Drop in reverse dependency order so the script can be re-run.
DROP TABLE IF EXISTS order_items         CASCADE;
DROP TABLE IF EXISTS orders              CASCADE;
DROP TABLE IF EXISTS menu_items          CASCADE;
DROP TABLE IF EXISTS restaurant_managers CASCADE;
DROP TABLE IF EXISTS drivers             CASCADE;
DROP TABLE IF EXISTS restaurants         CASCADE;
DROP TABLE IF EXISTS customers           CASCADE;

-- ---------------------------------------------------------------------
-- customers: people who place orders.
-- ---------------------------------------------------------------------
CREATE TABLE customers (
    customer_id  SERIAL       PRIMARY KEY,
    name         VARCHAR(100) NOT NULL,
    email        VARCHAR(255) NOT NULL,
    phone        VARCHAR(20),
    address      TEXT         NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),

    -- Requirement: UNIQUE constraint — one account per email address.
    CONSTRAINT customers_email_uq UNIQUE (email)
);

-- ---------------------------------------------------------------------
-- restaurants
-- ---------------------------------------------------------------------
CREATE TABLE restaurants (
    restaurant_id  SERIAL       PRIMARY KEY,
    name           VARCHAR(120) NOT NULL,
    cuisine        VARCHAR(50)  NOT NULL,
    address        TEXT         NOT NULL,
    price_tier     SMALLINT     NOT NULL,             -- 1 = $ ... 4 = $$$$
    is_open        BOOLEAN      NOT NULL DEFAULT TRUE, -- accepting orders right now

    -- Requirement: CHECK constraint — price tier is $ through $$$$.
    CONSTRAINT restaurants_price_tier_ck CHECK (price_tier BETWEEN 1 AND 4)
);

-- ---------------------------------------------------------------------
-- restaurant_managers: the "Restaurant Manager" users. Each manager
-- runs exactly one restaurant.
-- ---------------------------------------------------------------------
CREATE TABLE restaurant_managers (
    manager_id     SERIAL       PRIMARY KEY,
    restaurant_id  INTEGER      NOT NULL,
    name           VARCHAR(100) NOT NULL,
    email          VARCHAR(255) NOT NULL,

    -- (addition) Managers are selectable users too; keep emails distinct.
    CONSTRAINT restaurant_managers_email_uq UNIQUE (email),

    -- fk1
    -- ON UPDATE CASCADE: the manager stays linked to their restaurant if its ID changes.
    -- ON DELETE CASCADE: a manager account exists only to manage its
    -- restaurant, so it is removed with it.
    CONSTRAINT restaurant_managers_restaurant_fk
        FOREIGN KEY (restaurant_id) REFERENCES restaurants (restaurant_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- menu_items: dishes a restaurant sells.
-- ---------------------------------------------------------------------
CREATE TABLE menu_items (
    menu_item_id   SERIAL        PRIMARY KEY,
    restaurant_id  INTEGER       NOT NULL,
    name           VARCHAR(120)  NOT NULL,
    category       VARCHAR(50)   NOT NULL,              -- e.g. Appetizer, Main, Drink
    price          NUMERIC(8, 2) NOT NULL,              -- current menu price
    is_available   BOOLEAN       NOT NULL DEFAULT TRUE, -- soft delete; see fk7

    -- Requirement: CHECK constraint — prices must be positive.
    CONSTRAINT menu_items_price_ck CHECK (price > 0),

    -- fk2
    -- ON UPDATE CASCADE: menu items stay attached to their restaurant if its ID changes.
    -- ON DELETE CASCADE: a menu item has no meaning without the restaurant
    -- that serves it. (A restaurant with orders can't be deleted at all —
    -- see fk4 — so in practice this only removes never-ordered menus.)
    CONSTRAINT menu_items_restaurant_fk
        FOREIGN KEY (restaurant_id) REFERENCES restaurants (restaurant_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- drivers: delivery drivers.
-- ---------------------------------------------------------------------
CREATE TABLE drivers (
    driver_id     SERIAL       PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    vehicle_type  VARCHAR(20)  NOT NULL,
    phone         VARCHAR(20)  NOT NULL,
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,

    -- Requirement: CHECK constraint — vehicle type limited to a fixed set of values.
    CONSTRAINT drivers_vehicle_type_ck CHECK (vehicle_type IN ('car', 'bike', 'scooter'))
);

-- ---------------------------------------------------------------------
-- orders: one checkout by one customer from one restaurant.
-- subtotal is stored (denormalized) so order lists and sales reports
-- don't have to re-aggregate order_items. It must always equal
-- SUM(order_items.quantity * order_items.unit_price) for the order; a CHECK
-- cannot look across tables, so the code that writes orders keeps it in
-- step and scripts/seed-sql.js verifies it after seeding.
-- ---------------------------------------------------------------------
CREATE TABLE orders (
    order_id       SERIAL         PRIMARY KEY,
    customer_id    INTEGER        NOT NULL,
    restaurant_id  INTEGER        NOT NULL,
    driver_id      INTEGER,                      -- NULL until a driver is assigned
    status         VARCHAR(20)    NOT NULL DEFAULT 'placed',
    placed_at      TIMESTAMPTZ    NOT NULL DEFAULT now(),
    delivered_at   TIMESTAMPTZ,
    subtotal       NUMERIC(10, 2) NOT NULL DEFAULT 0, -- = SUM(quantity * unit_price)
    delivery_fee   NUMERIC(6, 2)  NOT NULL DEFAULT 0,
    tip            NUMERIC(6, 2)  NOT NULL DEFAULT 0,

    -- Requirement: CHECK constraint — status limited to a fixed set of values.
    CONSTRAINT orders_status_ck CHECK (status IN
        ('placed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')),

    -- Requirement: CHECK constraint — an order cannot be delivered before it was placed.
    -- (NULL delivered_at passes, as CHECK treats UNKNOWN as satisfied.)
    CONSTRAINT orders_delivered_after_placed_ck CHECK (delivered_at >= placed_at),

    -- (addition) delivered_at is set exactly when the order is delivered.
    CONSTRAINT orders_delivered_at_matches_status_ck
        CHECK ((status = 'delivered') = (delivered_at IS NOT NULL)),

    -- (addition) money amounts can't be negative.
    CONSTRAINT orders_subtotal_ck     CHECK (subtotal >= 0),
    CONSTRAINT orders_delivery_fee_ck CHECK (delivery_fee >= 0),
    CONSTRAINT orders_tip_ck          CHECK (tip >= 0),

    -- fk3
    -- ON UPDATE CASCADE: a customer's orders follow them if their ID changes.
    -- ON DELETE RESTRICT: orders are financial records, so a customer with
    -- order history cannot be deleted.
    CONSTRAINT orders_customer_fk
        FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    -- fk4
    -- ON UPDATE CASCADE: orders stay linked to the correct restaurant if its ID changes.
    -- ON DELETE RESTRICT: sales history is needed for reporting, so a
    -- restaurant with orders cannot be deleted (set is_open = FALSE instead).
    CONSTRAINT orders_restaurant_fk
        FOREIGN KEY (restaurant_id) REFERENCES restaurants (restaurant_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    -- fk5
    -- ON UPDATE CASCADE: deliveries stay linked to the correct driver if their ID changes.
    -- ON DELETE SET NULL: a driver is optional (orders start unassigned), so
    -- if a driver is removed the order remains and becomes unassigned.
    CONSTRAINT orders_driver_fk
        FOREIGN KEY (driver_id) REFERENCES drivers (driver_id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
);

-- ---------------------------------------------------------------------
-- order_items: line items of an order.
-- Note: nothing here enforces that menu_item_id belongs to the order's
-- restaurant; that would need a redundant restaurant_id column with a
-- composite FK, or a trigger. The API is responsible for it.
-- ---------------------------------------------------------------------
CREATE TABLE order_items (
    order_id      INTEGER       NOT NULL,
    menu_item_id  INTEGER       NOT NULL,
    quantity      INTEGER       NOT NULL,
    -- Price at the time of ordering. menu_items.price can change later;
    -- this column keeps past orders' totals correct.
    unit_price    NUMERIC(8, 2) NOT NULL,

    -- Requirement: composite primary key — each menu item appears once per
    -- order; ordering more of it increases quantity.
    CONSTRAINT order_items_pk PRIMARY KEY (order_id, menu_item_id),

    -- Requirement: CHECK constraint — quantity must be positive.
    CONSTRAINT order_items_quantity_ck   CHECK (quantity > 0),
    -- (addition) the price charged must be positive, like menu_items.price.
    CONSTRAINT order_items_unit_price_ck CHECK (unit_price > 0),

    -- fk6
    -- ON UPDATE CASCADE: line items stay attached to their order if its ID changes.
    -- ON DELETE CASCADE: line items have no meaning without the order they belong to.
    CONSTRAINT order_items_order_fk
        FOREIGN KEY (order_id) REFERENCES orders (order_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    -- fk7
    -- ON UPDATE CASCADE: line items keep pointing to the right menu item if its ID changes.
    -- ON DELETE RESTRICT: past orders must keep their items, so menu items
    -- that have been ordered are soft-deleted (is_available = FALSE) instead.
    CONSTRAINT order_items_menu_item_fk
        FOREIGN KEY (menu_item_id) REFERENCES menu_items (menu_item_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- ---------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------

-- Requirement: B-tree index — a restaurant's orders in time order
-- (manager order queue, sales by date range). restaurant_id leads because
-- queries filter on equality there, then range-scan placed_at.
CREATE INDEX orders_restaurant_placed_idx
    ON orders USING btree (restaurant_id, placed_at);

-- Requirement: B-tree index — a customer's order history.
CREATE INDEX orders_customer_idx
    ON orders USING btree (customer_id);

COMMIT;
