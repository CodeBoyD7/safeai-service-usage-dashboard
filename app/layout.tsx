import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Service Usage | Operations",
  description: "Daily API service usage and operational health dashboard.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
