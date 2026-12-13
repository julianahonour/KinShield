import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { TextSize } from "./text-size";

export function Brand() {
  return <Link href="/" className="brand" aria-label="KinShield home">
    <img src="/brand/mark.svg" width="37" height="37" alt="" />
    <span>KinShield</span>
  </Link>;
}

export function Header() {
  return <header className="site-header">
    <div className="container nav-layout">
      <Brand />
      <nav aria-label="Main navigation">
        <Link href="/#how">How it works</Link>
        <Link href="/assets">Inspect an asset</Link>
        <Link href="/evidence">Evidence</Link>
      </nav>
      <Link href="/app" className="button nav-cta">Open app <ArrowUpRight size={17} aria-hidden="true" /></Link>
    </div>
  </header>;
}

export function Footer() {
  return <footer className="site-footer">
    <div className="container footer-layout">
      <div><Brand /><p>Personal safeguards for Solana payments.</p></div>
      <nav aria-label="Footer navigation">
        <Link href="/review">Trusted contact review</Link>
        <Link href="/assets">Asset inspector</Link>
        <Link href="/evidence">Proof and receipts</Link>
        <Link href="/security">Security and privacy</Link>
        <a href="https://github.com/julianahonour/KinShield">GitHub</a>
        <TextSize />
      </nav>
    </div>
  </footer>;
}
