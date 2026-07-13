import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

function useStaticData(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
  return !url || url.includes("your-project")
}

export async function GET() {
  if (useStaticData()) {
    const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
    const res = await fetch(`${base}/data/centroids.json`, { cache: "force-cache" })
    const data = await res.json()
    return NextResponse.json(data, {
      headers: { "Cache-Control": "public, s-maxage=86400" },
    })
  }
  const { createClient } = await import("@supabase/supabase-js")
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
  const { data, error } = await supabase.from("ward_centroids").select("ward_code, lat, lon")
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const map: Record<number, { lat: number; lon: number }> = {}
  for (const row of data ?? []) map[row.ward_code] = { lat: row.lat, lon: row.lon }
  return NextResponse.json(map, { headers: { "Cache-Control": "public, s-maxage=86400" } })
}
