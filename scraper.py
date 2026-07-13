"""
Vietnam nationwide land/house listing scraper — nhatot.com (gateway.chotot.com)

Strategy: discover ward codes per region by sampling, then fetch by ward
(the only filter that bypasses the API's 50-result cap).

Categories:
  1040 = dat nen (land plots) for sale
  1020 = nha rieng / biet thu (houses/villas) for sale
"""

import sqlite3
import time
import logging
import sys
from datetime import datetime
from pathlib import Path
from collections import defaultdict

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
    "Origin": "https://www.nhatot.com",
    "Referer": "https://www.nhatot.com/",
}

PAGE_SIZE = 50
DELAY = 1.0

# All confirmed working region codes on nhatot.com (discovered via systematic scan)
# region_v2 → province/city name
REGIONS = {
    2012:  "Đồng Nai",
    2013:  "Đồng Nai",
    2014:  "Tây Ninh",
    3016:  "TP Đà Nẵng",
    3017:  "TP Đà Nẵng",
    5024:  "An Giang",
    5026:  "Vĩnh Long",
    5027:  "TP Cần Thơ",
    5029:  "Đồng Tháp",
    5031:  "An Giang",
    5032:  "Tây Ninh",
    6038:  "Quảng Trị",
    6039:  "Quảng Trị",
    6040:  "TP Huế",
    7043:  "Gia Lai",
    7044:  "Khánh Hòa",
    7045:  "Khánh Hòa",
    8049:  "Hà Tĩnh",
    8050:  "Nghệ An",
    8051:  "Thanh Hóa",
    9053:  "Đắk Lắk",
    9057:  "Lâm Đồng",
    10059: "Thái Nguyên",
    10060: "Bắc Ninh",
    10061: "Cao Bằng",
    10062: "Tuyên Quang",
    10063: "Lạng Sơn",
    10064: "Thái Nguyên",
    10065: "Tuyên Quang",
    10130: "Quảng Ninh",
    11070: "Sơn La",
    12000: "TP Hà Nội",
    13000: "TP Hồ Chí Minh",
}

# HCMC district codes for finer ward discovery
HCMC_DISTRICTS = {
    13094, 13095, 13096, 13097, 13098, 13099, 13100,
    13101, 13102, 13103, 13104, 13105, 13106, 13107,
    13108, 13109, 13110, 13111, 13112, 13113, 13114,
    13115, 13116, 13117, 13119,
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
            ad_id            INTEGER PRIMARY KEY,
            category         INTEGER,
            category_label   TEXT,
            region_code      INTEGER,
            region_name      TEXT,
            district_code    INTEGER,
            district_name    TEXT,
            ward_code        INTEGER,
            ward_name        TEXT,
            street_name      TEXT,
            price_vnd        INTEGER,
            price_m2_million REAL,
            area_m2          REAL,
            latitude         REAL,
            longitude        REAL,
            subject          TEXT,
            list_time        INTEGER,
            scraped_at       TEXT
        );
    """)
    # Migrate: add region columns if they don't exist (old DB compat)
    existing = {r[1] for r in conn.execute("PRAGMA table_info(listings)")}
    for col, typedef in [("region_code", "INTEGER"), ("region_name", "TEXT")]:
        if col not in existing:
            conn.execute(f"ALTER TABLE listings ADD COLUMN {col} {typedef}")
    conn.executescript("""
        CREATE INDEX IF NOT EXISTS idx_region   ON listings (region_code);
        CREATE INDEX IF NOT EXISTS idx_district ON listings (district_code);
        CREATE INDEX IF NOT EXISTS idx_ward     ON listings (ward_code);
        CREATE INDEX IF NOT EXISTS idx_cat      ON listings (category);
    """)
    conn.commit()


def upsert_ads(conn: sqlite3.Connection, ads: list[dict], category: int,
               label: str, region_code: int, region_name: str) -> int:
    scraped_at = datetime.utcnow().isoformat()
    rows = []
    for ad in ads:
        rows.append((
            ad.get("ad_id") or ad.get("list_id"),
            category,
            label,
            region_code,
            region_name,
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
        INSERT OR REPLACE INTO listings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    """, rows)
    conn.commit()
    return len(rows)


# ── API ───────────────────────────────────────────────────────────────────────

def fetch_page(session: requests.Session, params: dict) -> dict:
    for attempt in range(4):
        try:
            r = session.get(API_URL, params=params, headers=HEADERS, timeout=15)
            if r.status_code == 429 or "error code: 1015" in r.text:
                wait = 60 * (attempt + 1)
                log.warning(f"Rate limited — waiting {wait}s")
                time.sleep(wait)
                continue
            r.raise_for_status()
            return r.json()
        except Exception as e:
            log.warning(f"attempt {attempt+1} failed: {e}")
            time.sleep(5 * (attempt + 1))
    return {"ads": [], "total": 0}


def discover_wards(session: requests.Session, conn: sqlite3.Connection
                   ) -> dict[int, tuple[int, str, str, int, str]]:
    """
    Build ward_code → (district_code, district_name, ward_name, region_code, region_name).
    Seeds from DB, then samples each known region + HCMC districts.
    """
    wards: dict[int, tuple] = {}

    # Seed from existing DB
    for row in conn.execute("""
        SELECT DISTINCT ward_code, district_code, district_name, ward_name,
                        region_code, region_name
        FROM listings WHERE ward_code IS NOT NULL
    """):
        wards[row[0]] = (row[1], row[2], row[3], row[4] or 13000, row[5] or "TP Hồ Chí Minh")

    # Sample each region to discover new wards
    for region_code, region_name in REGIONS.items():
        data = fetch_page(session, {
            "region_v2": region_code, "cg": 1000,
            "limit": PAGE_SIZE, "page": 1
        })
        for ad in data.get("ads", []):
            wc = ad.get("ward")
            if wc and wc not in wards:
                wards[wc] = (
                    ad.get("area_v2"), ad.get("area_name"),
                    ad.get("ward_name"), region_code, region_name,
                )
        time.sleep(DELAY)

    # Extra HCMC district sampling for finer ward coverage
    for dist_code in HCMC_DISTRICTS:
        data = fetch_page(session, {
            "area_v2": dist_code, "cg": 1000,
            "limit": PAGE_SIZE, "page": 1
        })
        for ad in data.get("ads", []):
            wc = ad.get("ward")
            if wc and wc not in wards:
                wards[wc] = (
                    ad.get("area_v2"), ad.get("area_name"),
                    ad.get("ward_name"), 13000, "TP Hồ Chí Minh",
                )
        time.sleep(DELAY)

    log.info(f"Discovered {len(wards)} unique wards across Vietnam")
    return wards


# ── main ──────────────────────────────────────────────────────────────────────

def scrape(categories=None):
    if categories is None:
        categories = CATEGORIES

    conn = sqlite3.connect(DB_PATH)
    init_db(conn)
    session = requests.Session()

    log.info("Step 1 — Discovering wards nationwide...")
    wards = discover_wards(session, conn)

    total_saved = 0

    for cat_code, cat_label in categories.items():
        log.info(f"\n{'='*60}")
        log.info(f"Category: {cat_code} ({cat_label}) — {len(wards)} wards")
        cat_saved = 0

        for i, (ward_code, (dist_code, dist_name, ward_name,
                            region_code, region_name)) in enumerate(wards.items(), 1):
            data = fetch_page(session, {
                "ward": ward_code, "cg": cat_code,
                "limit": PAGE_SIZE, "page": 1
            })
            ads = data.get("ads", [])
            total = data.get("total", 0)

            if not ads:
                time.sleep(DELAY)
                continue

            if total > PAGE_SIZE:
                log.info(f"  ward {ward_name} ({dist_name}): {total} — price slicing")
                ads = _fetch_by_price_slices(session, ward_code, cat_code)

            saved = upsert_ads(conn, ads, cat_code, cat_label, region_code, region_name)
            cat_saved += saved

            if i % 100 == 0:
                log.info(f"  [{i}/{len(wards)}] {region_name} | {dist_name} | {ward_name} → {len(ads)} ads")
            elif total > 0:
                log.info(f"  [{i}/{len(wards)}] {ward_name:<30} {dist_name:<25} → {len(ads)} ads")

            time.sleep(DELAY)

        total_saved += cat_saved
        log.info(f"Category {cat_label} done: {cat_saved} upserted")

    conn.close()
    log.info(f"\nDone. Total: {total_saved} → {DB_PATH}")
    return total_saved


def _fetch_by_price_slices(session: requests.Session, ward_code: int,
                            cat_code: int) -> list[dict]:
    breakpoints = [0, 5e8, 1e9, 2e9, 3e9, 5e9, 8e9, 12e9, 20e9, 50e9, 500e9]
    all_ads: list[dict] = []
    seen: set[int] = set()
    for i in range(len(breakpoints) - 1):
        data = fetch_page(session, {
            "ward": ward_code, "cg": cat_code, "limit": PAGE_SIZE, "page": 1,
            "price_min": int(breakpoints[i]),
            "price_max": int(breakpoints[i + 1]),
        })
        for ad in data.get("ads", []):
            aid = ad.get("ad_id")
            if aid and aid not in seen:
                seen.add(aid)
                all_ads.append(ad)
        time.sleep(DELAY)
    return all_ads


if __name__ == "__main__":
    scrape()
