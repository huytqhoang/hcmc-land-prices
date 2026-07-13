"""
HCMC land/house listing scraper — nhatot.com (gateway.chotot.com)

Fetches all for-sale property listings in Ho Chi Minh City, paginated by
district to avoid the 10k result cap. Stores to SQLite.

Categories:
  1040 = dat nen (land plots) for sale
  1020 = nha rieng / biet thu (houses/villas) for sale
"""

import sqlite3
import time
import json
import logging
import sys
from datetime import datetime
from pathlib import Path

import requests

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
log = logging.getLogger(__name__)

# ── config ────────────────────────────────────────────────────────────────────

API_URL = "https://gateway.chotot.com/v1/public/ad-listing"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
    "Referer": "https://www.nhatot.com/",
}

PAGE_SIZE = 50     # API hard-caps at 50 regardless of limit param
DELAY = 0.8        # seconds between requests

# HCMC region = 13000; district codes discovered from live data + known gaps
HCMC_DISTRICTS = {
    13094: "Quận 1",
    13095: "Quận 2 (cũ)",  # now part of Thủ Đức
    13096: "Quận 3",
    13097: "Quận 5",
    13098: "Quận 9 (cũ)",  # now part of Thủ Đức
    13099: "Quận 4",
    13100: "Quận Thủ Đức (cũ)",  # now part of Thủ Đức
    13101: "Quận 6",
    13102: "Quận 7",
    13103: "Quận 8",
    13104: "Huyện Cần Giờ",
    13105: "Quận 10",
    13106: "Quận 11",
    13107: "Quận 12",
    13108: "Quận Bình Tân",
    13109: "Quận Bình Thạnh",
    13110: "Quận Gò Vấp",
    13111: "Quận Phú Nhuận",
    13112: "Quận Tân Bình",
    13113: "Quận Tân Phú",
    13114: "Huyện Bình Chánh",
    13115: "Huyện Nhà Bè",
    13116: "Huyện Củ Chi",
    13117: "Huyện Hóc Môn",
    13119: "Thành phố Thủ Đức",
}

CATEGORIES = {
    1040: "dat_nen",
    1020: "nha_rieng",
}

DB_PATH = Path(__file__).parent / "listings.db"

# ── database ──────────────────────────────────────────────────────────────────

def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS listings (
            ad_id           INTEGER PRIMARY KEY,
            category        INTEGER,
            category_label  TEXT,
            district_code   INTEGER,
            district_name   TEXT,
            ward_code       INTEGER,
            ward_name       TEXT,
            street_name     TEXT,
            price_vnd       INTEGER,
            price_m2_million REAL,
            area_m2         REAL,
            latitude        REAL,
            longitude       REAL,
            subject         TEXT,
            list_time       INTEGER,
            scraped_at      TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_district ON listings (district_code);
        CREATE INDEX IF NOT EXISTS idx_ward     ON listings (ward_code);
        CREATE INDEX IF NOT EXISTS idx_cat      ON listings (category);
    """)
    conn.commit()


def upsert_ads(conn: sqlite3.Connection, ads: list[dict], category: int, label: str) -> int:
    scraped_at = datetime.utcnow().isoformat()
    rows = []
    for ad in ads:
        rows.append((
            ad.get("ad_id") or ad.get("list_id"),
            category,
            label,
            ad.get("area_v2"),
            ad.get("area_name"),
            ad.get("ward"),
            ad.get("ward_name"),
            ad.get("street_name"),
            ad.get("price"),
            ad.get("price_million_per_m2"),
            ad.get("size"),
            ad.get("latitude"),
            ad.get("longitude"),
            ad.get("subject", "")[:200],
            ad.get("list_time"),
            scraped_at,
        ))
    conn.executemany("""
        INSERT OR REPLACE INTO listings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    """, rows)
    conn.commit()
    return len(rows)


# ── API calls ─────────────────────────────────────────────────────────────────

def fetch_page(session: requests.Session, params: dict) -> dict:
    for attempt in range(3):
        try:
            r = session.get(API_URL, params=params, headers=HEADERS, timeout=15)
            r.raise_for_status()
            return r.json()
        except Exception as e:
            log.warning(f"attempt {attempt+1} failed: {e}")
            time.sleep(3 * (attempt + 1))
    return {"ads": [], "total": 0}


def discover_wards(session: requests.Session, conn: sqlite3.Connection) -> dict[int, tuple[int, str, str]]:
    """
    Build a map of ward_code → (district_code, district_name, ward_name).

    Strategy: sample the first page of each district × category combo to
    collect ward codes, then add any already stored in the DB.
    The ward filter is the only one that avoids the API's 50-result cap.
    """
    wards: dict[int, tuple[int, str, str]] = {}

    # Seed from existing DB rows
    for row in conn.execute("SELECT DISTINCT ward_code, district_code, district_name, ward_name FROM listings WHERE ward_code IS NOT NULL"):
        wards[row[0]] = (row[1], row[2], row[3])

    # Sample one page per district × broader category to catch new wards
    for dist_code, dist_name in HCMC_DISTRICTS.items():
        params = {"area_v2": dist_code, "cg": 1000, "limit": PAGE_SIZE, "page": 1}
        data = fetch_page(session, params)
        for ad in data.get("ads", []):
            wc = ad.get("ward")
            if wc and wc not in wards:
                wards[wc] = (ad.get("area_v2"), ad.get("area_name"), ad.get("ward_name"))
        time.sleep(DELAY)

    log.info(f"Discovered {len(wards)} unique wards across HCMC")
    return wards


# ── main ──────────────────────────────────────────────────────────────────────

def scrape(categories=None):
    if categories is None:
        categories = CATEGORIES

    conn = sqlite3.connect(DB_PATH)
    init_db(conn)
    session = requests.Session()

    # Step 1: discover all ward codes
    log.info("Discovering ward codes...")
    wards = discover_wards(session, conn)

    total_saved = 0

    # Step 2: for each category × ward, fetch all listings
    for cat_code, cat_label in categories.items():
        log.info(f"\n{'='*60}")
        log.info(f"Category: {cat_code} ({cat_label}) — {len(wards)} wards to query")
        cat_saved = 0

        for i, (ward_code, (dist_code, dist_name, ward_name)) in enumerate(wards.items(), 1):
            data = fetch_page(session, {
                "ward": ward_code, "cg": cat_code,
                "limit": PAGE_SIZE, "page": 1
            })
            ads = data.get("ads", [])
            total = data.get("total", 0)

            if not ads:
                time.sleep(DELAY)
                continue

            # Ward has > 50 listings — slice by price range
            if total > PAGE_SIZE:
                log.info(f"  ward {ward_name} ({dist_name}): {total} listings — price slicing")
                ads = _fetch_by_price_slices(session, ward_code, cat_code, total)

            saved = upsert_ads(conn, ads, cat_code, cat_label)
            cat_saved += saved

            if i % 50 == 0 or total > 0:
                log.info(f"  [{i}/{len(wards)}] {ward_name:<35} {dist_name:<25} → {len(ads)} ads")

            time.sleep(DELAY)

        total_saved += cat_saved
        log.info(f"  Category {cat_label} done: {cat_saved} upserted")

    conn.close()
    log.info(f"\nDone. Total upserted: {total_saved} → {DB_PATH}")
    return total_saved


def _fetch_by_price_slices(session: requests.Session, ward_code: int, cat_code: int, total: int) -> list[dict]:
    """Fetch all listings for a ward by slicing on price when > 50 results."""
    # VND price buckets covering 0 → 200 billion
    breakpoints = [0, 1e9, 2e9, 3e9, 5e9, 8e9, 12e9, 20e9, 50e9, 200e9]
    all_ads: list[dict] = []
    seen: set[int] = set()

    for i in range(len(breakpoints) - 1):
        params = {
            "ward": ward_code, "cg": cat_code,
            "limit": PAGE_SIZE, "page": 1,
            "price_min": int(breakpoints[i]),
            "price_max": int(breakpoints[i + 1]),
        }
        data = fetch_page(session, params)
        for ad in data.get("ads", []):
            aid = ad.get("ad_id")
            if aid and aid not in seen:
                seen.add(aid)
                all_ads.append(ad)
        time.sleep(DELAY)

    return all_ads


if __name__ == "__main__":
    scrape()
