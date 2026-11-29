import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kurdish AI Office ULTRA",
  description: "شوێنی کاری زیرەکی دەستکرد بە زمانی کوردی سۆرانی",
  applicationName: "Kurdish AI Office ULTRA"
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#090d18"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ckb" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
