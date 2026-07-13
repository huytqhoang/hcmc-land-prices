"use client"
import { useEffect, useRef } from "react"
import type { WardPrice } from "@/lib/types"
import type { Strings } from "@/lib/i18n"

interface WardWithCoords extends WardPrice {
  lat: number
  lon: number
}

interface Props {
  wards: WardPrice[]
  centroids: Record<number, { lat: number; lon: number }>
  selectedDistrict: number | null
  onSelectDistrict: (code: number | null) => void
  s: Strings
}

function priceColor(pm2: number, max: number): string {
  const pct = Math.min(pm2 / max, 1)
  if (pct > 0.75) return "#dc2626"   // red
  if (pct > 0.50) return "#ea580c"   // orange
  if (pct > 0.30) return "#ca8a04"   // yellow
  if (pct > 0.15) return "#16a34a"   // green
  return "#2563eb"                    // blue (cheapest)
}

export default function PriceMap({ wards, centroids, selectedDistrict, onSelectDistrict, s }: Props) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<unknown>(null)

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return

    // Dynamically import Leaflet to avoid SSR issues
    import("leaflet").then((L) => {
      if (!mapRef.current || mapInstanceRef.current) return

      // Fix default marker icons
      // @ts-expect-error leaflet icon workaround
      delete L.Icon.Default.prototype._getIconUrl
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      })

      const map = L.map(mapRef.current!, {
        center: [10.762, 106.66],
        zoom: 11,
        zoomControl: true,
      })

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map)

      mapInstanceRef.current = map

      const maxPrice = Math.max(...wards.map(w => w.avg_pm2))

      // Group wards by district for district circle markers
      const districtMap = new Map<number, { lat: number[]; lon: number[]; avg_pm2: number[]; name: string; district_code: number }>()

      for (const w of wards) {
        const c = centroids[w.ward_code]
        if (!c) continue
        const existing = districtMap.get(w.district_code)
        if (!existing) {
          districtMap.set(w.district_code, {
            lat: [c.lat], lon: [c.lon],
            avg_pm2: [w.avg_pm2],
            name: w.district_name,
            district_code: w.district_code,
          })
        } else {
          existing.lat.push(c.lat)
          existing.lon.push(c.lon)
          existing.avg_pm2.push(w.avg_pm2)
        }
      }

      // Also draw individual ward circles
      for (const w of wards) {
        const c = centroids[w.ward_code]
        if (!c) continue
        const color = priceColor(w.avg_pm2, maxPrice)
        const circle = L.circleMarker([c.lat, c.lon], {
          radius: Math.max(5, Math.min(12, w.listing_count / 3)),
          fillColor: color,
          color: "#fff",
          weight: 1,
          opacity: 0.8,
          fillOpacity: 0.75,
        })
        circle.bindTooltip(
          `<strong>${w.ward_name}</strong><br/>${w.district_name}<br/>${w.avg_pm2} tr/m² · ${w.listing_count} tin`,
          { direction: "top", className: "text-xs" }
        )
        circle.on("click", () => {
          onSelectDistrict(w.district_code)
        })
        circle.addTo(map)
      }
    })

    return () => {
      if (mapInstanceRef.current) {
        ;(mapInstanceRef.current as { remove(): void }).remove()
        mapInstanceRef.current = null
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-sm font-semibold text-gray-700">{s.map_title}</h2>
        <span className="text-xs text-gray-400">{s.map_click}</span>
      </div>
      <div ref={mapRef} style={{ height: 420 }} />
      {/* Legend */}
      <div className="px-5 py-3 border-t border-gray-100 flex items-center gap-3 flex-wrap text-xs text-gray-500">
        <span className="font-medium">Giá tr/m²:</span>
        {[
          { color: "#2563eb", label: "< 15" },
          { color: "#16a34a", label: "15–30" },
          { color: "#ca8a04", label: "30–80" },
          { color: "#ea580c", label: "80–150" },
          { color: "#dc2626", label: "> 150" },
        ].map(({ color, label }) => (
          <span key={label} className="flex items-center gap-1">
            <span style={{ background: color }} className="inline-block w-3 h-3 rounded-full" />
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}
