"use client"
import { useState, useEffect, useCallback } from "react"
import dynamic from "next/dynamic"
import type { ProductApiResponse, ProductCategory, ProductWardPrice, Lang } from "@/lib/types"
import type { Strings } from "@/lib/i18n"
import ModelTable from "./ModelTable"

const PriceMap = dynamic(() => import("./PriceMap"), { ssr: false })

interface Props {
  vertical: "vehicle" | "macbook"
  lang: Lang
  s: Strings
}

function fmtPrice(n: number) {
  if (!n) return "—"
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)} tỷ`
  if (n >= 1_000_000) return `${Math.round(n / 1_000_000)} tr`
  return `${Math.round(n / 1000)}k`
}

function wardPriceToWardPrice(w: ProductWardPrice) {
  return {
    ward_code: w.ward_code,
    ward_name: w.ward_name,
    district_code: w.district_code,
    district_name: w.district_name,
    region_code: w.region_code,
    region_name: w.region_name,
    category: w.category as "dat_nen",
    avg_pm2: w.avg_price / 1_000_000,  // convert to millions for PriceMap color scale
    median_pm2: w.median_price / 1_000_000,
    min_pm2: 0,
    max_pm2: 0,
    listing_count: w.listing_count,
    updated_at: "",
  }
}

export default function ProductView({ vertical, lang, s }: Props) {
  const categories: ProductCategory[] = vertical === "vehicle" ? ["car", "bike"] : ["macbook"]
  const [activeCat, setActiveCat] = useState<ProductCategory>(categories[0])
  const [data, setData] = useState<ProductApiResponse | null>(null)
  const [centroids, setCentroids] = useState<Record<number, { lat: number; lon: number }>>({})
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(async (cat: ProductCategory) => {
    setLoading(true)
    try {
      const [pRes, cRes] = await Promise.all([
        fetch(`/api/products?category=${cat}`),
        fetch("/api/centroids"),
      ])
      const [pData, cData] = await Promise.all([pRes.json(), cRes.json()])
      setData(pData)
      setCentroids(cData)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    setActiveCat(categories[0])
  }, [vertical])

  useEffect(() => {
    fetchData(activeCat)
  }, [activeCat, fetchData])

  const catLabel = (c: ProductCategory) => {
    if (c === "car") return s.nav_car
    if (c === "bike") return s.nav_bike
    return s.nav_macbook
  }

  const catEmoji = (c: ProductCategory) => c === "car" ? "🚗" : c === "bike" ? "🛵" : "💻"

  const top = data?.models[0]
  const bottom = data?.models[data.models.length - 1]
  const allPrices = data?.models.map(m => m.avg_price) ?? []
  const cityAvg = allPrices.length ? allPrices.reduce((a, b) => a + b, 0) / allPrices.length : 0
  const sorted = [...allPrices].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const cityMedian = sorted.length ? (sorted.length % 2 === 0 ? (sorted[mid-1]+sorted[mid])/2 : sorted[mid]) : 0

  const mapWards = (data?.wards ?? []).map(wardPriceToWardPrice)

  return (
    <div className="space-y-6">
      {/* Sub-category tabs (car/bike or just macbook) */}
      {categories.length > 1 && (
        <div className="flex gap-2">
          {categories.map(cat => (
            <button key={cat}
              onClick={() => setActiveCat(cat)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                activeCat === cat
                  ? "bg-gray-900 text-white"
                  : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
            >
              {catEmoji(cat)} {catLabel(cat)}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-32">
          <div className="flex flex-col items-center gap-3 text-gray-400">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải...</span>
          </div>
        </div>
      ) : data ? (
        <>
          {/* Stat cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: s.city_avg_price, value: fmtPrice(cityAvg) },
              { label: s.city_median_price, value: fmtPrice(cityMedian) },
              { label: s.most_expensive_model,
                value: fmtPrice(top?.avg_price ?? 0),
                sub: top?.model },
              { label: s.most_affordable_model,
                value: fmtPrice(bottom?.avg_price ?? 0),
                sub: bottom?.model },
            ].map(({ label, value, sub }) => (
              <div key={label} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
                <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">{label}</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
                {sub && <p className="text-xs text-gray-400 truncate mt-0.5">{sub}</p>}
              </div>
            ))}
          </div>

          {/* Map (vehicles only — MacBook geo isn't that interesting) */}
          {activeCat !== "macbook" && mapWards.length > 0 && (
            <PriceMap
              wards={mapWards}
              centroids={centroids}
              selectedDistrict={null}
              onSelectDistrict={() => {}}
              s={s}
            />
          )}

          {/* Model table */}
          <ModelTable
            models={data.models}
            category={activeCat}
            s={s}
            lang={lang}
          />

          <div className="text-xs text-gray-400 text-right">
            {data.total_listings.toLocaleString()} listings · cập nhật {
              data.updated_at ? new Date(data.updated_at).toLocaleDateString("vi-VN") : "—"
            }
          </div>
        </>
      ) : (
        <div className="text-center py-20 text-gray-400">Không có dữ liệu</div>
      )}
    </div>
  )
}
