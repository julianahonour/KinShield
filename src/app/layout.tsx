import type { Metadata } from "next";
import { connection } from "next/server";
import { Footer, Header } from "../components/chrome";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/dm-sans";
import "./styles.css";

export const metadata: Metadata = {
  title: { default: "KinShield — A second look before you send", template: "%s | KinShield" },
  description: "Set safeguards for Solana payments and give someone you trust a chance to review unusual transfers.",
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  await connection();
  return <html lang="en"><body>
    <a className="skip-link" href="#main">Skip to content</a>
    <Header />
    <main id="main">{children}</main>
    <Footer />
  </body></html>;
}
