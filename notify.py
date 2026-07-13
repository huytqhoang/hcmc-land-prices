"""
Send weekly scrape status report via Telegram.
Called at the end of GitHub Actions workflow — both on success and failure.

Usage:
  TELEGRAM_BOT_TOKEN=xxx TELEGRAM_CHAT_ID=yyy python notify.py --status success
  TELEGRAM_BOT_TOKEN=xxx TELEGRAM_CHAT_ID=yyy python notify.py --status failure --reason "scrapy.py exited 1"
"""

import os, sys, sqlite3, requests
from datetime import datetime, timezone
from pathlib import Path


def send_telegram(text: str) -> None:
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "")
    chat  = os.environ.get("TELEGRAM_CHAT_ID", "")
    if not token or not chat:
        print("TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set — skipping notification")
        return
    r = requests.post(
        f"https://api.telegram.org/bot{token}/sendMessage",
        json={"chat_id": chat, "text": text, "parse_mode": "HTML",
              "disable_web_page_preview": False},
        timeout=10,
    )
    if r.ok:
        print("Telegram notification sent ✓")
    else:
        print(f"Telegram error: {r.status_code} {r.text}")


def count_from_db(db_path: str, table: str, where: str = "") -> int:
    try:
        conn = sqlite3.connect(db_path)
        sql = f"SELECT COUNT(*) FROM {table}" + (f" WHERE {where}" if where else "")
        n = conn.execute(sql).fetchone()[0]
        conn.close()
        return n
    except Exception:
        return -1


def collect_stats() -> dict:
    re   = count_from_db("listings.db", "listings")
    cars = count_from_db("products.db", "products", "category_label='car'")
    bikes= count_from_db("products.db", "products", "category_label='bike'")
    macs = count_from_db("products.db", "products", "category_label='macbook'")

    re_wards = count_from_db("listings.db", "listings",
                             "ward_code IS NOT NULL GROUP BY ward_code HAVING 1")
    # cheaper: just count distinct wards
    try:
        conn = sqlite3.connect("listings.db")
        re_wards = conn.execute(
            "SELECT COUNT(DISTINCT ward_code) FROM listings WHERE ward_code IS NOT NULL"
        ).fetchone()[0]
        re_regions = conn.execute(
            "SELECT COUNT(DISTINCT region_code) FROM listings WHERE region_code IS NOT NULL"
        ).fetchone()[0]
        conn.close()
    except Exception:
        re_wards = re_regions = -1

    return {
        "re": re, "re_wards": re_wards, "re_regions": re_regions,
        "cars": cars, "bikes": bikes, "macs": macs,
    }


def main():
    status  = "success"
    reason  = ""

    args = sys.argv[1:]
    for i, a in enumerate(args):
        if a == "--status" and i+1 < len(args):
            status = args[i+1]
        if a == "--reason" and i+1 < len(args):
            reason = args[i+1]

    now_vn = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    if status == "success":
        s = collect_stats()

        def fmt(n):
            return f"{n:,}" if n >= 0 else "—"

        re_line   = f"{'✅' if s['re'] > 0 else '⚠️'} <b>Bất động sản</b>: {fmt(s['re'])} tin · {s['re_wards']} phường · {s['re_regions']} tỉnh/thành"
        car_line  = f"{'✅' if s['cars'] > 0 else '⚠️'} <b>Ô tô</b>: {fmt(s['cars'])} tin"
        bike_line = f"{'✅' if s['bikes'] > 0 else '⚠️'} <b>Xe máy</b>: {fmt(s['bikes'])} tin"
        mac_line  = f"{'✅' if s['macs'] > 0 else '⚠️'} <b>MacBook</b>: {fmt(s['macs'])} tin"

        msg = f"""🟢 <b>Cập nhật dữ liệu hàng tuần hoàn tất</b>
🕐 {now_vn}

{re_line}
{car_line}
{bike_line}
{mac_line}

🌐 <a href="https://giadatphcm.vercel.app">giadatphcm.vercel.app</a>"""

    else:
        reason_line = f"\n❗ Lỗi: <code>{reason[:300]}</code>" if reason else ""
        msg = f"""🔴 <b>Cập nhật dữ liệu thất bại</b>
🕐 {now_vn}{reason_line}

👉 Xem chi tiết: <a href="https://github.com/huytqhoang/hcmc-land-prices/actions">GitHub Actions</a>"""

    send_telegram(msg)


if __name__ == "__main__":
    main()
