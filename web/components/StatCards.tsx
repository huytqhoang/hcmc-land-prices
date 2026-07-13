"use client"
import type { ApiResponse } from "@/lib/types"
import type { Strings } from "@/lib/i18n"

interface Props {
  data: ApiResponse
  s: Strings
}

function Card({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-col gap-1">
      <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">{label}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      {sub && <p className="text-xs text-gray-400 truncate">{sub}</p>}
    </div>
  )
}

export default function StatCards({ data, s }: Props) {
  const top = data.wards[0]
  const bottom = data.wards[data.wards.length - 1]

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Card
        label={s.city_avg}
        value={`${data.city_avg} ${s.unit}`}
      />
      <Card
        label={s.city_median}
        value={`${data.city_median} ${s.unit}`}
      />
      <Card
        label={s.most_expensive}
        value={`${top?.avg_pm2 ?? "—"} ${s.unit}`}
        sub={top ? `${top.ward_name} · ${top.district_name}` : undefined}
      />
      <Card
        label={s.most_affordable}
        value={`${bottom?.avg_pm2 ?? "—"} ${s.unit}`}
        sub={bottom ? `${bottom.ward_name} · ${bottom.district_name}` : undefined}
      />
    </div>
  )
}
