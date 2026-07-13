# Deployment Guide

## 1. Supabase — create database

1. Go to https://supabase.com → New project (free tier)
2. Copy **Project URL** and **anon key** from Settings → API
3. Copy **service_role key** (for the scraper — keep this secret)
4. Run this SQL in the Supabase SQL Editor:

```sql
CREATE TABLE ward_summary (
  ward_code       INT,
  category        TEXT,
  district_code   INT,
  district_name   TEXT,
  ward_name       TEXT,
  avg_pm2         REAL,
  median_pm2      REAL,
  min_pm2         REAL,
  max_pm2         REAL,
  listing_count   INT,
  updated_at      TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (ward_code, category)
);

CREATE TABLE ward_centroids (
  ward_code  INT PRIMARY KEY,
  lat        REAL,
  lon        REAL
);

-- Allow public read (anon key)
ALTER TABLE ward_summary  ENABLE ROW LEVEL SECURITY;
ALTER TABLE ward_centroids ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read" ON ward_summary  FOR SELECT USING (true);
CREATE POLICY "public read" ON ward_centroids FOR SELECT USING (true);
```

## 2. Seed initial data

```bash
cd hcmc-land
pip install supabase requests

SUPABASE_URL=https://xxx.supabase.co \
SUPABASE_SERVICE_KEY=eyJ...service-role-key... \
python push_to_supabase.py
```

Verify rows appear in the Supabase Table Editor.

## 3. GitHub — push code

```bash
cd hcmc-land
git init
git add .
git commit -m "initial commit"
gh repo create hcmc-land-prices --public --push --source=.
```

Add GitHub Actions secrets (repo Settings → Secrets → Actions):
- `SUPABASE_URL` — your project URL
- `SUPABASE_SERVICE_KEY` — service_role key (NOT the anon key)

## 4. Vercel — deploy frontend

1. Go to https://vercel.com → Add New Project → Import from GitHub
2. Select the `hcmc-land-prices` repo
3. Set **Root Directory** to `web`
4. Add environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL` — project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — anon key
   - `NEXT_PUBLIC_SITE_URL` — your Vercel URL (set after first deploy)
5. Deploy → get your public URL

## 5. Facebook page setup

1. Go to your Facebook Page → Edit Profile → Website
2. Paste your Vercel URL
3. Test OG card: https://developers.facebook.com/tools/debug/ → paste URL → Scrape Again
4. Share the URL as a post — Facebook will render the preview card

## Weekly auto-update

Every Sunday at 02:00 Vietnam time, GitHub Actions will:
1. Run `scraper.py` — fresh data from nhatot.com API
2. Run `push_to_supabase.py` — update Supabase
3. Site reflects new data immediately (no Vercel redeploy needed)

To trigger manually: GitHub repo → Actions → "Weekly scrape & push" → Run workflow
