"use client"
import { useState, useMemo } from "react"
import type { WardPrice } from "@/lib/types"
import type { Strings } from "@/lib/i18n"

type SortKey = "avg_pm2" | "median_pm2" | "listing_count" | "min_pm2" | "max_pm2"

interface Props {
  wards: WardPrice[]
  selectedDistrict: number | null
  s: Strings
}

function PriceBadge({ value, max }: { value: number; max: number }) {
  const pct = Math.min(value / max, 1)
  const bg = pct > 0.7 ? "bg-red-100 text-red-700"
    : pct > 0.4 ? "bg-orange-100 text-orange-700"
    : pct > 0.2 ? "bg-yellow-100 text-yellow-700"
    : "bg-green-100 text-green-700"
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${bg}`}>
      {value.toFixed(1)}
    </span>
  )
}

export default function WardTable({ wards, selectedDistrict, s }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("avg_pm2")
  const [sortAsc, setSortAsc] = useState(false)
  const [page, setPage] = useState(0)
  const PAGE = 50

  const filtered = useMemo(
    () => selectedDistrict ? wards.filter(w => w.district_code === selectedDistrict) : wards,
    [wards, selectedDistrict]
  )

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey]
      return sortAsc ? diff : -diff
    })
  }, [filtered, sortKey, sortAsc])

  const maxPrice = useMemo(() => Math.max(...wards.map(w => w.avg_pm2)), [wards])
  const pageData = sorted.slice(page * PAGE, (page + 1) * PAGE)
  const totalPages = Math.ceil(sorted.length / PAGE)

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortAsc(v => !v)
    else { setSortKey(key); setSortAsc(false) }
    setPage(0)
  }

  function SortTh({ label, k }: { label: string; k: SortKey }) {
    const active = sortKey === k
    return (
      <th
        className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide cursor-pointer select-none hover:text-gray-800 whitespace-nowrap"
        onClick={() => toggleSort(k)}
      >
        {label}{active ? (sortAsc ? " ↑" : " ↓") : ""}
      </th>
    )
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-sm font-semibold text-gray-700">{s.table_title}</h2>
        <span className="text-xs text-gray-400">{sorted.length} phường</span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-6">#</th>
              <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{s.col_ward}</th>
              <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide hidden sm:table-cell">{s.col_district}</th>
              <SortTh label={s.col_avg} k="avg_pm2" />
              <SortTh label={s.col_median} k="median_pm2" />
              <SortTh label={s.col_count} k="listing_count" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {pageData.map((w, i) => (
              <tr key={`${w.ward_code}-${w.category}`} className="hover:bg-gray-50 transition-colors">
                <td className="px-3 py-2.5 text-xs text-gray-400 tabular-nums">{page * PAGE + i + 1}</td>
                <td className="px-3 py-2.5 font-medium text-gray-800 max-w-[140px] truncate">{w.ward_name}</td>
                <td className="px-3 py-2.5 text-gray-500 text-xs hidden sm:table-cell">{w.district_name}</td>
                <td className="px-3 py-2.5">
                  <PriceBadge value={w.avg_pm2} max={maxPrice} />
                </td>
                <td className="px-3 py-2.5 text-gray-600 tabular-nums text-xs">{w.median_pm2.toFixed(1)}</td>
                <td className="px-3 py-2.5 text-gray-400 tabular-nums text-xs">{w.listing_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <button
            onClick={() => setPage(p => Math.max(0, p - 1))}
            disabled={page === 0}
            className="px-3 py-1 rounded-lg border border-gray-200 disabled:opacity-30 hover:bg-gray-50"
          >
            ← Trước
          </button>
          <span>{page + 1} / {totalPages}</span>
          <button
            onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
            disabled={page === totalPages - 1}
            className="px-3 py-1 rounded-lg border border-gray-200 disabled:opacity-30 hover:bg-gray-50"
          >
            Sau →
          </button>
        </div>
      )}
    </div>
  )
}
