import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CutFrame Studio — Browser-First AI Video Editor",
  description:
    "Zero-upload, 60fps browser video studio with explainable AI cuts, eye-line zoom, Hinglish captions, and local 1080p WebCodecs MP4 export.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="bg-studio-canvas text-studio-text font-sans antialiased selection:bg-studio-accent/30">
        {children}
      </body>
    </html>
  );
}
