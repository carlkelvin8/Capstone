import { Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";

const displayFont = localFont({
  src: "../../../public/fonts/fraunces-semibold.ttf",
  weight: "600",
  variable: "--font-display",
});

const bodyFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-landing-sans",
});

export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={`${displayFont.variable} ${bodyFont.variable}`}>
      {children}
    </div>
  );
}
