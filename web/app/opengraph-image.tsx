import { ImageResponse } from "next/og"
import { createClient } from "@supabase/supabase-js"

export const runtime = "edge"
export const alt = "Giá Đất TPHCM theo Phường"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default async function Image() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  const { data } = await supabase
    .from("ward_summary")
    .select("ward_name, district_name, avg_pm2, listing_count")
    .eq("category", "dat_nen")
    .order("avg_pm2", { ascending: false })
    .limit(5)

  const top = data ?? []
  const cityAvg = top.length
    ? (top.reduce((s: number, r: { avg_pm2: number }) => s + r.avg_pm2, 0) / top.length).toFixed(1)
    : "—"

  const now = new Date().toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%",
          display: "flex", flexDirection: "column",
          background: "linear-gradient(135deg, #1e3a5f 0%, #0f2340 100%)",
          padding: "60px",
          fontFamily: "system-ui, sans-serif",
          color: "white",
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 48, fontWeight: 800, lineHeight: 1.1 }}>Giá Đất TP.HCM</div>
            <div style={{ fontSize: 22, color: "#94a3b8", marginTop: 8 }}>Theo phường · Cập nhật {now}</div>
          </div>
          <div style={{
            background: "rgba(59,130,246,0.2)", border: "1px solid rgba(59,130,246,0.4)",
            borderRadius: 16, padding: "12px 24px", textAlign: "center",
          }}>
            <div style={{ fontSize: 13, color: "#93c5fd", marginBottom: 4 }}>Trung bình TP</div>
            <div style={{ fontSize: 36, fontWeight: 800, color: "#60a5fa" }}>{cityAvg}</div>
            <div style={{ fontSize: 13, color: "#93c5fd" }}>tr/m²</div>
          </div>
        </div>

        {/* Top wards */}
        <div style={{ marginTop: 48, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 16, color: "#64748b", textTransform: "uppercase", letterSpacing: 2 }}>
            Phường đắt nhất (đất nền)
          </div>
          {top.map((w: { ward_name: string; district_name: string; avg_pm2: number }, i: number) => {
            const maxPm2 = top[0]?.avg_pm2 ?? 1
            const pct = (w.avg_pm2 / maxPm2) * 100
            const colors = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6"]
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div style={{ width: 24, fontSize: 16, color: "#475569", fontWeight: 700 }}>{i + 1}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <span style={{ fontSize: 18, fontWeight: 600 }}>{w.ward_name}</span>
                    <span style={{ fontSize: 18, fontWeight: 700, color: colors[i] }}>{w.avg_pm2} tr/m²</span>
                  </div>
                  <div style={{ height: 6, background: "rgba(255,255,255,0.1)", borderRadius: 3, overflow: "hidden" }}>
                    <div style={{ width: `${pct}%`, height: "100%", background: colors[i], borderRadius: 3 }} />
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Footer */}
        <div style={{ marginTop: "auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 14, color: "#475569" }}>Nguồn: dữ liệu rao vặt bất động sản</div>
          <div style={{ fontSize: 14, color: "#3b82f6", fontWeight: 600 }}>giadatphcm.vercel.app</div>
        </div>
      </div>
    ),
    { ...size }
  )
}
