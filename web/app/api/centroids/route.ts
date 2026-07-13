import { NextResponse } from "next/server"
import { readFileSync } from "fs"
import { join } from "path"

export const dynamic = "force-dynamic"

function useStaticData(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
  return !url || url.includes("your-project") || url === ""
}

export async function GET() {
  if (useStaticData()) {
    const raw = readFileSync(join(process.cwd(), "public", "data", "centroids.json"), "utf-8")
    return NextResponse.json(JSON.parse(raw), {
      headers: { "Cache-Control": "public, s-maxage=86400" },
    })
  }
  try {
    const { createClient } = await import("@supabase/supabase-js")
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
    const { data, error } = await supabase.from("ward_centroids").select("ward_code, lat, lon")
    if (error) throw new Error(error.message)
    const map: Record<number, { lat: number; lon: number }> = {}
    for (const row of data ?? []) map[row.ward_code] = { lat: row.lat, lon: row.lon }
    return NextResponse.json(map, { headers: { "Cache-Control": "public, s-maxage=86400" } })
  } catch {
    // Fall back to static
    const raw = readFileSync(join(process.cwd(), "public", "data", "centroids.json"), "utf-8")
    return NextResponse.json(JSON.parse(raw), { headers: { "Cache-Control": "public, s-maxage=300" } })
  }
}
