export type Category = "dat_nen" | "nha_rieng"
export type ProductCategory = "car" | "bike" | "macbook"
export type Vertical = "realestate" | "vehicle" | "macbook"
export type Lang = "vi" | "en"

export interface WardPrice {
  ward_code: number
  ward_name: string
  district_code: number
  district_name: string
  region_code: number
  region_name: string
  category: Category
  avg_pm2: number
  median_pm2: number
  min_pm2: number
  max_pm2: number
  listing_count: number
  updated_at: string
}

export interface DistrictSummary {
  district_code: number
  district_name: string
  avg_pm2: number
  median_pm2: number
  listing_count: number
  ward_count: number
}

export interface ApiResponse {
  wards: WardPrice[]
  districts: DistrictSummary[]
  city_avg: number
  city_median: number
  updated_at: string
}

export interface ModelPrice {
  category: ProductCategory
  model: string
  brand: string
  year_range: string | null
  avg_price: number
  median_price: number
  min_price: number
  max_price: number
  listing_count: number
  updated_at: string
}

export interface ProductWardPrice {
  category: ProductCategory
  ward_code: number
  ward_name: string
  district_code: number
  district_name: string
  region_code: number
  region_name: string
  avg_price: number
  median_price: number
  listing_count: number
}

export interface ProductApiResponse {
  models: ModelPrice[]
  wards: ProductWardPrice[]
  total_listings: number
  updated_at: string
}
