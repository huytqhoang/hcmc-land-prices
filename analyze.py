"""
Quick analysis of scraped HCMC land price data.
Outputs median price/m2 by ward and district.
"""

import sqlite3
import json
from pathlib import Path

DB_PATH = Path(__file__).parent / "listings.db"


def run():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row

    # Summary by category
    print("\n=== Total listings by category ===")
    for row in conn.execute("""
        SELECT category_label, COUNT(*) as n,
               ROUND(AVG(price_m2_million), 2) as avg_pm2
        FROM listings
        WHERE price_m2_million > 0 AND price_m2_million < 500
        GROUP BY category_label
    """):
        print(f"  {row['category_label']}: {row['n']} listings | avg {row['avg_pm2']} tr/m2")

    # Median price/m2 by district
    print("\n=== Median price/m2 by district (tr VND/m2) ===")
    rows = conn.execute("""
        SELECT district_name, category_label,
               COUNT(*) as n,
               ROUND(AVG(price_m2_million), 1) as avg_pm2,
               MIN(price_m2_million) as min_pm2,
               MAX(price_m2_million) as max_pm2
        FROM listings
        WHERE price_m2_million > 0.5 AND price_m2_million < 500
        GROUP BY district_name, category_label
        ORDER BY district_name, category_label
    """).fetchall()

    for row in rows:
        print(
            f"  {row['district_name']:<30} {row['category_label']:<12} "
            f"n={row['n']:<5} avg={row['avg_pm2']:<8} "
            f"range=[{row['min_pm2']:.0f} – {row['max_pm2']:.0f}] tr/m2"
        )

    # Top 20 most expensive wards (dat_nen)
    print("\n=== Top 20 most expensive wards — dat_nen (avg tr/m2) ===")
    rows = conn.execute("""
        SELECT ward_name, district_name, COUNT(*) as n,
               ROUND(AVG(price_m2_million), 1) as avg_pm2
        FROM listings
        WHERE category_label = 'dat_nen'
          AND price_m2_million > 0.5 AND price_m2_million < 500
        GROUP BY ward_name, district_name
        HAVING COUNT(*) >= 3
        ORDER BY avg_pm2 DESC
        LIMIT 20
    """).fetchall()
    for i, row in enumerate(rows, 1):
        print(f"  {i:>2}. {row['ward_name']:<35} {row['district_name']:<25} "
              f"n={row['n']:<4} avg={row['avg_pm2']} tr/m2")

    # Export ward-level summary as JSON
    ward_rows = conn.execute("""
        SELECT ward_code, ward_name, district_code, district_name,
               category_label, COUNT(*) as n,
               ROUND(AVG(price_m2_million), 2) as avg_pm2,
               ROUND(MIN(price_m2_million), 2) as min_pm2,
               ROUND(MAX(price_m2_million), 2) as max_pm2,
               MAX(scraped_at) as last_updated
        FROM listings
        WHERE price_m2_million > 0.5 AND price_m2_million < 500
        GROUP BY ward_code, category_label
        ORDER BY district_name, ward_name
    """).fetchall()

    export = [dict(row) for row in ward_rows]
    out = Path(__file__).parent / "ward_prices.json"
    out.write_text(json.dumps(export, ensure_ascii=False, indent=2))
    print(f"\nExported {len(export)} ward-category rows → {out}")

    conn.close()


if __name__ == "__main__":
    run()
