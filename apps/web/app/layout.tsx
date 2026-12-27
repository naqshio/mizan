import type { Metadata } from "next";
import type { ReactNode } from "react";
import { fontVariables } from "@/lib/design/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "MIZAN",
  description: "Primary-source verification, by NAQSHIO.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
