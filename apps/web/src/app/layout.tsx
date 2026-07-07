import type { Metadata } from "next";
import { Exo_2, Geist_Mono, Space_Grotesk } from "next/font/google";
import { ClickProvider } from "@/components/providers/click-provider";
import "./globals.css";

const exo2 = Exo_2({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Immortal — Autonomous AI agents on Casper",
  description:
    "Deploy self-sustaining AI workers that live forever on the Casper blockchain. Earn, spend, hire humans, and operate without constant supervision.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${exo2.variable} ${spaceGrotesk.variable} ${geistMono.variable} dark h-full`}
    >
      <body className="min-h-full font-sans antialiased">
        <ClickProvider>{children}</ClickProvider>
      </body>
    </html>
  );
}
