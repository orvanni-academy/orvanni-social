require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

      -- USERS
      CREATE TABLE IF NOT EXISTS users (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name          VARCHAR(120) NOT NULL,
        email         VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        plan          VARCHAR(20) NOT NULL DEFAULT 'free',
        stripe_customer_id VARCHAR(80),
        avatar_url    TEXT,
        niche         VARCHAR(120),
        tone          VARCHAR(60),
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- CONTENT IDEAS
      CREATE TABLE IF NOT EXISTS content_ideas (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        platform    VARCHAR(30) NOT NULL,
        format      VARCHAR(30) NOT NULL,
        tone        VARCHAR(30),
        topic       TEXT NOT NULL,
        ideas       JSONB NOT NULL DEFAULT '[]',
        bookmarked  BOOLEAN NOT NULL DEFAULT FALSE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- VIDEOS
      CREATE TABLE IF NOT EXISTS videos (
        id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        idea_id      UUID REFERENCES content_ideas(id) ON DELETE SET NULL,
        mode         VARCHAR(30) NOT NULL,
        script       TEXT,
        status       VARCHAR(20) NOT NULL DEFAULT 'processing',
        video_url    TEXT,
        thumbnail_url TEXT,
        duration_sec INT,
        external_job_id VARCHAR(120),
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- BUSINESS PRODUCTS
      CREATE TABLE IF NOT EXISTS business_products (
        id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name             VARCHAR(200) NOT NULL,
        description      TEXT,
        price            NUMERIC(10,2) NOT NULL,
        currency         VARCHAR(10) NOT NULL DEFAULT 'USD',
        checkout_url     TEXT,
        stripe_price_id  VARCHAR(120),
        cover_url        TEXT,
        sales_count      INT NOT NULL DEFAULT 0,
        active           BOOLEAN NOT NULL DEFAULT TRUE,
        created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- SALES
      CREATE TABLE IF NOT EXISTS sales (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        product_id     UUID NOT NULL REFERENCES business_products(id) ON DELETE CASCADE,
        buyer_email    VARCHAR(255),
        amount         NUMERIC(10,2) NOT NULL,
        currency       VARCHAR(10) NOT NULL DEFAULT 'USD',
        stripe_session_id VARCHAR(200),
        status         VARCHAR(20) NOT NULL DEFAULT 'pending',
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- FINANCIAL TRANSACTIONS
      CREATE TABLE IF NOT EXISTS transactions (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type        VARCHAR(10) NOT NULL CHECK (type IN ('income','expense')),
        category    VARCHAR(60),
        amount      NUMERIC(10,2) NOT NULL,
        currency    VARCHAR(10) NOT NULL DEFAULT 'USD',
        description TEXT,
        date        DATE NOT NULL DEFAULT CURRENT_DATE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- MEALS
      CREATE TABLE IF NOT EXISTS meals (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        meal_type   VARCHAR(20) NOT NULL DEFAULT 'other',
        description TEXT,
        photo_url   TEXT,
        calories    INT,
        protein_g   NUMERIC(6,1),
        carbs_g     NUMERIC(6,1),
        fat_g       NUMERIC(6,1),
        ai_raw      JSONB,
        date        DATE NOT NULL DEFAULT CURRENT_DATE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- DAILY CHECKINS
      CREATE TABLE IF NOT EXISTS checkins (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date           DATE NOT NULL DEFAULT CURRENT_DATE,
        did_content    BOOLEAN NOT NULL DEFAULT FALSE,
        did_business   BOOLEAN NOT NULL DEFAULT FALSE,
        did_finance    BOOLEAN NOT NULL DEFAULT FALSE,
        did_health     BOOLEAN NOT NULL DEFAULT FALSE,
        streak_days    INT NOT NULL DEFAULT 0,
        notes          TEXT,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, date)
      );

      -- indexes
      CREATE INDEX IF NOT EXISTS idx_content_ideas_user ON content_ideas(user_id);
      CREATE INDEX IF NOT EXISTS idx_videos_user ON videos(user_id);
      CREATE INDEX IF NOT EXISTS idx_products_user ON business_products(user_id);
      CREATE INDEX IF NOT EXISTS idx_sales_user ON sales(user_id);
      CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
      CREATE INDEX IF NOT EXISTS idx_meals_user_date ON meals(user_id, date);
      CREATE INDEX IF NOT EXISTS idx_checkins_user_date ON checkins(user_id, date);
    `);

    await client.query('COMMIT');
    console.log('✅ Migração concluída com sucesso.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Erro na migração:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
