BEGIN;

DROP TABLE IF EXISTS order_items         CASCADE;
DROP TABLE IF EXISTS orders              CASCADE;
DROP TABLE IF EXISTS menu_items          CASCADE;
DROP TABLE IF EXISTS restaurant_managers CASCADE;
DROP TABLE IF EXISTS drivers             CASCADE;
DROP TABLE IF EXISTS restaurants         CASCADE;
DROP TABLE IF EXISTS customers           CASCADE;


CREATE TABLE customers (
    customer_id  SERIAL       PRIMARY KEY,
    name         VARCHAR(100) NOT NULL,
    email        VARCHAR(255) NOT NULL,
    phone        VARCHAR(20),
    address      TEXT         NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),


    CONSTRAINT customers_email_uq UNIQUE (email)
);


CREATE TABLE restaurants (
    restaurant_id  SERIAL       PRIMARY KEY,
    name           VARCHAR(120) NOT NULL,
    cuisine        VARCHAR(50)  NOT NULL,
    address        TEXT         NOT NULL,
    price_tier     SMALLINT     NOT NULL,            
    is_open        BOOLEAN      NOT NULL DEFAULT TRUE, 

    CONSTRAINT restaurants_price_tier_ck CHECK (price_tier BETWEEN 1 AND 4)
);


CREATE TABLE restaurant_managers (
    manager_id     SERIAL       PRIMARY KEY,
    restaurant_id  INTEGER      NOT NULL,
    name           VARCHAR(100) NOT NULL,
    email          VARCHAR(255) NOT NULL,

    CONSTRAINT restaurant_managers_email_uq UNIQUE (email),


    CONSTRAINT restaurant_managers_restaurant_fk
        FOREIGN KEY (restaurant_id) REFERENCES restaurants (restaurant_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);


CREATE TABLE menu_items (
    menu_item_id   SERIAL        PRIMARY KEY,
    restaurant_id  INTEGER       NOT NULL,
    name           VARCHAR(120)  NOT NULL,
    category       VARCHAR(50)   NOT NULL,              
    price          NUMERIC(8, 2) NOT NULL,              
    is_available   BOOLEAN       NOT NULL DEFAULT TRUE,

    CONSTRAINT menu_items_price_ck CHECK (price > 0),

    CONSTRAINT menu_items_restaurant_fk
        FOREIGN KEY (restaurant_id) REFERENCES restaurants (restaurant_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);


CREATE TABLE drivers (
    driver_id     SERIAL       PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    vehicle_type  VARCHAR(20)  NOT NULL,
    phone         VARCHAR(20)  NOT NULL,
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,

    CONSTRAINT drivers_vehicle_type_ck CHECK (vehicle_type IN ('car', 'bike', 'scooter'))
);


CREATE TABLE orders (
    order_id       SERIAL         PRIMARY KEY,
    customer_id    INTEGER        NOT NULL,
    restaurant_id  INTEGER        NOT NULL,
    driver_id      INTEGER,                     
    status         VARCHAR(20)    NOT NULL DEFAULT 'placed',
    placed_at      TIMESTAMPTZ    NOT NULL DEFAULT now(),
    delivered_at   TIMESTAMPTZ,
    subtotal       NUMERIC(10, 2) NOT NULL DEFAULT 0, 
    delivery_fee   NUMERIC(6, 2)  NOT NULL DEFAULT 0,
    tip            NUMERIC(6, 2)  NOT NULL DEFAULT 0,

    CONSTRAINT orders_status_ck CHECK (status IN
        ('placed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')),


    CONSTRAINT orders_delivered_after_placed_ck CHECK (delivered_at >= placed_at),

    CONSTRAINT orders_delivered_at_matches_status_ck
        CHECK ((status = 'delivered') = (delivered_at IS NOT NULL)),

    CONSTRAINT orders_subtotal_ck     CHECK (subtotal >= 0),
    CONSTRAINT orders_delivery_fee_ck CHECK (delivery_fee >= 0),
    CONSTRAINT orders_tip_ck          CHECK (tip >= 0),


    CONSTRAINT orders_customer_fk
        FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,


    CONSTRAINT orders_restaurant_fk
        FOREIGN KEY (restaurant_id) REFERENCES restaurants (restaurant_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,


    CONSTRAINT orders_driver_fk
        FOREIGN KEY (driver_id) REFERENCES drivers (driver_id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
);


CREATE TABLE order_items (
    order_id      INTEGER       NOT NULL,
    menu_item_id  INTEGER       NOT NULL,
    quantity      INTEGER       NOT NULL,

    unit_price    NUMERIC(8, 2) NOT NULL,


    CONSTRAINT order_items_pk PRIMARY KEY (order_id, menu_item_id),

    CONSTRAINT order_items_quantity_ck   CHECK (quantity > 0),
    CONSTRAINT order_items_unit_price_ck CHECK (unit_price > 0),


    CONSTRAINT order_items_order_fk
        FOREIGN KEY (order_id) REFERENCES orders (order_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    CONSTRAINT order_items_menu_item_fk
        FOREIGN KEY (menu_item_id) REFERENCES menu_items (menu_item_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);


CREATE INDEX orders_restaurant_placed_idx
    ON orders USING btree (restaurant_id, placed_at);


CREATE INDEX orders_customer_idx
    ON orders USING btree (customer_id);

COMMIT;
