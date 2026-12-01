import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@crms/design-system/tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "CRMS Platform Admin",
  description: "Platform administration console for CRMS SaaS.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
