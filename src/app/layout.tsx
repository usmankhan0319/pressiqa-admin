import type { Metadata, Viewport } from "next";
import { Inter, Instrument_Serif } from "next/font/google";
import "./globals.css";

// Fonts are self-hosted by next/font at build time (no runtime request to Google, no layout shift).
const body = Inter({ variable: "--font-body", subsets: ["latin"], display: "swap" });
const display = Instrument_Serif({ variable: "--font-display", subsets: ["latin"], weight: "400", style: ["normal", "italic"], display: "swap" });

export const metadata: Metadata = {
  ...(process.env.ADMIN_URL ? { metadataBase: new URL(process.env.ADMIN_URL) } : {}),
  title: { default: "Pressiqa Admin", template: "%s · Pressiqa Admin" },
  robots: { index: false, follow: false },
  icons: { icon: "/favicon.ico" },
};

export const viewport: Viewport = {
  themeColor: "#070a12",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-US" className={`${body.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
