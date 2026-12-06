import localFont from "next/font/local";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/modules/authentication/auth";
import { getRoleHomeRoute } from "@/modules/system-security/auth";
import { CinematicLanding } from "./_components/CinematicLanding";

const displayFont = localFont({
  src: "../../public/fonts/fraunces-semibold.ttf",
  weight: "600",
  variable: "--font-display",
});

export default async function HomePage() {
  const session = await getCurrentSession();
  if (session) {
    redirect(getRoleHomeRoute(session.profile.role));
  }

  return (
    <main
      className={displayFont.variable}
      style={{ fontFamily: "var(--font-sans), sans-serif" }}
    >
      <CinematicLanding />
    </main>
  );
}
