import type { Metadata, Viewport } from "next";
import { Public_Sans } from "next/font/google";
import "./globals.css";

// Public Sans: the open typeface made for government services.
const publicSans = Public_Sans({
  variable: "--font-public-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "CivicSignal", template: "%s | CivicSignal" },
  description: "Report potholes, leaks, broken streetlights and other street problems, and follow them until they are fixed.",
};

export const viewport: Viewport = {
  themeColor: "#0f5c3f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${publicSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
