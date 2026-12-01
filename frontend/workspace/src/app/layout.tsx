import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@crms/design-system/tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "CRMS Workspace | Demo",
  description: "A frontend-only CRMS tenant workspace preview with fictional data.",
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
