CREATE TABLE property_profile (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  name text NOT NULL,
  city text NOT NULL,
  address text NOT NULL,
  description text NOT NULL,
  image_urls jsonb NOT NULL DEFAULT '[]',
  timezone text NOT NULL CHECK (timezone = 'Asia/Ho_Chi_Minh'),
  accepting_bookings boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1
);

CREATE TABLE rooms (
  id uuid PRIMARY KEY,
  code text NOT NULL UNIQUE,
  description text NOT NULL,
  capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 10),
  base_price bigint NOT NULL CHECK (base_price BETWEEN 1 AND 999999999999),
  amenities jsonb NOT NULL DEFAULT '[]',
  image_urls jsonb NOT NULL DEFAULT '[]',
  active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1
);

CREATE TABLE daily_prices (
  room_id uuid NOT NULL REFERENCES rooms(id),
  stay_date date NOT NULL,
  amount bigint NOT NULL CHECK (amount BETWEEN 1 AND 999999999999),
  PRIMARY KEY (room_id, stay_date)
);

CREATE TABLE quotes (
  id uuid PRIMARY KEY,
  room_id uuid NOT NULL REFERENCES rooms(id),
  owner_id uuid NOT NULL,
  check_in date NOT NULL,
  check_out date NOT NULL,
  guest_count integer NOT NULL CHECK (guest_count BETWEEN 1 AND 10),
  snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  CHECK (check_out - check_in BETWEEN 1 AND 30)
);

CREATE TABLE reservation_intents (
  id uuid PRIMARY KEY,
  booking_id uuid NOT NULL UNIQUE,
  quote_id uuid NOT NULL,
  room_id uuid NOT NULL,
  state text NOT NULL CHECK (state IN ('HELD','CLOSED','REJECTED','CONFIRMED')),
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX reservation_intents_consumed_quote ON reservation_intents(quote_id)
WHERE state IN ('HELD','CONFIRMED');

CREATE TABLE reservations (
  id uuid PRIMARY KEY REFERENCES reservation_intents(id),
  room_id uuid NOT NULL REFERENCES rooms(id),
  check_in date NOT NULL,
  check_out date NOT NULL,
  stay daterange GENERATED ALWAYS AS (daterange(check_in,check_out,'[)')) STORED,
  state text NOT NULL CHECK (state IN ('HELD','CONFIRMED','RELEASED','EXPIRED')),
  held_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  confirmed_at timestamptz,
  updated_at timestamptz NOT NULL,
  CHECK (check_out > check_in),
  CONSTRAINT reservations_no_overlap EXCLUDE USING gist (room_id WITH =, stay WITH &&)
    WHERE (state IN ('HELD','CONFIRMED'))
);
CREATE INDEX reservations_expiry ON reservations(expires_at) WHERE state='HELD';

CREATE TABLE http_idempotency (
  actor_id uuid NOT NULL,
  operation text NOT NULL,
  resource text NOT NULL,
  key uuid NOT NULL,
  fingerprint text NOT NULL,
  status integer NOT NULL,
  body jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY(actor_id,operation,resource,key)
);

INSERT INTO property_profile(name,city,address,description,timezone) VALUES
  ('Nhà nghỉ An Nhiên','Đà Nẵng','Khu lưu trú thử nghiệm','Cơ sở lưu trú dùng cho demo.','Asia/Ho_Chi_Minh');
INSERT INTO rooms(id,code,description,capacity,base_price,amenities) VALUES
  ('3c74ac00-65ba-4982-9ed7-cad3eaa11001','AN-101','Phòng hai khách',2,500000,'["Wi-Fi"]'),
  ('3c74ac00-65ba-4982-9ed7-cad3eaa11002','AN-102','Phòng gia đình',4,700000,'["Wi-Fi","Điều hòa"]');
INSERT INTO daily_prices(room_id,stay_date,amount) VALUES
  ('3c74ac00-65ba-4982-9ed7-cad3eaa11001',(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 7,650000);
