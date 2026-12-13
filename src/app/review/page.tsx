import type { Metadata } from "next";
import { ContactWorkspace } from "../../components/contact";

export const metadata: Metadata = { title: "Trusted contact review" };

export default function Review() {
  return <div className="container inner-page">
    <div className="page-intro"><h1>Review a payment</h1><p>Open the nomination or payment request shared by the account owner. Your wallet signs your decision for that request.</p></div>
    <ContactWorkspace />
  </div>;
}
