import { ArrowUpRight } from "lucide-react";
import { TextSize } from "./text-size";

export function Brand() {
  return <a href="/" className="brand" aria-label="KinShield home">
    <img src="/brand/mark.svg" width="37" height="37" alt="" />
    <span>KinShield</span>
  </a>;
}

export function Header() {
  return <header className="site-header">
    <div className="container nav-layout">
      <Brand />
      <nav aria-label="Main navigation">
        <a href="/#how">How it works</a>
        <a href="/assets">Inspect an asset</a>
        <a href="/evidence">Evidence</a>
      </nav>
      <a href="/app" className="button nav-cta">Open app <ArrowUpRight size={17} aria-hidden="true" /></a>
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
