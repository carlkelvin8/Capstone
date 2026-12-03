import type { CSSProperties } from "react";

interface CosmicVortexProps {
  accentHex?: string;
  size?: "hero" | "home";
}

const COSMIC_STARS = [
  { angle: "18deg", dist: "44%", delay: "0s", size: "4px" },
  { angle: "72deg", dist: "48%", delay: "-1.1s", size: "3px" },
  { angle: "128deg", dist: "42%", delay: "-2.3s", size: "5px" },
  { angle: "194deg", dist: "47%", delay: "-0.7s", size: "3.5px" },
  { angle: "256deg", dist: "45%", delay: "-1.9s", size: "4px" },
  { angle: "312deg", dist: "49%", delay: "-2.8s", size: "3px" },
];

/**
 * Layered galaxy & black-hole gravitational vortex rendered behind the
 * student's playable character on the Home and Hero selection stages.
 */
export function CosmicVortex({
  accentHex = "#38bdf8",
  size = "hero",
}: CosmicVortexProps) {
  return (
    <div
      className={`rpg-cosmic-vortex is-${size}`}
      style={{ "--vortex-accent": accentHex } as CSSProperties}
      aria-hidden="true"
    >
      <span className="rpg-vortex-nebula" />
      <span className="rpg-vortex-spiral" />
      <span className="rpg-vortex-disk rpg-vortex-disk-outer" />
      <span className="rpg-vortex-disk rpg-vortex-disk-inner" />
      <span className="rpg-vortex-singularity" />
      {COSMIC_STARS.map((star, idx) => (
        <span
          key={idx}
          className="rpg-vortex-star"
          style={
            {
              "--star-angle": star.angle,
              "--star-dist": star.dist,
              "--star-delay": star.delay,
              "--star-size": star.size,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
