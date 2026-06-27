import type { Metadata } from "next";
import "./globals.css";
import NavSidebar from "@/components/NavSidebar";

export const metadata: Metadata = {
  title: "Supreme Toto 6/58 — Statistical Analyzer",
  description: "Probability-based analysis of Supreme Toto 6/58 historical draws. For educational purposes only.",
  viewport: "width=device-width, initial-scale=1",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex overflow-x-hidden">
        <NavSidebar />
        {/* main-content class handles ml-60 on md+, full-width on mobile */}
        <main className="main-content">
          {children}
        </main>
      </body>
    </html>
  );
}
