"use client"
import { useState, useEffect, useCallback, useMemo } from "react"
import dynamic from "next/dynamic"
import type { ApiResponse, Category, Lang, Vertical } from "@/lib/types"
import { strings } from "@/lib/i18n"
import StatCards from "@/components/StatCards"
import DistrictChart from "@/components/DistrictChart"
import WardTable from "@/components/WardTable"
import InsightBanner from "@/components/InsightBanner"
import AffordabilityMode from "@/components/AffordabilityMode"
import ProductView from "@/components/ProductView"

const PriceMap = dynamic(() => import("@/components/PriceMap"), { ssr: false })

const VERTICALS: { id: Vertical; emoji: string; labelVi: string; labelEn: string }[] = [
  { id: "realestate", emoji: "🏠", labelVi: "Bất động sản", labelEn: "Real Estate" },
  { id: "vehicle",    emoji: "🚗", labelVi: "Xe cộ",         labelEn: "Vehicles" },
  { id: "macbook",    emoji: "💻", labelVi: "MacBook",        labelEn: "MacBook" },
]

export default function Home() {
  const [lang, setLang] = useState<Lang>("vi")
  const [vertical, setVertical] = useState<Vertical>("realestate")
  const [category, setCategory] = useState<Category>("dat_nen")
  const [data, setData] = useState<ApiResponse | null>(null)
  const [centroids, setCentroids] = useState<Record<number, { lat: number; lon: number }>>({})
  const [selectedDistrict, setSelectedDistrict] = useState<number | null>(null)
  const [affordMaxPm2, setAffordMaxPm2] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  const s = strings[lang]

  const fetchRE = useCallback(async (cat: Category) => {
    setLoading(true)
    try {
      const [priceRes, centroidRes] = await Promise.all([
        fetch(`/api/ward-prices?category=${cat}`),
        fetch("/api/centroids"),
      ])
      const [priceData, centroidData] = await Promise.all([priceRes.json(), centroidRes.json()])
      setData(priceData)
      setCentroids(centroidData)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (vertical === "realestate") fetchRE(category)
  }, [category, vertical, fetchRE])

  useEffect(() => {
    if (vertical === "realestate") setLoading(true)
  }, [vertical])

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
      {/* Header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-base font-bold text-gray-900 leading-tight">
              {lang === "vi" ? "Giá Thị Trường Việt Nam" : "Vietnam Market Prices"}
            </h1>
            <p className="text-xs text-gray-400">
              {lang === "vi" ? "Cập nhật hàng tuần từ dữ liệu thực tế" : "Updated weekly from live listings"}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Vertical selector */}
            <div className="flex rounded-xl border border-gray-200 overflow-hidden text-sm">
              {VERTICALS.map(v => (
                <button key={v.id}
                  onClick={() => { setVertical(v.id); setSelectedDistrict(null); setAffordMaxPm2(null) }}
                  className={`px-3 py-1.5 font-medium transition-colors flex items-center gap-1.5 ${
                    vertical === v.id ? "bg-gray-900 text-white" : "bg-white text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  <span>{v.emoji}</span>
                  <span className="hidden sm:inline">{lang === "vi" ? v.labelVi : v.labelEn}</span>
                </button>
              ))}
            </div>

            {/* RE category toggle — only shown for real estate */}
            {vertical === "realestate" && (
              <div className="flex rounded-lg border border-gray-200 overflow-hidden text-sm">
                {(["dat_nen", "nha_rieng"] as Category[]).map(cat => (
                  <button key={cat}
                    onClick={() => { setCategory(cat); setSelectedDistrict(null); setAffordMaxPm2(null) }}
                    className={`px-3 py-1.5 font-medium transition-colors ${
                      category === cat ? "bg-blue-600 text-white" : "bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {cat === "dat_nen" ? s.cat_dat_nen : s.cat_nha_rieng}
                  </button>
                ))}
              </div>
            )}

            {/* Lang toggle */}
            <div className="flex rounded-lg border border-gray-200 overflow-hidden text-sm">
              {(["vi", "en"] as Lang[]).map(l => (
                <button key={l}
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

        {/* ── Vehicle / MacBook vertical ── */}
        {(vertical === "vehicle" || vertical === "macbook") && (
          <ProductView vertical={vertical} lang={lang} s={s} />
        )}

        {/* ── Real Estate vertical ── */}
        {vertical === "realestate" && (
          loading ? (
            <div className="flex items-center justify-center py-32">
              <div className="flex flex-col items-center gap-3 text-gray-400">
                <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm">Đang tải dữ liệu...</span>
              </div>
            </div>
          ) : data ? (
            <>
              <InsightBanner data={data} onSelectDistrict={setSelectedDistrict} lang={lang} />
              <StatCards data={data} s={s} />
              <PriceMap
                wards={affordMaxPm2 !== null ? filteredWards : data.wards}
                centroids={centroids}
                selectedDistrict={selectedDistrict}
                onSelectDistrict={setSelectedDistrict}
                s={s}
              />
              <AffordabilityMode wards={data.wards} onFilter={setAffordMaxPm2} s={s} lang={lang} />

              {(selectedDistrict || affordMaxPm2 !== null) && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-gray-500">Đang lọc:</span>
                  {selectedDistrict && (
                    <button onClick={() => setSelectedDistrict(null)}
                      className="text-xs bg-blue-50 text-blue-700 border border-blue-200 rounded-full px-3 py-1 flex items-center gap-1.5">
                      {data.districts.find(d => d.district_code === selectedDistrict)?.district_name}
                      <span className="text-blue-400">×</span>
                    </button>
                  )}
                  {affordMaxPm2 !== null && (
                    <button onClick={() => setAffordMaxPm2(null)}
                      className="text-xs bg-green-50 text-green-700 border border-green-200 rounded-full px-3 py-1 flex items-center gap-1.5">
                      ≤ {affordMaxPm2.toFixed(1)} tr/m² <span className="text-green-400">×</span>
                    </button>
                  )}
                  <button onClick={() => { setSelectedDistrict(null); setAffordMaxPm2(null) }}
                    className="text-xs text-gray-400 underline">Xoá tất cả</button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6">
                <DistrictChart districts={data.districts} selected={selectedDistrict} onSelect={setSelectedDistrict} s={s} />
                <WardTable wards={filteredWards} selectedDistrict={selectedDistrict} s={s} />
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
            <div className="text-center py-32 text-gray-400 text-sm">Không thể tải dữ liệu.</div>
          )
        )}
      </main>
    </div>
  )
}
