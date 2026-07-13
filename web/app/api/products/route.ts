import { NextRequest, NextResponse } from "next/server"
import { readFileSync } from "fs"
import { join } from "path"
import type { ModelPrice, ProductWardPrice, ProductApiResponse } from "@/lib/types"

export const dynamic = "force-dynamic"

function useStaticData() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
  return !url || url.includes("your-project")
}

function fmt(n: number) { return n }

function loadStatic(category: string): { models: ModelPrice[]; wards: ProductWardPrice[] } {
  const base = join(process.cwd(), "public", "data")
  try {
    const models: ModelPrice[] = JSON.parse(readFileSync(join(base, `model-summary-${category}.json`), "utf-8"))
    const wards: ProductWardPrice[] = JSON.parse(readFileSync(join(base, `ward-summary-${category}.json`), "utf-8"))
    return { models, wards }
  } catch {
    return { models: [], wards: [] }
  }
}

async function loadSupabase(category: string): Promise<{ models: ModelPrice[]; wards: ProductWardPrice[] }> {
  const { createClient } = await import("@supabase/supabase-js")
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

  const [mRes, wRes] = await Promise.all([
    sb.from("product_model_summary").select("*").eq("category", category).order("listing_count", { ascending: false }),
    sb.from("product_ward_summary").select("*").eq("category", category).order("avg_price", { ascending: false }),
  ])
  return {
    models: (mRes.data ?? []) as ModelPrice[],
    wards: (wRes.data ?? []) as ProductWardPrice[],
  }
}

export async function GET(req: NextRequest) {
  const category = req.nextUrl.searchParams.get("category") ?? "car"

  try {
    const { models, wards } = useStaticData()
      ? loadStatic(category)
      : await loadSupabase(category)

    const total = models.reduce((s, m) => s + m.listing_count, 0)
    const prices = models.map(m => m.avg_price)
    const sorted = [...prices].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)

    const body: ProductApiResponse = {
      models,
      wards,
      total_listings: total,
      updated_at: models[0]?.updated_at ?? new Date().toISOString(),
    }

    return NextResponse.json(body, {
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    })
  } catch (e) {
    // fallback to static
    try {
      const { models, wards } = loadStatic(category)
      return NextResponse.json({ models, wards, total_listings: 0, updated_at: new Date().toISOString() })
    } catch {
      return NextResponse.json({ error: String(e) }, { status: 500 })
    }
  }
}
