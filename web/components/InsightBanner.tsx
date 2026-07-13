"use client"
import { useMemo } from "react"
import type { ApiResponse } from "@/lib/types"

interface Props {
  data: ApiResponse
  onSelectDistrict: (code: number | null) => void
  lang: "vi" | "en"
}

interface Insight {
  emoji: string
  title_vi: string
  title_en: string
  stat: string
  desc_vi: string
  desc_en: string
  color: string
  districtCode?: number
}

export default function InsightBanner({ data, onSelectDistrict, lang }: Props) {
  const insights = useMemo((): Insight[] => {
    const wards = data.wards.filter(w => w.avg_pm2 > 0)
    if (!wards.length) return []

    const top = wards[0]
    const bottom = wards[wards.length - 1]
    const spread = top && bottom ? Math.round(top.avg_pm2 / bottom.avg_pm2) : 0

    // Thủ Đức split — old Q2 wards (Thảo Điền, An Phú) vs rest
    const thuDucWards = wards.filter(w => w.district_code === 13119)
    const oldQ2 = thuDucWards.filter(w => w.ward_name.includes("Quận 2"))
    const oldQ9 = thuDucWards.filter(w => w.ward_name.includes("Quận 9"))
    const avgOldQ2 = oldQ2.length ? Math.round(oldQ2.reduce((s, w) => s + w.avg_pm2, 0) / oldQ2.length) : 0
    const avgOldQ9 = oldQ9.length ? Math.round(oldQ9.reduce((s, w) => s + w.avg_pm2, 0) / oldQ9.length) : 0

    // Inner ring supply drought
    const innerCodes = [13094, 13096, 13097, 13099, 13105, 13106]
    const innerCount = wards.filter(w => innerCodes.includes(w.district_code)).reduce((s, w) => s + w.listing_count, 0)

    // Outer ring activity — Củ Chi
    const cucChi = wards.filter(w => w.district_code === 13116)
    const cucChiCount = cucChi.reduce((s, w) => s + w.listing_count, 0)

    // Income context — median HCMC salary ~15M/month, 50m2 in top ward
    const yearsIncome = top ? Math.round((top.avg_pm2 * 1_000_000 * 50) / (15_000_000 * 12)) : 0

    return [
      {
        emoji: "📐",
        title_vi: "Khoảng cách 1 thành phố",
        title_en: "One city, 29 prices",
        stat: `${spread}x`,
        desc_vi: `${top?.ward_name} (${Math.round(top?.avg_pm2)} tr) đắt gấp ${spread} lần ${bottom?.ward_name} (${Math.round(bottom?.avg_pm2)} tr/m²)`,
        desc_en: `${top?.ward_name} (${Math.round(top?.avg_pm2)}M) is ${spread}x pricier than ${bottom?.ward_name} (${Math.round(bottom?.avg_pm2)}M/m²)`,
        color: "from-red-500 to-orange-500",
      },
      {
        emoji: "✂️",
        title_vi: "Thủ Đức bị chia đôi",
        title_en: "Thủ Đức split",
        stat: `${avgOldQ2} vs ${avgOldQ9}`,
        desc_vi: `Cùng 1 quận hành chính — phường cũ Q2 trung bình ${avgOldQ2} tr/m², phường cũ Q9 chỉ ${avgOldQ9} tr/m²`,
        desc_en: `Same district, different worlds — old Q2 wards avg ${avgOldQ2}M/m², old Q9 wards avg ${avgOldQ9}M/m²`,
        color: "from-blue-500 to-indigo-500",
        districtCode: 13119,
      },
      {
        emoji: "🏚️",
        title_vi: "Trung tâm hết đất",
        title_en: "Inner ring: no supply",
        stat: `${innerCount} tin`,
        desc_vi: `Q1+Q3+Q4+Q5+Q10+Q11 cộng lại chỉ có ${innerCount} tin rao bán đất — thị trường tham chiếu, không giao dịch`,
        desc_en: `${innerCount} land listings across all inner districts combined — price discovery is impossible here`,
        color: "from-gray-500 to-gray-700",
      },
      {
        emoji: "🔥",
        title_vi: "Vùng ven đang sôi",
        title_en: "Fringe is hot",
        stat: `${cucChiCount} tin`,
        desc_vi: `Củ Chi có ${cucChiCount} tin rao bán đất — nhiều nhất thành phố. Giá 7.5 tr/m² nhưng biên độ dao động tới 54x`,
        desc_en: `Củ Chi has ${cucChiCount} land listings — most in the city. Avg 7.5M/m² but a 54x internal price range signals active speculation`,
        color: "from-orange-500 to-yellow-500",
        districtCode: 13116,
      },
      {
        emoji: "💸",
        title_vi: "Bao nhiêu năm lương?",
        title_en: "How many years?",
        stat: `${yearsIncome} năm`,
        desc_vi: `Mua 50m² đất ở ${top?.ward_name} = ${yearsIncome} năm lương trung bình TPHCM (15 triệu/tháng)`,
        desc_en: `Buying 50m² in ${top?.ward_name} costs ${yearsIncome} years of average HCMC salary (15M/month)`,
        color: "from-purple-500 to-pink-500",
      },
    ]
  }, [data])

  if (!insights.length) return null

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest px-1">
        {lang === "vi" ? "5 điều cần biết" : "5 things to know"}
      </p>
      <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-hide">
        {insights.map((ins, i) => (
          <button
            key={i}
            onClick={() => ins.districtCode ? onSelectDistrict(ins.districtCode) : onSelectDistrict(null)}
            className={`
              snap-start flex-shrink-0 w-72 rounded-2xl bg-gradient-to-br ${ins.color}
              p-4 text-left text-white shadow-md hover:shadow-lg transition-shadow
              active:scale-95 transition-transform cursor-pointer
            `}
          >
            <div className="flex items-start justify-between mb-2">
              <span className="text-2xl">{ins.emoji}</span>
              <span className="text-2xl font-black tabular-nums opacity-90">{ins.stat}</span>
            </div>
            <p className="font-bold text-sm leading-tight mb-1">
              {lang === "vi" ? ins.title_vi : ins.title_en}
            </p>
            <p className="text-xs opacity-80 leading-relaxed line-clamp-3">
              {lang === "vi" ? ins.desc_vi : ins.desc_en}
            </p>
            {ins.districtCode && (
              <p className="text-xs mt-2 opacity-70 underline underline-offset-2">
                {lang === "vi" ? "Nhấn để lọc →" : "Tap to filter →"}
              </p>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
