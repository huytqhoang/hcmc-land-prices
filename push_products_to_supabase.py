"""
Push product summaries (cars/bikes/MacBooks) from SQLite → Supabase.

Tables created:
  product_model_summary  — avg/median price by brand+model (all categories)
  product_ward_summary   — avg price by ward (vehicles only, for map)
"""

import os, sqlite3, statistics, json
from datetime import datetime, timezone
from pathlib import Path
from collections import defaultdict
from supabase import create_client

DB_PATH = Path(__file__).parent / "products.db"
MIN_COUNT = 3   # minimum listings to include in summary


def compute_model_summary(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute("""
        SELECT category_label, normalized_model, brand,
               price, model_year, region_name
        FROM products
        WHERE price > 100000 AND normalized_model IS NOT NULL
        ORDER BY category_label, normalized_model
    """).fetchall()

    # Group by (category_label, normalized_model)
    groups: dict[tuple, dict] = {}
    for cat, nm, brand, price, year, region in rows:
        key = (cat, nm)
        if key not in groups:
            groups[key] = {"category": cat, "model": nm, "brand": brand,
                           "prices": [], "years": [], "regions": []}
        groups[key]["prices"].append(price)
        if year: groups[key]["years"].append(year)
        groups[key]["regions"].append(region)

    updated_at = datetime.now(timezone.utc).isoformat()
    out = []
    for g in groups.values():
        prices = sorted(g["prices"])
        if len(prices) < MIN_COUNT:
            continue
        mid = len(prices) // 2
        yr = sorted(g["years"])
        yr_range = f"{yr[0]}–{yr[-1]}" if yr else None
        out.append({
            "category":      g["category"],
            "model":         g["model"],
            "brand":         g["brand"],
            "year_range":    yr_range,
            "avg_price":     round(sum(prices) / len(prices)),
            "median_price":  round(statistics.median(prices)),
            "min_price":     prices[0],
            "max_price":     prices[-1],
            "listing_count": len(prices),
            "updated_at":    updated_at,
        })

    out.sort(key=lambda x: (-x["listing_count"], x["model"]))
    return out


def compute_ward_summary(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute("""
        SELECT category_label, ward_code, ward_name,
               district_code, district_name, region_code, region_name,
               price
        FROM products
        WHERE price > 100000 AND ward_code IS NOT NULL
          AND category_label IN ('car', 'bike')
        ORDER BY ward_code, category_label
    """).fetchall()

    groups: dict[tuple, dict] = {}
    for cat, wc, wn, dc, dn, rc, rn, price in rows:
        key = (cat, wc)
        if key not in groups:
            groups[key] = {"category": cat, "ward_code": wc, "ward_name": wn,
                           "district_code": dc, "district_name": dn,
                           "region_code": rc, "region_name": rn, "prices": []}
        groups[key]["prices"].append(price)

    updated_at = datetime.now(timezone.utc).isoformat()
    out = []
    for g in groups.values():
        prices = sorted(g["prices"])
        if len(prices) < MIN_COUNT:
            continue
        mid = len(prices) // 2
        out.append({
            "category":      g["category"],
            "ward_code":     g["ward_code"],
            "ward_name":     g["ward_name"],
            "district_code": g["district_code"],
            "district_name": g["district_name"],
            "region_code":   g["region_code"],
            "region_name":   g["region_name"],
            "avg_price":     round(sum(prices) / len(prices)),
            "median_price":  round(statistics.median(prices)),
            "listing_count": len(prices),
            "updated_at":    updated_at,
        })
    return out


def push(table: str, rows: list[dict]) -> None:
    url = os.environ["SUPABASE_URL"]
    key = os.environ["SUPABASE_SERVICE_KEY"]
    sb = create_client(url, key)
    for i in range(0, len(rows), 500):
        sb.table(table).upsert(rows[i:i+500]).execute()
        print(f"  {table}: upserted {min(i+500, len(rows))}/{len(rows)}")


def also_export_static(model_rows: list[dict], ward_rows: list[dict]) -> None:
    """Export to static JSON for the FE fallback."""
    base = Path(__file__).parent / "web" / "public" / "data"
    base.mkdir(parents=True, exist_ok=True)
    for cat in ["car", "bike", "macbook"]:
        cat_models = [r for r in model_rows if r["category"] == cat]
        (base / f"model-summary-{cat}.json").write_text(
            json.dumps(cat_models, ensure_ascii=False)
        )
        cat_wards = [r for r in ward_rows if r["category"] == cat]
        (base / f"ward-summary-{cat}.json").write_text(
            json.dumps(cat_wards, ensure_ascii=False)
        )
    print(f"Exported static JSON to {base}/")


if __name__ == "__main__":
    conn = sqlite3.connect(DB_PATH)
    print("Computing model summary...")
    models = compute_model_summary(conn)
    print(f"  {len(models)} model rows")

    print("Computing ward summary...")
    wards = compute_ward_summary(conn)
    print(f"  {len(wards)} ward rows")
    conn.close()

    print("Exporting static JSON...")
    also_export_static(models, wards)

    if os.environ.get("SUPABASE_URL"):
        print("Pushing to Supabase...")
        push("product_model_summary", models)
        push("product_ward_summary", wards)
    else:
        print("(SUPABASE_URL not set — skipping Supabase push, static JSON only)")
