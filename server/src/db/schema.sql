-- ViNutri - lược đồ CSDL SQLite
PRAGMA foreign_keys = ON;

-- ===== 1. Tài khoản & hồ sơ =====
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('USER','EXPERT','ADMIN')),
  status        TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','LOCKED')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS expert_profiles (
  user_id             INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  expert_type         TEXT NOT NULL CHECK (expert_type IN ('NUTRITIONIST','DOCTOR','COACH')),
  specialty           TEXT,
  license_no          TEXT,
  bio                 TEXT,
  years_experience    INTEGER NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING','APPROVED','REJECTED'))
);

CREATE TABLE IF NOT EXISTS body_profiles (
  user_id        INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  gender         TEXT CHECK (gender IN ('MALE','FEMALE')),
  birth_date     TEXT,
  height_cm      REAL,
  weight_kg      REAL,
  body_fat_pct   REAL,
  activity_level TEXT NOT NULL DEFAULT 'LIGHT',
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS goals (
  user_id           INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  goal_type         TEXT NOT NULL DEFAULT 'MAINTAIN' CHECK (goal_type IN ('LOSE_WEIGHT','GAIN_MUSCLE','MAINTAIN','MANAGE_CONDITION')),
  target_weight_kg  REAL,
  weekly_rate_kg    REAL NOT NULL DEFAULT 0.5,
  conditions        TEXT NOT NULL DEFAULT '[]',   -- JSON: ["DIABETES","GOUT","DYSLIPIDEMIA"]
  diet_type         TEXT NOT NULL DEFAULT 'NORMAL' CHECK (diet_type IN ('NORMAL','KETO','VEGAN','LOW_CARB','INTERMITTENT_FASTING')),
  eating_start      TEXT NOT NULL DEFAULT '12:00',
  eating_end        TEXT NOT NULL DEFAULT '20:00',
  excluded_keywords TEXT NOT NULL DEFAULT '[]',   -- JSON: món/nguyên liệu không ăn
  daily_budget_vnd  INTEGER NOT NULL DEFAULT 150000,
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS nutrition_targets (
  user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  calories      REAL NOT NULL,
  protein_g     REAL NOT NULL,
  carbs_g       REAL NOT NULL,
  fat_g         REAL NOT NULL,
  fiber_g       REAL NOT NULL,
  sugar_max_g   REAL NOT NULL,
  sodium_max_mg REAL NOT NULL,
  sat_fat_max_g REAL NOT NULL,
  water_ml      REAL NOT NULL,
  is_custom     INTEGER NOT NULL DEFAULT 0,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id                INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  water_reminder_enabled INTEGER NOT NULL DEFAULT 1,
  water_interval_min     INTEGER NOT NULL DEFAULT 60,
  reminder_start         TEXT NOT NULL DEFAULT '07:00',
  reminder_end           TEXT NOT NULL DEFAULT '21:00',
  count_exercise_kcal    INTEGER NOT NULL DEFAULT 1,
  ai_advice_enabled      INTEGER NOT NULL DEFAULT 1
);

-- ===== 2. Cơ sở dữ liệu thực phẩm =====
CREATE TABLE IF NOT EXISTS foods (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT UNIQUE,
  name          TEXT NOT NULL,
  brand         TEXT,
  category      TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('INGREDIENT','DISH','PACKAGED')),
  unit          TEXT NOT NULL DEFAULT 'g' CHECK (unit IN ('g','ml')),
  serving_g     REAL NOT NULL DEFAULT 100,
  serving_label TEXT NOT NULL DEFAULT '100 g',
  -- giá trị dinh dưỡng trên 100 g (hoặc 100 ml)
  kcal REAL NOT NULL DEFAULT 0, protein REAL NOT NULL DEFAULT 0, carbs REAL NOT NULL DEFAULT 0,
  fat REAL NOT NULL DEFAULT 0, fiber REAL NOT NULL DEFAULT 0, sugar REAL NOT NULL DEFAULT 0,
  sodium REAL NOT NULL DEFAULT 0, sat_fat REAL NOT NULL DEFAULT 0, cholesterol REAL NOT NULL DEFAULT 0,
  calcium REAL NOT NULL DEFAULT 0, iron REAL NOT NULL DEFAULT 0, vitamin_d REAL NOT NULL DEFAULT 0,
  vitamin_c REAL NOT NULL DEFAULT 0,
  purine        TEXT NOT NULL DEFAULT 'LOW' CHECK (purine IN ('LOW','MEDIUM','HIGH')),
  vegan         INTEGER NOT NULL DEFAULT 0,
  vegetarian    INTEGER NOT NULL DEFAULT 0,
  price_vnd     REAL NOT NULL DEFAULT 0,          -- giá tham khảo / 100 g
  barcode       TEXT UNIQUE,
  image_url     TEXT,
  aliases       TEXT NOT NULL DEFAULT '',
  search_text   TEXT NOT NULL DEFAULT '',          -- tên + bí danh đã bỏ dấu, để tìm kiếm
  source        TEXT NOT NULL DEFAULT 'SYSTEM' CHECK (source IN ('SYSTEM','USER','OPEN_FOOD_FACTS','AI')),
  owner_id      INTEGER REFERENCES users(id) ON DELETE CASCADE,
  is_public     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_foods_search ON foods(search_text);
CREATE INDEX IF NOT EXISTS idx_foods_owner ON foods(owner_id);

CREATE TABLE IF NOT EXISTS recipes (
  food_id      INTEGER PRIMARY KEY REFERENCES foods(id) ON DELETE CASCADE,
  servings     REAL NOT NULL DEFAULT 1,
  role         TEXT NOT NULL DEFAULT 'ONE_DISH' CHECK (role IN ('ONE_DISH','PROTEIN','VEG','SOUP','SNACK')),
  meal_types   TEXT NOT NULL DEFAULT '["BREAKFAST","LUNCH","DINNER"]',
  instructions TEXT
);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id     INTEGER NOT NULL REFERENCES recipes(food_id) ON DELETE CASCADE,
  ingredient_id INTEGER NOT NULL REFERENCES foods(id),
  grams         REAL NOT NULL CHECK (grams > 0)
);

-- ===== 3. Nhật ký ăn uống & nước =====
CREATE TABLE IF NOT EXISTS diary_entries (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date   TEXT NOT NULL,
  meal_type  TEXT NOT NULL CHECK (meal_type IN ('BREAKFAST','LUNCH','DINNER','SNACK')),
  food_id    INTEGER NOT NULL REFERENCES foods(id),
  quantity   REAL NOT NULL,
  unit       TEXT NOT NULL CHECK (unit IN ('G','ML','SERVING')),
  grams      REAL NOT NULL,
  source     TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL','BARCODE','AI_PHOTO','MEAL_PLAN','SUGGESTION')),
  logged_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_diary_user_date ON diary_entries(user_id, log_date);

CREATE TABLE IF NOT EXISTS water_logs (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date  TEXT NOT NULL,
  amount_ml REAL NOT NULL CHECK (amount_ml > 0),
  logged_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_water_user_date ON water_logs(user_id, log_date);

CREATE TABLE IF NOT EXISTS nutrition_alerts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alert_date  TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('EXCESS','DEFICIENCY','CONDITION','FASTING')),
  nutrient    TEXT NOT NULL,
  severity    TEXT NOT NULL CHECK (severity IN ('INFO','WARNING','DANGER')),
  value       REAL,
  limit_value REAL,
  message     TEXT NOT NULL,
  is_read     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, alert_date, type, nutrient)
);

-- ===== 4. Vận động & sức khỏe =====
CREATE TABLE IF NOT EXISTS exercise_types (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  code     TEXT NOT NULL UNIQUE,
  name     TEXT NOT NULL,
  category TEXT NOT NULL,
  met      REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS workout_logs (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date         TEXT NOT NULL,
  exercise_type_id INTEGER NOT NULL REFERENCES exercise_types(id),
  duration_min     REAL NOT NULL CHECK (duration_min > 0),
  calories_burned  REAL NOT NULL,
  source           TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL','HEALTH_SYNC')),
  provider         TEXT,
  note             TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_workout_user_date ON workout_logs(user_id, log_date);

CREATE TABLE IF NOT EXISTS health_connections (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider     TEXT NOT NULL CHECK (provider IN ('APPLE_HEALTH','GOOGLE_HEALTH_CONNECT','FITBIT','GARMIN')),
  status       TEXT NOT NULL DEFAULT 'CONNECTED' CHECK (status IN ('CONNECTED','DISCONNECTED')),
  connected_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_sync_at TEXT,
  UNIQUE (user_id, provider)
);

CREATE TABLE IF NOT EXISTS health_metrics (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  metric_date        TEXT NOT NULL,
  provider           TEXT NOT NULL,
  steps              INTEGER NOT NULL DEFAULT 0,
  avg_heart_rate     REAL,
  resting_heart_rate REAL,
  active_kcal        REAL NOT NULL DEFAULT 0,
  UNIQUE (user_id, metric_date, provider)
);

CREATE TABLE IF NOT EXISTS body_measurements (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  measured_on  TEXT NOT NULL,
  weight_kg    REAL,
  body_fat_pct REAL,
  waist_cm     REAL,
  hip_cm       REAL,
  chest_cm     REAL,
  arm_cm       REAL,
  thigh_cm     REAL,
  note         TEXT
);
CREATE INDEX IF NOT EXISTS idx_measure_user_date ON body_measurements(user_id, measured_on);

-- ===== 5. Kế hoạch bữa ăn =====
CREATE TABLE IF NOT EXISTS meal_plans (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_by  INTEGER NOT NULL REFERENCES users(id),
  source      TEXT NOT NULL CHECK (source IN ('AUTO','EXPERT')),
  title       TEXT NOT NULL,
  start_date  TEXT NOT NULL,
  end_date    TEXT NOT NULL,
  target_kcal REAL,
  note        TEXT,
  ai_advice   TEXT,
  status      TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('DRAFT','ACTIVE','ARCHIVED')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meal_plan_items (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id   INTEGER NOT NULL REFERENCES meal_plans(id) ON DELETE CASCADE,
  plan_date TEXT NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('BREAKFAST','LUNCH','DINNER','SNACK')),
  food_id   INTEGER NOT NULL REFERENCES foods(id),
  grams     REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_plan_items ON meal_plan_items(plan_id, plan_date);

CREATE TABLE IF NOT EXISTS grocery_checks (
  plan_id INTEGER NOT NULL REFERENCES meal_plans(id) ON DELETE CASCADE,
  food_id INTEGER NOT NULL REFERENCES foods(id),
  checked INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (plan_id, food_id)
);

-- ===== 7. Kết nối chuyên gia =====
CREATE TABLE IF NOT EXISTS expert_connections (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expert_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','REJECTED','REVOKED')),
  message      TEXT,
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  responded_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_conn_user ON expert_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_conn_expert ON expert_connections(expert_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  connection_id INTEGER NOT NULL REFERENCES expert_connections(id) ON DELETE CASCADE,
  sender_id     INTEGER NOT NULL REFERENCES users(id),
  content       TEXT NOT NULL,
  sent_at       TEXT NOT NULL DEFAULT (datetime('now')),
  read_at       TEXT
);
CREATE INDEX IF NOT EXISTS idx_chat_conn ON chat_messages(connection_id, id);

CREATE TABLE IF NOT EXISTS appointments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  connection_id INTEGER NOT NULL REFERENCES expert_connections(id) ON DELETE CASCADE,
  scheduled_at  TEXT NOT NULL,
  duration_min  INTEGER NOT NULL DEFAULT 30,
  status        TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','CONFIRMED','CANCELLED','COMPLETED')),
  meeting_url   TEXT,
  note          TEXT,
  created_by    INTEGER NOT NULL REFERENCES users(id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
