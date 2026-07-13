import { NextRequest, NextResponse } from "next/server"
import { readFileSync } from "fs"
import { join } from "path"
import type { WardPrice, DistrictSummary, ApiResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

function useStaticData(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
  return !url || url.includes("your-project") || url === ""
}

async function fetchFromSupabase(category: string): Promise<WardPrice[]> {
  const { createClient } = await import("@supabase/supabase-js")
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
  const { data, error } = await supabase
    .from("ward_summary")
    .select("*")
    .eq("category", category)
    .order("avg_pm2", { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as WardPrice[]
}

function fetchStatic(category: string): WardPrice[] {
  const slug = category.replace("_", "-")
  const filePath = join(process.cwd(), "public", "data", `ward-prices-${slug}.json`)
  const raw = readFileSync(filePath, "utf-8")
  return JSON.parse(raw) as WardPrice[]
}

function buildResponse(wards: WardPrice[]): ApiResponse {
  const distMap = new Map<number, { prices: number[]; ward_count: number; district_name: string; listing_count: number }>()
  for (const w of wards) {
    const e = distMap.get(w.district_code)
    if (!e) distMap.set(w.district_code, { prices: [w.avg_pm2], ward_count: 1, district_name: w.district_name, listing_count: w.listing_count })
    else { e.prices.push(w.avg_pm2); e.ward_count++; e.listing_count += w.listing_count }
  }

  const districts: DistrictSummary[] = Array.from(distMap.entries()).map(([district_code, { prices, ward_count, district_name, listing_count }]) => {
    const s = [...prices].sort((a, b) => a - b)
    const mid = Math.floor(s.length / 2)
    return {
      district_code, district_name,
      avg_pm2: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length * 10) / 10,
      median_pm2: s.length % 2 === 0 ? Math.round((s[mid-1]+s[mid])/2*10)/10 : s[mid],
      listing_count, ward_count,
    }
  }).sort((a, b) => b.avg_pm2 - a.avg_pm2)

  const all = wards.map(w => w.avg_pm2)
  const sorted = [...all].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)

  return {
    wards,
    districts,
    city_avg: Math.round(all.reduce((a, b) => a + b, 0) / (all.length || 1) * 10) / 10,
    city_median: sorted.length % 2 === 0 ? (sorted[mid-1]+sorted[mid])/2 : sorted[mid],
    updated_at: wards[0]?.updated_at ?? new Date().toISOString(),
  }
}

export async function GET(req: NextRequest) {
  const category = req.nextUrl.searchParams.get("category") ?? "dat_nen"
  try {
    const wards = useStaticData()
      ? fetchStatic(category)
      : await fetchFromSupabase(category)
    return NextResponse.json(buildResponse(wards), {
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    })
  } catch (e) {
    // Supabase failed — fall back to static
    try {
      const wards = fetchStatic(category)
      return NextResponse.json(buildResponse(wards), {
        headers: { "Cache-Control": "public, s-maxage=300" },
      })
    } catch {
      return NextResponse.json({ error: String(e) }, { status: 500 })
    }
  }
}
