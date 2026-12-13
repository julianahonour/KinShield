import type { Metadata } from "next";
import { OwnerWorkspace } from "../../components/owner";

export const metadata: Metadata = { title: "Protected account" };

export default function App() {
  return <div className="container inner-page">
    <div className="page-intro"><h1>Your protected account</h1><p>Set your own SOL payment rules and choose someone you trust to review unusual transfers.</p></div>
    <OwnerWorkspace />
  </div>;
}
