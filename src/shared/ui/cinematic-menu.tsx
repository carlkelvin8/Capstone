import Image from "next/image";
import Link from "next/link";
import { CosmicVortex } from "./cosmic-vortex";
import { MotionControl, RpgEnvironment, RpgGatewayLink } from "./rpg-environment";
import type { PlayableCharacterDefinition } from "@/modules/characters/registry";

interface MenuProps { player?: { level:number; xp:number; progress:number; continueHref:string; character:PlayableCharacterDefinition|null }; exploreHref?:string }
export function CinematicMenu({player,exploreHref}:MenuProps) {
  return <section className="rpg-menu" aria-label={player ? "Adventure main menu" : "Welcome to QuestLearn"}>
    <RpgEnvironment/>
    {exploreHref ? <><div className="landing-reflection" aria-hidden="true">QuestLearn</div><RpgGatewayLink className="landing-portal" href={exploreHref}><span className="landing-portal-ring"/><span className="landing-portal-light"/><span className="landing-portal-label">Enter the world <b>↓</b></span></RpgGatewayLink></> : null}
    <div className="rpg-menu-top"><Link href={player ? "/student/home" : "/"}>✦ QuestLearn</Link><span>A world of learning awaits</span>{!player ? <Link href="/login">Sign in ↗</Link> : <span>Level {player.level} / {player.xp} XP</span>}</div>
    <div className="rpg-menu-copy"><p className="rpg-kicker">The chronicles of a curious mind</p><h1><span>Every lesson.</span><span>A new adventure.</span></h1><p>Beyond these mountains, knowledge becomes your greatest power. Choose your hero. Follow your curiosity.</p><nav className="rpg-title-nav" aria-label="Adventure navigation"><RpgGatewayLink className="rpg-title-primary" href={player?.continueHref ?? "/register"}><span>✦</span>{player ? "Continue your adventure" : "Begin your adventure"}<span>↗</span></RpgGatewayLink>{player ? <><Link href="/student/characters">Choose your hero <span>↗</span></Link><Link href="/student/worlds">Explore the realms <span>↗</span></Link><Link href="/student/progress/achievements">Your chronicle <span>↗</span></Link></> : <><Link href="/login">Continue your journey <span>↗</span></Link><Link href="/login">Teacher portal <span>↗</span></Link></>}</nav></div>
    {player?.character ? (
      <div className="rpg-menu-character">
        <CosmicVortex
          accentHex={player.character.attackStyle.effectColorHex}
          size="home"
        />
        <Image
          src={player.character.portraitPath}
          alt={player.character.name}
          width={320}
          height={320}
          priority
          unoptimized
        />
        <p>
          {player.character.name}
          <span>{player.character.theme}</span>
        </p>
      </div>
    ) : null}
    <div className="rpg-menu-bottom"><span>Explore · Learn · Become</span><MotionControl/><span>{player ? `${Math.round(player.progress)}% toward your next level` : "A 2D learning adventure for K–12"}</span></div>
  </section>;
}

