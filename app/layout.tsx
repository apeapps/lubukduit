import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lubukduit — Lead Unifi",
  description: "Pengurusan lead Unifi Fiber Malaysia.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ms">
      <body>{children}</body>
    </html>
  );
}
