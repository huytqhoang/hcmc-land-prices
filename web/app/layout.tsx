import type { Metadata } from "next"
import { Geist } from "next/font/google"
import "./globals.css"

const geist = Geist({ subsets: ["latin"] })

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://giadatphcm.vercel.app"),
  title: "Giá Đất TPHCM theo Phường – Cập nhật hàng tuần",
  description:
    "Chỉ số giá đất thực tế tại TP.HCM theo từng phường, cập nhật hàng tuần từ dữ liệu thị trường. Xem bản đồ, bảng xếp hạng và so sánh quận huyện.",
  openGraph: {
    title: "Giá Đất TPHCM theo Phường",
    description: "Chỉ số giá đất thực tế, cập nhật hàng tuần. Đất nền & Nhà riêng.",
    type: "website",
    locale: "vi_VN",
    siteName: "Giá Đất TPHCM",
  },
  twitter: {
    card: "summary_large_image",
    title: "Giá Đất TPHCM theo Phường",
    description: "Chỉ số giá đất thực tế, cập nhật hàng tuần.",
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          crossOrigin=""
        />
      </head>
      <body className={`${geist.className} bg-gray-50 text-gray-900 antialiased`}>
        {children}
      </body>
    </html>
  )
}
