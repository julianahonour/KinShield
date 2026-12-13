"use client";

import { ArrowUpRight, Menu } from "lucide-react";
import { TextSize } from "./text-size";

const destinations = [
  ["/#protection", "Product"],
  ["/#assessment", "Protection engine"],
  ["/assets", "Asset intelligence"],
  ["/evidence", "Evidence"],
  ["/security", "Security"],
];

export function Brand() {
  return <a href="/" className="brand" aria-label="KinShield home">
    <span className="brand-symbol" aria-hidden="true"><i /><i /></span>
    <span>KinShield</span>
  </a>;
}

function NavigationLinks({ closeMenu = false }: { closeMenu?: boolean }) {
  return destinations.map(([href, label]) => <a href={href} key={href} onClick={closeMenu ? event => {
    const menu = event.currentTarget.closest("details");
    if (menu) menu.open = false;
  } : undefined}>{label}</a>);
}

export function Header() {
  return <header className="site-header">
    <div className="container nav-layout">
      <Brand />
      <nav className="primary-nav" aria-label="Main navigation"><NavigationLinks /></nav>
      <div className="nav-tools">
        <a href="/app" className="button nav-cta">Launch app <ArrowUpRight size={17} aria-hidden="true" /></a>
        <details className="mobile-nav" onKeyDown={event => {
          if (event.key !== "Escape" || !event.currentTarget.open) return;
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }}>
          <summary aria-label="Navigation"><Menu size={21} aria-hidden="true" /></summary>
          <nav aria-label="Mobile navigation"><NavigationLinks closeMenu /></nav>
        </details>
      </div>
    </div>
  </header>;
}

export function Footer() {
  return <footer className="site-footer">
    <div className="container footer-layout">
      <div><Brand /><p>Personal safeguards for Solana payments.</p></div>
      <nav aria-label="Footer navigation">
        <a href="/review">Trusted contact review</a>
        <a href="/assets">Asset inspector</a>
        <a href="/evidence">Proof and receipts</a>
        <a href="/security">Security and privacy</a>
        <a href="https://github.com/julianahonour/KinShield">GitHub</a>
        <TextSize />
      </nav>
    </div>
  </footer>;
}
