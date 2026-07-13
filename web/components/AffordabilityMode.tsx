"use client"
import { useState, useMemo } from "react"
import type { WardPrice } from "@/lib/types"
import type { Strings } from "@/lib/i18n"

interface Props {
  wards: WardPrice[]
  onFilter: (maxPm2: number | null) => void
  s: Strings
  lang: "vi" | "en"
}

export default function AffordabilityMode({ wards, onFilter, s, lang }: Props) {
  const [open, setOpen] = useState(false)
  const [budget, setBudget] = useState(5)   // tỷ VND
  const [area, setArea] = useState(50)      // m2

  const maxPm2 = useMemo(() => (budget * 1000) / area, [budget, area])   // tr/m2

  const matchingWards = useMemo(
    () => wards.filter(w => w.avg_pm2 <= maxPm2),
    [wards, maxPm2]
  )

  function apply() {
    onFilter(maxPm2)
  }

  function clear() {
    onFilter(null)
  }

  const vi = lang === "vi"

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className="text-lg">🎯</span>
          <div>
            <p className="text-sm font-semibold text-gray-800">
              {vi ? "Tìm phường phù hợp ngân sách" : "Find wards within budget"}
            </p>
            <p className="text-xs text-gray-400">
              {vi ? "Nhập ngân sách → xem phường nào phù hợp" : "Set budget → see which wards match"}
            </p>
          </div>
        </div>
        <span className={`text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>

      {open && (
        <div className="px-5 pb-5 border-t border-gray-100 pt-4 space-y-5">
          {/* Budget slider */}
          <div>
            <div className="flex justify-between items-baseline mb-2">
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                {vi ? "Ngân sách" : "Budget"}
              </label>
              <span className="text-lg font-bold text-blue-600">{budget} tỷ VND</span>
            </div>
            <input
              type="range" min={0.5} max={50} step={0.5} value={budget}
              onChange={e => setBudget(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
            <div className="flex justify-between text-xs text-gray-400 mt-1">
              <span>0.5 tỷ</span><span>50 tỷ</span>
            </div>
          </div>

          {/* Area input */}
          <div>
            <div className="flex justify-between items-baseline mb-2">
              <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                {vi ? "Diện tích mong muốn" : "Desired area"}
              </label>
              <span className="text-lg font-bold text-gray-700">{area} m²</span>
            </div>
            <input
              type="range" min={20} max={500} step={5} value={area}
              onChange={e => setArea(Number(e.target.value))}
              className="w-full accent-gray-600"
            />
            <div className="flex justify-between text-xs text-gray-400 mt-1">
              <span>20 m²</span><span>500 m²</span>
            </div>
          </div>

          {/* Result */}
          <div className="bg-blue-50 rounded-xl p-4">
            <p className="text-xs text-blue-600 font-semibold mb-1">
              {vi ? "Giá tối đa" : "Max price/m²"}
            </p>
            <p className="text-2xl font-black text-blue-700">
              {maxPm2.toFixed(1)} <span className="text-base font-normal">tr/m²</span>
            </p>
            <p className="text-sm text-blue-600 mt-2">
              {matchingWards.length > 0 ? (
                <>
                  <span className="font-bold">{matchingWards.length}</span>
                  {vi
                    ? ` phường phù hợp — từ ${matchingWards[matchingWards.length-1]?.ward_name} (${matchingWards[matchingWards.length-1]?.avg_pm2} tr) đến ${matchingWards[0]?.ward_name} (${matchingWards[0]?.avg_pm2} tr)`
                    : ` wards match — from ${matchingWards[matchingWards.length-1]?.ward_name} to ${matchingWards[0]?.ward_name}`
                  }
                </>
              ) : (
                vi ? "Không có phường nào phù hợp ngân sách này" : "No wards within this budget"
              )}
            </p>
          </div>

          {/* Top matches preview */}
          {matchingWards.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs text-gray-500 font-medium">
                {vi ? "Phường đắt nhất trong tầm giá:" : "Priciest wards within budget:"}
              </p>
              {matchingWards.slice(0, 5).map(w => (
                <div key={w.ward_code} className="flex items-center justify-between py-1.5 border-b border-gray-50 last:border-0">
                  <div>
                    <span className="text-sm font-medium text-gray-800">{w.ward_name}</span>
                    <span className="text-xs text-gray-400 ml-2">{w.district_name}</span>
                  </div>
                  <span className="text-sm font-bold text-gray-700">{w.avg_pm2} tr/m²</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={apply}
              className="flex-1 bg-blue-600 text-white text-sm font-semibold rounded-xl py-2.5 hover:bg-blue-700 transition-colors"
            >
              {vi ? "Lọc bản đồ & bảng" : "Filter map & table"}
            </button>
            <button
              onClick={clear}
              className="px-4 text-sm text-gray-500 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
            >
              {vi ? "Xoá" : "Clear"}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
