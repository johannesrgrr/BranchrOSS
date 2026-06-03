import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Branchr",
  description: "Structured AI chat organized as a clean-context mindmap.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
