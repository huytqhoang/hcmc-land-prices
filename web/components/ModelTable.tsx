"use client"
import { useState, useMemo } from "react"
import type { ModelPrice, ProductCategory } from "@/lib/types"
import type { Strings } from "@/lib/i18n"

interface Props {
  models: ModelPrice[]
  category: ProductCategory
  s: Strings
  lang: "vi" | "en"
}

function fmtPrice(n: number, lang: "vi" | "en") {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)} tỷ`
  if (n >= 1_000_000) return `${Math.round(n / 1_000_000)} tr`
  return `${(n / 1000).toFixed(0)}k`
}

function PriceBadge({ value, max, category }: { value: number; max: number; category: ProductCategory }) {
  const pct = Math.min(value / max, 1)
  const bg = category === "macbook"
    ? pct > 0.6 ? "bg-purple-100 text-purple-700"
      : pct > 0.3 ? "bg-blue-100 text-blue-700"
      : "bg-green-100 text-green-700"
    : pct > 0.7 ? "bg-red-100 text-red-700"
      : pct > 0.4 ? "bg-orange-100 text-orange-700"
      : pct > 0.2 ? "bg-yellow-100 text-yellow-700"
      : "bg-green-100 text-green-700"
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${bg}`}>
      {fmtPrice(value, "vi")}
    </span>
  )
}

type SortKey = "avg_price" | "median_price" | "listing_count" | "min_price" | "max_price"

export default function ModelTable({ models, category, s, lang }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("listing_count")
  const [sortAsc, setSortAsc] = useState(false)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(0)
  const PAGE = 50

  const filtered = useMemo(() => {
    let m = models
    if (search) m = m.filter(x => x.model.toLowerCase().includes(search.toLowerCase()) ||
                                   x.brand.toLowerCase().includes(search.toLowerCase()))
    return [...m].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey]
      return sortAsc ? diff : -diff
    })
  }, [models, search, sortKey, sortAsc])

  const maxPrice = useMemo(() => Math.max(...models.map(m => m.avg_price), 1), [models])
  const pageData = filtered.slice(page * PAGE, (page + 1) * PAGE)
  const totalPages = Math.ceil(filtered.length / PAGE)

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortAsc(v => !v)
    else { setSortKey(k); setSortAsc(false) }
    setPage(0)
  }

  function SortTh({ label, k }: { label: string; k: SortKey }) {
    const active = sortKey === k
    return (
      <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide cursor-pointer hover:text-gray-800 whitespace-nowrap"
          onClick={() => toggleSort(k)}>
        {label}{active ? (sortAsc ? " ↑" : " ↓") : ""}
      </th>
    )
  }

  const title = category === "macbook" ? s.macbook_table_title : s.model_table_title

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-sm font-semibold text-gray-700">{title}</h2>
        <input
          type="text"
          placeholder={lang === "vi" ? "Tìm model..." : "Search model..."}
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(0) }}
          className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 w-48 focus:outline-none focus:ring-2 focus:ring-blue-300"
        />
        <span className="text-xs text-gray-400">{filtered.length} models</span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 w-6">#</th>
              <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500">{s.col_model}</th>
              {category !== "macbook" && (
                <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 hidden sm:table-cell">{s.col_year}</th>
              )}
              <SortTh label={s.col_avg_price} k="avg_price" />
              <SortTh label={s.col_median_price} k="median_price" />
              <SortTh label={s.col_listings} k="listing_count" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {pageData.map((m, i) => (
              <tr key={`${m.category}-${m.model}`} className="hover:bg-gray-50 transition-colors">
                <td className="px-3 py-2.5 text-xs text-gray-400 tabular-nums">{page * PAGE + i + 1}</td>
                <td className="px-3 py-2.5 font-medium text-gray-800 max-w-[200px]">
                  <div className="truncate">{m.model}</div>
                  <div className="text-xs text-gray-400">{m.brand}</div>
                </td>
                {category !== "macbook" && (
                  <td className="px-3 py-2.5 text-xs text-gray-500 hidden sm:table-cell">{m.year_range ?? "—"}</td>
                )}
                <td className="px-3 py-2.5">
                  <PriceBadge value={m.avg_price} max={maxPrice} category={category} />
                </td>
                <td className="px-3 py-2.5 text-xs text-gray-600 tabular-nums">{fmtPrice(m.median_price, lang)}</td>
                <td className="px-3 py-2.5 text-xs text-gray-400 tabular-nums">{m.listing_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
            className="px-3 py-1 rounded-lg border border-gray-200 disabled:opacity-30 hover:bg-gray-50">← Trước</button>
          <span>{page + 1} / {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page === totalPages - 1}
            className="px-3 py-1 rounded-lg border border-gray-200 disabled:opacity-30 hover:bg-gray-50">Sau →</button>
        </div>
      )}
    </div>
  )
}
