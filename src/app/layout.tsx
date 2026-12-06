import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";
import { RpgSplashIntro } from "@/shared/ui/rpg-splash-intro";
import { RpgSwordCursor } from "@/shared/ui/rpg-sword-cursor";
import { AmbientMusicPlayer } from "@/game/audio/AmbientMusicPlayer";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});
const rpgDisplay = localFont({ src: "../../public/fonts/fraunces-semibold.ttf", weight: "600", variable: "--font-rpg", display: "swap" });

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "QuestLearn | K-12 Quest-Based Learning Platform",
  description:
    "Web-based 2D gamified interactive learning platform using quest-based learning for K-12 students and teachers.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jetbrainsMono.variable} ${rpgDisplay.variable}`}>
      <body className="min-h-screen bg-background font-sans text-foreground">
        <RpgSplashIntro />
        <RpgSwordCursor />
        {children}
        <AmbientMusicPlayer />
      </body>
    </html>
  );
}
