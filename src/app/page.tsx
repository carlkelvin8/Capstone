import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/modules/authentication/auth";
import { getRoleHomeRoute } from "@/modules/system-security/auth";
import { LandingExperience } from "./_components/LandingExperience";

const displayFont = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-display",
});

const bodyFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-landing-sans",
});

export default async function HomePage() {
  const session = await getCurrentSession();
  if (session) {
    redirect(getRoleHomeRoute(session.profile.role));
  }

  return (
    <main
      className={`${displayFont.variable} ${bodyFont.variable}`}
      style={{ fontFamily: "var(--font-landing-sans), var(--font-sans), sans-serif" }}
    >
      <LandingExperience />
    </main>
  );
}
