"""
Push ward_summary from local SQLite → Supabase.
Computes median via Python since SQLite lacks it natively.

Usage:
  SUPABASE_URL=https://xxx.supabase.co \
  SUPABASE_SERVICE_KEY=eyJ... \
  python push_to_supabase.py
"""

import os
import sqlite3
import statistics
from datetime import datetime, timezone

from supabase import create_client

DB_PATH = "listings.db"


def compute_ward_summary(conn: sqlite3.Connection) -> list[dict]:
    # Try new schema with region columns, fall back to old schema
    try:
        rows = conn.execute("""
            SELECT ward_code, ward_name, district_code, district_name, category_label,
                   price_m2_million, region_code, region_name
            FROM listings
            WHERE price_m2_million > 0.5 AND price_m2_million < 500
              AND ward_code IS NOT NULL
            ORDER BY ward_code, category_label, price_m2_million
        """).fetchall()
        has_region = True
    except Exception:
        rows = conn.execute("""
            SELECT ward_code, ward_name, district_code, district_name, category_label,
                   price_m2_million, NULL, NULL
            FROM listings
            WHERE price_m2_million > 0.5 AND price_m2_million < 500
              AND ward_code IS NOT NULL
            ORDER BY ward_code, category_label, price_m2_million
        """).fetchall()
        has_region = False

    groups: dict[tuple, dict] = {}
    for ward_code, ward_name, dist_code, dist_name, category, pm2, rc, rn in rows:
        key = (ward_code, category)
        if key not in groups:
            groups[key] = {
                "ward_code": ward_code,
                "ward_name": ward_name,
                "district_code": dist_code,
                "district_name": dist_name,
                "category": category,
                "region_code": rc or 13000,
                "region_name": rn or "TP Hồ Chí Minh",
                "prices": [],
            }
        groups[key]["prices"].append(pm2)

    updated_at = datetime.now(timezone.utc).isoformat()
    summary = []
    for g in groups.values():
        prices = g["prices"]
        summary.append({
            "ward_code":      g["ward_code"],
            "ward_name":      g["ward_name"],
            "district_code":  g["district_code"],
            "district_name":  g["district_name"],
            "category":       g["category"],
            "region_code":    g["region_code"],
            "region_name":    g["region_name"],
            "avg_pm2":        round(sum(prices) / len(prices), 2),
            "median_pm2":     round(statistics.median(prices), 2),
            "min_pm2":        round(min(prices), 2),
            "max_pm2":        round(max(prices), 2),
            "listing_count":  len(prices),
            "updated_at":     updated_at,
        })

    return summary


def push(rows: list[dict]) -> None:
    url = os.environ["SUPABASE_URL"]
    key = os.environ["SUPABASE_SERVICE_KEY"]
    sb = create_client(url, key)

    # Upsert in batches of 500
    batch_size = 500
    total = 0
    for i in range(0, len(rows), batch_size):
        batch = rows[i : i + batch_size]
        sb.table("ward_summary").upsert(batch).execute()
        total += len(batch)
        print(f"  upserted {total}/{len(rows)}")

    print(f"Done. {len(rows)} ward-category rows in Supabase.")


def compute_centroids(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute("""
        SELECT ward_code, AVG(latitude) as lat, AVG(longitude) as lon
        FROM listings
        WHERE latitude IS NOT NULL AND longitude IS NOT NULL
          AND latitude BETWEEN 10.3 AND 11.2
          AND longitude BETWEEN 106.3 AND 107.0
        GROUP BY ward_code
    """).fetchall()
    return [{"ward_code": r[0], "lat": round(r[1], 5), "lon": round(r[2], 5)} for r in rows]


def push_centroids(rows: list[dict]) -> None:
    url = os.environ["SUPABASE_URL"]
    key = os.environ["SUPABASE_SERVICE_KEY"]
    sb = create_client(url, key)
    sb.table("ward_centroids").upsert(rows).execute()
    print(f"Pushed {len(rows)} ward centroids.")


if __name__ == "__main__":
    conn = sqlite3.connect(DB_PATH)

    print("Computing ward summary...")
    summary = compute_ward_summary(conn)
    print(f"  {len(summary)} ward×category rows computed")
    print("Pushing ward_summary to Supabase...")
    push(summary)

    print("Computing ward centroids...")
    centroids = compute_centroids(conn)
    print(f"  {len(centroids)} centroids computed")
    print("Pushing ward_centroids to Supabase...")
    push_centroids(centroids)

    conn.close()
