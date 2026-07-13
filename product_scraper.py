"""
Product scraper — nhatot.com (gateway.chotot.com)
Scrapes cars, bikes, and MacBooks by ward across all known regions.

Categories:
  2010 = xe ô tô (cars)
  2020 = xe máy (motorbikes)
  5030 = laptop (MacBooks filtered by pc_brand=3)
"""

import sqlite3, time, logging, sys, re
from datetime import datetime
from pathlib import Path
import requests

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
log = logging.getLogger(__name__)

API_URL = "https://gateway.chotot.com/v1/public/ad-listing"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
    "Accept": "application/json",
    "Origin": "https://www.nhatot.com",
    "Referer": "https://www.nhatot.com/",
}

PAGE_SIZE = 50
DELAY = 1.0

REGIONS = {
    2012: "Đồng Nai", 2013: "Đồng Nai", 2014: "Tây Ninh",
    3016: "TP Đà Nẵng", 3017: "TP Đà Nẵng",
    5024: "An Giang", 5026: "Vĩnh Long", 5027: "TP Cần Thơ",
    5029: "Đồng Tháp", 5031: "An Giang", 5032: "Tây Ninh",
    6038: "Quảng Trị", 6039: "Quảng Trị", 6040: "TP Huế",
    7043: "Gia Lai", 7044: "Khánh Hòa", 7045: "Khánh Hòa",
    8049: "Hà Tĩnh", 8050: "Nghệ An", 8051: "Thanh Hóa",
    9053: "Đắk Lắk", 9057: "Lâm Đồng",
    10059: "Thái Nguyên", 10060: "Bắc Ninh", 10062: "Tuyên Quang",
    10063: "Lạng Sơn", 10064: "Thái Nguyên", 10130: "Quảng Ninh",
    11070: "Sơn La", 12000: "TP Hà Nội", 13000: "TP Hồ Chí Minh",
}

HCMC_DISTRICTS = {
    13094, 13095, 13096, 13097, 13098, 13099, 13100,
    13101, 13102, 13103, 13104, 13105, 13106, 13107,
    13108, 13109, 13110, 13111, 13112, 13113, 13114,
    13115, 13116, 13117, 13119,
}

CATEGORIES = {
    2010: "car",
    2020: "bike",
    5030: "macbook",  # filtered to pc_brand=3 (Apple) only
}

DB_PATH = Path(__file__).parent / "products.db"

# Bike brand code → name (sampled from API)
BIKE_BRANDS = {
    1: "Honda", 2: "Yamaha", 3: "Suzuki", 4: "Kawasaki",
    5: "SYM", 6: "Piaggio", 7: "Kymco", 8: "Peugeot",
    9: "Vespa", 10: "BMW", 11: "Ducati", 12: "Harley-Davidson",
    17: "Lifan", 32: "Yadea", 44: "VinFast", 45: "Xmen",
    54: "Benelli", 99: "Other",
}

# MacBook model extraction
MACBOOK_RE = re.compile(
    r'macbook\s*(air|pro|mini|max)?\s*(m[1-9]|intel|i\d)',
    re.IGNORECASE
)
RAM_RE = re.compile(r'\b(\d+)\s*gb\b', re.IGNORECASE)


def extract_macbook_model(subject: str) -> str | None:
    """Extract normalized MacBook model from listing subject."""
    s = subject.lower()
    if "macbook" not in s:
        return None
    m = MACBOOK_RE.search(s)
    if not m:
        return "MacBook (other)"
    variant = (m.group(1) or "").title() or ""
    chip = m.group(2).upper()
    ram_m = RAM_RE.search(subject)
    ram = f" {ram_m.group(1)}GB" if ram_m else ""
    return f"MacBook {variant} {chip}{ram}".strip()


def extract_bike_brand(ad: dict) -> str:
    code = ad.get("motorbikebrand")
    if code and code in BIKE_BRANDS:
        return BIKE_BRANDS[code]
    # Fallback: scan subject
    subj = ad.get("subject", "")
    for brand in ["Honda", "Yamaha", "Suzuki", "SYM", "Piaggio", "Kawasaki",
                  "Kymco", "VinFast", "Vespa", "Benelli", "Yadea"]:
        if brand.lower() in subj.lower():
            return brand
    return "Other"


def extract_bike_model(ad: dict) -> str:
    subj = ad.get("subject", "")
    # Remove brand name and year, keep core model
    for brand in ["Honda", "Yamaha", "Suzuki", "SYM", "Piaggio", "Kawasaki", "Kymco"]:
        subj = re.sub(brand, "", subj, flags=re.IGNORECASE)
    # Extract model (first 2 words after cleanup)
    words = subj.strip().split()
    return " ".join(words[:2]) if words else "Unknown"


# ── database ──────────────────────────────────────────────────────────────────

def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS products (
            ad_id           INTEGER PRIMARY KEY,
            category        INTEGER,
            category_label  TEXT,
            region_code     INTEGER,
            region_name     TEXT,
            district_code   INTEGER,
            district_name   TEXT,
            ward_code       INTEGER,
            ward_name       TEXT,
            price           INTEGER,
            brand           TEXT,
            model           TEXT,
            model_year      INTEGER,
            mileage_km      INTEGER,
            normalized_model TEXT,
            subject         TEXT,
            list_time       INTEGER,
            scraped_at      TEXT
        );
        CREATE INDEX IF NOT EXISTS pidx_cat      ON products (category);
        CREATE INDEX IF NOT EXISTS pidx_brand    ON products (brand);
        CREATE INDEX IF NOT EXISTS pidx_model    ON products (normalized_model);
        CREATE INDEX IF NOT EXISTS pidx_ward     ON products (ward_code);
        CREATE INDEX IF NOT EXISTS pidx_region   ON products (region_code);
    """)
    conn.commit()


def upsert(conn: sqlite3.Connection, ads: list[dict], cat: int,
           label: str, region_code: int, region_name: str) -> int:
    scraped_at = datetime.utcnow().isoformat()
    rows = []
    for ad in ads:
        price = ad.get("price", 0)
        if not price or price < 100_000:   # skip suspiciously low
            continue

        if label == "car":
            brand = ad.get("carbrand_name", "Unknown")
            model = ad.get("carmodel_name", "Unknown")
            normalized = f"{brand} {model}".strip()
            year = ad.get("mfdate")
            mileage = ad.get("mileage_v2")
        elif label == "bike":
            brand = extract_bike_brand(ad)
            model = extract_bike_model(ad)
            normalized = f"{brand} {model}".strip()
            year = ad.get("regdate")
            mileage = ad.get("mileage_v2")
        else:  # macbook
            nm = extract_macbook_model(ad.get("subject", ""))
            if not nm:
                continue  # skip non-MacBook laptops
            brand = "Apple"
            model = nm
            normalized = nm
            year = None
            mileage = None

        rows.append((
            ad.get("ad_id") or ad.get("list_id"),
            cat, label,
            region_code, region_name,
            ad.get("area_v2"), ad.get("area_name"),
            ad.get("ward"), ad.get("ward_name"),
            price, brand, model, year, mileage, normalized,
            ad.get("subject", "")[:200],
            ad.get("list_time"), scraped_at,
        ))

    if rows:
        conn.executemany(
            "INSERT OR REPLACE INTO products VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            rows
        )
        conn.commit()
    return len(rows)


# ── API ───────────────────────────────────────────────────────────────────────

def fetch_page(session: requests.Session, params: dict) -> dict:
    for attempt in range(4):
        try:
            r = session.get(API_URL, params=params, headers=HEADERS, timeout=15)
            if "error code: 1015" in r.text or r.status_code == 429:
                wait = 60 * (attempt + 1)
                log.warning(f"Rate limited — waiting {wait}s")
                time.sleep(wait)
                continue
            r.raise_for_status()
            return r.json()
        except Exception as e:
            log.warning(f"attempt {attempt+1}: {e}")
            time.sleep(5 * (attempt + 1))
    return {"ads": [], "total": 0}


def discover_wards(session: requests.Session, conn: sqlite3.Connection,
                   cat_code: int) -> dict[int, tuple]:
    """Discover ward codes relevant to a category by sampling all regions."""
    wards: dict[int, tuple] = {}

    # Seed from DB
    for row in conn.execute(
        "SELECT DISTINCT ward_code, district_code, district_name, ward_name, region_code, region_name "
        "FROM products WHERE ward_code IS NOT NULL AND category=?", (cat_code,)
    ):
        wards[row[0]] = row[1:]

    # Sample each region
    for rc, rn in REGIONS.items():
        data = fetch_page(session, {"region_v2": rc, "cg": cat_code, "limit": PAGE_SIZE, "page": 1})
        for ad in data.get("ads", []):
            wc = ad.get("ward")
            if wc and wc not in wards:
                wards[wc] = (ad.get("area_v2"), ad.get("area_name"),
                             ad.get("ward_name"), rc, rn)
        time.sleep(DELAY)

    # Extra HCMC districts
    for dc in HCMC_DISTRICTS:
        data = fetch_page(session, {"area_v2": dc, "cg": cat_code, "limit": PAGE_SIZE, "page": 1})
        for ad in data.get("ads", []):
            wc = ad.get("ward")
            if wc and wc not in wards:
                wards[wc] = (ad.get("area_v2"), ad.get("area_name"),
                             ad.get("ward_name"), 13000, "TP Hồ Chí Minh")
        time.sleep(DELAY)

    log.info(f"  Discovered {len(wards)} wards for cg={cat_code}")
    return wards


def fetch_by_price_slices(session: requests.Session, ward_code: int,
                           cat_code: int) -> list[dict]:
    # Vehicles: 0–2B (bikes), 0–5B (cars). MacBooks: 0–200M.
    if cat_code == 5030:
        breakpoints = [0, 5e6, 10e6, 15e6, 20e6, 30e6, 50e6, 200e6]
    elif cat_code == 2020:
        breakpoints = [0, 5e6, 10e6, 20e6, 50e6, 100e6, 500e6]
    else:
        breakpoints = [0, 100e6, 200e6, 300e6, 500e6, 800e6, 1500e6, 5000e6]

    all_ads, seen = [], set()
    for i in range(len(breakpoints) - 1):
        data = fetch_page(session, {
            "ward": ward_code, "cg": cat_code,
            "limit": PAGE_SIZE, "page": 1,
            "price_min": int(breakpoints[i]),
            "price_max": int(breakpoints[i + 1]),
        })
        for ad in data.get("ads", []):
            aid = ad.get("ad_id")
            if aid and aid not in seen:
                seen.add(aid); all_ads.append(ad)
        time.sleep(DELAY)
    return all_ads


# ── main ──────────────────────────────────────────────────────────────────────

def scrape():
    conn = sqlite3.connect(DB_PATH)
    init_db(conn)
    session = requests.Session()
    total_saved = 0

    for cat_code, cat_label in CATEGORIES.items():
        log.info(f"\n{'='*60}")
        log.info(f"Category: {cat_code} ({cat_label})")

        log.info("  Discovering wards...")
        wards = discover_wards(session, conn, cat_code)
        cat_saved = 0

        for i, (ward_code, (dc, dn, wn, rc, rn)) in enumerate(wards.items(), 1):
            data = fetch_page(session, {
                "ward": ward_code, "cg": cat_code,
                "limit": PAGE_SIZE, "page": 1,
            })
            ads = data.get("ads", [])
            total = data.get("total", 0)

            if not ads:
                time.sleep(DELAY); continue

            if total > PAGE_SIZE:
                log.info(f"  [{i}] {wn} ({dn}): {total} → price slicing")
                ads = fetch_by_price_slices(session, ward_code, cat_code)

            saved = upsert(conn, ads, cat_code, cat_label, rc, rn)
            cat_saved += saved

            if i % 100 == 0:
                log.info(f"  [{i}/{len(wards)}] {rn} | {dn} | {wn} → {saved} saved")
            elif saved > 0 and i % 20 == 0:
                log.info(f"  [{i}/{len(wards)}] {wn:<30} {dn:<25} → {saved}")

            time.sleep(DELAY)

        total_saved += cat_saved
        log.info(f"  {cat_label} done: {cat_saved} saved")

    conn.close()
    log.info(f"\nDone. Total: {total_saved} → {DB_PATH}")


if __name__ == "__main__":
    scrape()
