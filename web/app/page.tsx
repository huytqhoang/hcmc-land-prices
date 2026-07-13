"use client"
import { useState, useEffect, useCallback, useMemo } from "react"
import dynamic from "next/dynamic"
import type { ApiResponse, Category, Lang } from "@/lib/types"
import { strings } from "@/lib/i18n"
import StatCards from "@/components/StatCards"
import DistrictChart from "@/components/DistrictChart"
import WardTable from "@/components/WardTable"
import InsightBanner from "@/components/InsightBanner"
import AffordabilityMode from "@/components/AffordabilityMode"

const PriceMap = dynamic(() => import("@/components/PriceMap"), { ssr: false })

export default function Home() {
  const [lang, setLang] = useState<Lang>("vi")
  const [category, setCategory] = useState<Category>("dat_nen")
  const [data, setData] = useState<ApiResponse | null>(null)
  const [centroids, setCentroids] = useState<Record<number, { lat: number; lon: number }>>({})
  const [selectedDistrict, setSelectedDistrict] = useState<number | null>(null)
  const [affordMaxPm2, setAffordMaxPm2] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  const s = strings[lang]

  const fetchData = useCallback(async (cat: Category) => {
    setLoading(true)
    try {
      const [priceRes, centroidRes] = await Promise.all([
        fetch(`/api/ward-prices?category=${cat}`),
        fetch("/api/centroids"),
      ])
      const [priceData, centroidData] = await Promise.all([
        priceRes.json(),
        centroidRes.json(),
      ])
      setData(priceData)
      setCentroids(centroidData)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData(category)
    setSelectedDistrict(null)
    setAffordMaxPm2(null)
  }, [category, fetchData])

  // Apply affordability filter on top of district filter
  const filteredWards = useMemo(() => {
    if (!data) return []
    let w = data.wards
    if (affordMaxPm2 !== null) w = w.filter(x => x.avg_pm2 <= affordMaxPm2)
    return w
  }, [data, affordMaxPm2])

  const updatedDate = data?.updated_at
    ? new Date(data.updated_at).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-GB", {
        day: "2-digit", month: "2-digit", year: "numeric",
      })
    : null

  return (
    <div className="min-h-screen">
      {/* Sticky header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-lg font-bold text-gray-900 leading-tight">{s.hero_title}</h1>
            <p className="text-xs text-gray-400">{s.hero_subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-gray-200 overflow-hidden text-sm">
              {(["dat_nen", "nha_rieng"] as Category[]).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 font-medium transition-colors ${
                    category === cat ? "bg-blue-600 text-white" : "bg-white text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {cat === "dat_nen" ? s.cat_dat_nen : s.cat_nha_rieng}
                </button>
              ))}
            </div>
            <div className="flex rounded-lg border border-gray-200 overflow-hidden text-sm">
              {(["vi", "en"] as Lang[]).map((l) => (
                <button
                  key={l}
                  onClick={() => setLang(l)}
                  className={`px-3 py-1.5 font-medium transition-colors ${
                    lang === l ? "bg-gray-800 text-white" : "bg-white text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {loading ? (
          <div className="flex items-center justify-center py-32">
            <div className="flex flex-col items-center gap-3 text-gray-400">
              <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
              <span className="text-sm">Đang tải dữ liệu...</span>
            </div>
          </div>
        ) : data ? (
          <>
            {/* Insight story cards */}
            <InsightBanner data={data} onSelectDistrict={setSelectedDistrict} lang={lang} />

            {/* Stat summary */}
            <StatCards data={data} s={s} />

            {/* Map */}
            <PriceMap
              wards={affordMaxPm2 !== null ? filteredWards : data.wards}
              centroids={centroids}
              selectedDistrict={selectedDistrict}
              onSelectDistrict={setSelectedDistrict}
              s={s}
            />

            {/* Affordability tool */}
            <AffordabilityMode
              wards={data.wards}
              onFilter={setAffordMaxPm2}
              s={s}
              lang={lang}
            />

            {/* Active filters notice */}
            {(selectedDistrict || affordMaxPm2 !== null) && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-gray-500">Đang lọc:</span>
                {selectedDistrict && (
                  <button
                    onClick={() => setSelectedDistrict(null)}
                    className="text-xs bg-blue-50 text-blue-700 border border-blue-200 rounded-full px-3 py-1 flex items-center gap-1.5"
                  >
                    {data.districts.find(d => d.district_code === selectedDistrict)?.district_name}
                    <span className="text-blue-400">×</span>
                  </button>
                )}
                {affordMaxPm2 !== null && (
                  <button
                    onClick={() => setAffordMaxPm2(null)}
                    className="text-xs bg-green-50 text-green-700 border border-green-200 rounded-full px-3 py-1 flex items-center gap-1.5"
                  >
                    ≤ {affordMaxPm2.toFixed(1)} tr/m²
                    <span className="text-green-400">×</span>
                  </button>
                )}
                <button
                  onClick={() => { setSelectedDistrict(null); setAffordMaxPm2(null) }}
                  className="text-xs text-gray-400 underline"
                >
                  Xoá tất cả
                </button>
              </div>
            )}

            {/* District chart + Ward table */}
            <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6">
              <DistrictChart
                districts={data.districts}
                selected={selectedDistrict}
                onSelect={setSelectedDistrict}
                s={s}
              />
              <WardTable
                wards={filteredWards}
                selectedDistrict={selectedDistrict}
                s={s}
              />
            </div>

            <footer className="border-t border-gray-100 pt-4 pb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-gray-400">
              <div>
                <p className="font-medium text-gray-500">{s.sources}</p>
                <p>{s.sources_note}</p>
              </div>
              <div className="text-right">
                <p>{s.footer}</p>
                {updatedDate && <p>{s.last_updated}: {updatedDate}</p>}
              </div>
            </footer>
          </>
        ) : (
          <div className="flex items-center justify-center py-32 text-gray-400 text-sm">
            Không thể tải dữ liệu. Vui lòng thử lại.
          </div>
        )}
      </main>
    </div>
  )
}
