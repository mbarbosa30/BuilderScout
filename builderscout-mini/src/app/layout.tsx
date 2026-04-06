import type { Metadata, Viewport } from "next";
import Providers from "@/components/Providers";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "BuilderScout Mini",
  description: "Back the builders you believe in. Lock SCOUT, earn conviction.",
  openGraph: {
    title: "BuilderScout Mini",
    description: "Back the builders you believe in. Lock SCOUT, earn conviction.",
    type: "website",
  },
  other: {
    "base:app_id": "69d3f5970e11f62f2693be70",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#09090b",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <div className="min-h-screen flex flex-col max-w-md mx-auto">
            <Header />
            <main className="flex-1 pb-20">
              {children}
            </main>
            <BottomNav />
          </div>
        </Providers>
      </body>
    </html>
  );
}
