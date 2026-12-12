import { Cormorant_Garamond, DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const displaySerif = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

const bodySans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata = {
  title: "Haldane & Vance — Live Archival Auction House",
  description:
    "Real-time high-concurrency auction house backed by atomic Redis Lua bid validation and PostgreSQL settlement.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${displaySerif.variable} ${bodySans.variable} ${mono.variable}`}
    >
      <body className="antialiased selection:bg-[#B84A27] selection:text-[#F4F0E8]">
        {children}
      </body>
    </html>
  );
}
