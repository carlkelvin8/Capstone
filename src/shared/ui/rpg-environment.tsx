"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import "./rpg.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/** Decorative scenery only; interactions and authoritative data live in callers. */
export function RpgEnvironment({ theme = "forest", className = "" }: { theme?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(pointer: fine)");
    let raf = 0;
    let x = 0;
    let y = 0;
    let visible = true;
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      node.dataset.sceneVisible = String(visible);
    });
    observer.observe(node);
    const flush = () => { raf = 0; node.style.setProperty("--camera-x", `${x}px`); node.style.setProperty("--camera-y", `${y}px`); };
    const move = (event: PointerEvent) => {
      if (!visible || reduced.matches || !fine.matches) return;
      x = (event.clientX / window.innerWidth - .5) * 22;
      y = (event.clientY / window.innerHeight - .5) * 12;
      if (!raf) raf = requestAnimationFrame(flush);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { observer.disconnect(); window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, []);
  return <div ref={ref} className={`rpg-environment ${className}`} data-theme={theme} aria-hidden="true">
    <div className="rpg-sky"/><div className="rpg-moon"/>
    <svg className="rpg-range rpg-range-far" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><path d="M-80 700 240 200l150 210L660 100l260 345 160-210 600 470v220H-80z" fill="currentColor"/><path d="m570 235 90-135 132 180-100-37-35 35-31-52zM185 286l55-86 85 124-70-35-28 27z" fill="#98abb0" opacity=".4"/></svg>
    <svg className="rpg-range rpg-range-mid" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><path d="M-90 900V640L200 420l280 270 340-340 300 300 300-240 300 280v210z" fill="currentColor"/><g fill="#243f43"><path d="M860 644V415h42v229m-55-229v-17h70v17M1050 644V415h42v229m-55-229v-17h70v17M847 398v-22h258v22"/><path d="M923 644V520a50 50 0 0 1 100 0v124z" fill="#abc8af" opacity=".3"/></g></svg>
    <div className="rpg-horizon-light"/><div className="rpg-fog rpg-fog-back"/>
    <div className="rpg-scenic-word">QUESTLEARN</div>
    <svg className="rpg-range rpg-range-near" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><path d="M0 830q230-180 440-50l180 120H0zM1600 680q-230-40-440 150l-180 70h620z" fill="currentColor"/><path d="m1240 900-180-190-34-80 19-74 22 67 47 22 38-8-15 54 80 102 130 107z" fill="#344a3c"/><path d="M0 0h95l-8 250 69 116 25 211 43 323H71L50 576 5 360zM1600 0h-70l-15 200-80 100-21 267-77 333h120l41-252 44-194 58-89z" fill="#0a1b20"/><path d="m60 178 155-80 80-75-70 109-140 85m1470 17-160-110-70 10 110 40 110 115M64 405l172-46 64 36-130-8-90 59" stroke="#0a1b20" fill="none" strokeWidth="30"/><g fill="#112b2c"><path d="m100 900 25-176 30 91 36-130 16 174 80-98-47 139zM1260 900l50-154 14 110 45-140 21 138 70-96-40 142zM450 900l-14-102 38 60 26-87 5 129z"/></g></svg>
    <div className="rpg-fog rpg-fog-front"/>
    <div className="rpg-fireflies">{Array.from({length:14},(_,i)=><i key={i} style={{left:`${7+(i*17)%87}%`,top:`${24+(i*13)%62}%`,"--drift":`${i%2===0?24:-20}px`,animationDelay:`${-i*1.3}s`,animationDuration:`${8+i%5}s`} as CSSProperties}/>)}</div>
    <div className="rpg-vignette"/>
  </div>;
}

export function RpgGatewayLink({href,children,className=""}:{href:string;children:ReactNode;className?:string}) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scene = useRef<HTMLElement | null>(null);
  useEffect(()=>()=>{if(timer.current) clearTimeout(timer.current);scene.current?.removeAttribute("data-entering");},[]);
  return <Link href={href} className={className} onClick={(event)=>{
    if(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    event.preventDefault();
    if(timer.current) return;
    scene.current = event.currentTarget.closest<HTMLElement>(".rpg-menu, .rpg-world-map");
    scene.current?.setAttribute("data-entering","true");
    timer.current=setTimeout(()=>{router.push(href);timer.current=null;scene.current?.removeAttribute("data-entering");},650);
  }}>{children}</Link>;
}

export function MotionControl() {
  const [paused, setPaused] = useState(false);
  useEffect(() => { document.documentElement.dataset.rpgPaused = String(paused); return () => { delete document.documentElement.dataset.rpgPaused; }; }, [paused]);
  return <button className="rpg-motion" type="button" aria-pressed={paused} onClick={()=>setPaused(value=>!value)}>{paused ? "Resume atmosphere" : "Pause atmosphere"}</button>;
}
