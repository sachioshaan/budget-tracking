import type { Metadata } from "next";
import type { Viewport } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { PwaRegister } from "@/components/pwa-register";
import { LocaleBoundary } from "@/components/locale-boundary";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Budget Tracker",
  applicationName: "Budget Tracker",
  appleWebApp: { capable: true, title: "Budget", statusBarStyle: "black-translucent" },
  icons: { icon: "/pwa-icon/192", apple: "/pwa-icon/192" },
  description: "Household budgeting and spending tracker",
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col overflow-x-hidden"><PwaRegister />
        <Suspense fallback={<p className="p-6 text-sm">Loading…</p>}>
          <LocaleBoundary>
            <AppShell>{children}</AppShell>
          </LocaleBoundary>
        </Suspense>
      </body>
    </html>
  );
}
