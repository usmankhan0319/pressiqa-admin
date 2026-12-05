import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Playfair_Display } from "next/font/google";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Pressiqa Admin" },
  robots: { index: false, follow: false },
};

// Admin headings use Playfair Display, the same serif the website's Theme Studio offers.
const playfair = Playfair_Display({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const headingFont = { "--font-serif": `${playfair.style.fontFamily}, ui-serif, Georgia, serif` } as CSSProperties;

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin-root" style={headingFont}>
      {children}
    </div>
  );
}
