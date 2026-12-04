-- =====================================================================
-- QuickBite — PostgreSQL schema
-- Runs automatically on first start of the postgres container
-- (mounted at /docker-entrypoint-initdb.d). Safe to re-run by hand:
--   docker compose exec -T postgres psql -U quickbite -d quickbite < database/sql/01_schema.sql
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
    full_name    VARCHAR(100) NOT NULL,
    email        VARCHAR(255) NOT NULL,
    phone        VARCHAR(20),
    address      TEXT         NOT NULL,
    is_active    BOOLEAN      NOT NULL DEFAULT TRUE,  -- soft delete; see orders FK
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
    phone          VARCHAR(20),
    price_tier     SMALLINT     NOT NULL,             -- 1 = $ ... 4 = $$$$
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE, -- soft delete; see orders FK
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),

    -- Requirement: CHECK constraint — price tier is $ through $$$$.
    CONSTRAINT restaurants_price_tier_ck CHECK (price_tier BETWEEN 1 AND 4)
);

-- ---------------------------------------------------------------------
-- restaurant_managers: the "Restaurant Manager" users. Each manager
-- runs exactly one restaurant; a restaurant may have several managers.
-- ---------------------------------------------------------------------
CREATE TABLE restaurant_managers (
    manager_id     SERIAL       PRIMARY KEY,
    restaurant_id  INTEGER      NOT NULL,
    full_name      VARCHAR(100) NOT NULL,
    email          VARCHAR(255) NOT NULL,
    phone          VARCHAR(20),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT restaurant_managers_email_uq UNIQUE (email),

    -- ON DELETE CASCADE: a manager account only exists to run its
    -- restaurant, so it has no meaning once the restaurant is gone.
    CONSTRAINT restaurant_managers_restaurant_fk
        FOREIGN KEY (restaurant_id) REFERENCES restaurants (restaurant_id)
        ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- menu_items: dishes a restaurant sells.
-- ---------------------------------------------------------------------
CREATE TABLE menu_items (
    menu_item_id   SERIAL        PRIMARY KEY,
    restaurant_id  INTEGER       NOT NULL,
    name           VARCHAR(120)  NOT NULL,
    description    TEXT,
    category       VARCHAR(50),                         -- e.g. Appetizer, Main, Drink
    price          NUMERIC(8, 2) NOT NULL,              -- current menu price
    is_available   BOOLEAN       NOT NULL DEFAULT TRUE, -- hide instead of delete
    created_at     TIMESTAMPTZ   NOT NULL DEFAULT now(),

    -- Requirement: CHECK constraint — prices must be positive.
    CONSTRAINT menu_items_price_ck CHECK (price > 0),

    -- ON DELETE CASCADE: a menu item belongs wholly to its restaurant.
    -- (In practice a restaurant with orders cannot be deleted at all —
    -- see orders_restaurant_fk — so this only removes never-ordered menus.)
    CONSTRAINT menu_items_restaurant_fk
        FOREIGN KEY (restaurant_id) REFERENCES restaurants (restaurant_id)
        ON DELETE CASCADE
);

-- ---------------------------------------------------------------------
-- drivers: delivery drivers.
-- ---------------------------------------------------------------------
CREATE TABLE drivers (
    driver_id     SERIAL       PRIMARY KEY,
    full_name     VARCHAR(100) NOT NULL,
    phone         VARCHAR(20)  NOT NULL,
    vehicle_type  VARCHAR(20)  NOT NULL,
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT drivers_vehicle_type_ck
        CHECK (vehicle_type IN ('bike', 'scooter', 'car'))
);

-- ---------------------------------------------------------------------
-- orders: one checkout by one customer from one restaurant.
-- The order total is NOT stored; it is derived from order_items
-- (SUM(quantity * unit_price)) so it can never drift out of sync.
-- ---------------------------------------------------------------------
CREATE TABLE orders (
    order_id          SERIAL        PRIMARY KEY,
    customer_id       INTEGER       NOT NULL,
    restaurant_id     INTEGER       NOT NULL,
    driver_id         INTEGER,                    -- NULL until a driver is assigned
    status            VARCHAR(20)   NOT NULL DEFAULT 'placed',
    delivery_address  TEXT          NOT NULL,     -- copied at checkout; customer may move later
    delivery_fee      NUMERIC(6, 2) NOT NULL DEFAULT 0,
    placed_at         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    delivered_at      TIMESTAMPTZ,

    -- Requirement: CHECK constraint — status limited to a fixed set of values.
    CONSTRAINT orders_status_ck CHECK (status IN
        ('placed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')),

    -- Requirement: CHECK constraint — an order cannot be delivered before it was placed.
    -- (NULL delivered_at passes, as CHECK treats UNKNOWN as satisfied.)
    CONSTRAINT orders_delivered_after_placed_ck CHECK (delivered_at >= placed_at),

    -- delivered_at is set exactly when the order is delivered.
    CONSTRAINT orders_delivered_at_matches_status_ck
        CHECK ((status = 'delivered') = (delivered_at IS NOT NULL)),

    CONSTRAINT orders_delivery_fee_ck CHECK (delivery_fee >= 0),

    -- ON DELETE RESTRICT: orders are financial history. A customer with
    -- orders cannot be deleted; deactivate them (is_active = FALSE) instead.
    CONSTRAINT orders_customer_fk
        FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
        ON DELETE RESTRICT,

    -- ON DELETE RESTRICT: same reasoning — keep sales history for
    -- restaurants; close them with is_active = FALSE instead of deleting.
    CONSTRAINT orders_restaurant_fk
        FOREIGN KEY (restaurant_id) REFERENCES restaurants (restaurant_id)
        ON DELETE RESTRICT,

    -- ON DELETE SET NULL: the driver is optional on an order. If a driver
    -- record is removed, the order survives and simply shows no driver.
    CONSTRAINT orders_driver_fk
        FOREIGN KEY (driver_id) REFERENCES drivers (driver_id)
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

    -- Requirement: CHECK constraints — positive quantity and price.
    CONSTRAINT order_items_quantity_ck   CHECK (quantity > 0),
    CONSTRAINT order_items_unit_price_ck CHECK (unit_price > 0),

    -- ON DELETE CASCADE: line items are part of their order and have no
    -- meaning without it.
    CONSTRAINT order_items_order_fk
        FOREIGN KEY (order_id) REFERENCES orders (order_id)
        ON DELETE CASCADE,

    -- ON DELETE RESTRICT: a menu item that has ever been ordered cannot be
    -- deleted, or past orders would lose their contents. Set
    -- menu_items.is_available = FALSE to take it off the menu instead.
    CONSTRAINT order_items_menu_item_fk
        FOREIGN KEY (menu_item_id) REFERENCES menu_items (menu_item_id)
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
