"use client"
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
} from "recharts"
import type { DistrictSummary } from "@/lib/types"
import type { Strings } from "@/lib/i18n"

interface Props {
  districts: DistrictSummary[]
  selected: number | null
  onSelect: (code: number | null) => void
  s: Strings
}

function shortName(name: string) {
  return name
    .replace("Thành phố ", "TP.")
    .replace("Huyện ", "H.")
    .replace("Quận ", "Q.")
}

export default function DistrictChart({ districts, selected, onSelect, s }: Props) {
  const sorted = [...districts].sort((a, b) => b.avg_pm2 - a.avg_pm2)

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
      <h2 className="text-sm font-semibold text-gray-700 mb-4">{s.chart_title}</h2>
      <ResponsiveContainer width="100%" height={Math.max(300, sorted.length * 28)}>
        <BarChart
          data={sorted}
          layout="vertical"
          margin={{ top: 0, right: 60, left: 10, bottom: 0 }}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onClick={(e: any) => {
            const code = e?.activePayload?.[0]?.payload?.district_code as number | undefined
            if (!code) return
            onSelect(selected === code ? null : code)
          }}
        >
          <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={v => `${v}`} />
          <YAxis
            type="category"
            dataKey="district_name"
            tick={{ fontSize: 11 }}
            tickFormatter={shortName}
            width={70}
          />
          <Tooltip
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            formatter={(v: any) => [`${v} ${s.unit}`, s.col_avg]}
            labelFormatter={(label) => label}
            contentStyle={{ fontSize: 12 }}
          />
          <Bar dataKey="avg_pm2" radius={[0, 4, 4, 0]} cursor="pointer">
            {sorted.map((d) => (
              <Cell
                key={d.district_code}
                fill={selected === d.district_code ? "#ef4444" : "#3b82f6"}
                opacity={selected && selected !== d.district_code ? 0.4 : 1}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
