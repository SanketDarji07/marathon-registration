import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "3K Fun Run Registration",
  description: "Register for the 3K Fun Run with secure online payment"
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
