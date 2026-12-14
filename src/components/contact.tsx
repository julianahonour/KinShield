"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PublicKey } from "@solana/web3.js";
import { formatSol, paymentState } from "../lib/assessment";
import { instruction, readPayment, readVault, type Payment, type Vault } from "../lib/chain";
import { displayError, network, programId, rpc, verifyNetwork } from "../lib/transactions";
import { QuoteDetail, useQuote } from "./market-panels";
import { marketTime } from "../lib/market-types";
import { exceedsReferenceLimit } from "../lib/protection";
import { MarketTimeline } from "./protection-detail";
import { RecipientContext } from "./recipient-context";
import { Voice } from "./voice";
import { useAuthorization, WalletAccess, type Session } from "./wallet";
import { contactReviewFingerprint } from "../lib/contact-review";

type Locator = { vault: string; request: string; version: string };
type Loaded = { vault: Vault; key: PublicKey; payment: Payment | null; now: number; inviteVersion?: bigint };

function Contact({ session, program }: { session: Session; program: PublicKey }) {
  const [locator, setLocator] = useState<Locator>({ vault: "", request: "", version: "" });
  const [selected, setSelected] = useState<Locator | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [shareNotice, setShareNotice] = useState("");
  const loadedRef = useRef<Loaded | null>(null);
  const { quote } = useQuote();

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const value = {
      vault: fragment.get("vault") ?? "", request: fragment.get("request") ?? "", version: fragment.get("version") ?? "",
    };
    if (value.vault) {
      setLocator(value);
      setSelected(value);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!selected) return;
    setLoading(true);
    setError("");
    try {
      const key = new PublicKey(selected.vault.trim());
      await verifyNetwork(program);
      const [data, slot] = await Promise.all([rpc.getAccountInfo(key), rpc.getSlot()]);
      if (!data) throw new Error("This protected account was not found on the selected test network.");
      const vault = readVault(data, program, key);
      if (!vault.policy.contact.equals(session.pubkey)) {
        throw new Error("Use the wallet nominated by the account owner. This wallet does not have review access.");
      }
      const now = await rpc.getBlockTime(slot);
      if (now === null) throw new Error("The network clock is unavailable. Try again when Solana responds.");
      let payment = null;
      let inviteVersion: bigint | undefined;
      if (selected.request.trim()) {
        if (!vault.active) throw new Error("Accept the owner's nomination before opening a review.");
        const request = new PublicKey(selected.request.trim());
        const data = await rpc.getAccountInfo(request);
        if (!data) throw new Error("This payment request is unavailable.");
        payment = readPayment(data, program, request);
        if (!payment.vault.equals(key) || !payment.review) throw new Error("This account did not share a request requiring your review.");
      } else if (selected.version) {
        if (!/^\d{1,20}$/.test(selected.version)) throw new Error("This nomination link is invalid.");
        inviteVersion = BigInt(selected.version);
        if (inviteVersion !== vault.version) throw new Error("This nomination has been replaced. Ask the owner for a current link.");
      }
      const fresh = { vault, key, payment, now, inviteVersion };
      loadedRef.current = fresh;
      setLoaded(fresh);
    } catch (failure) {
      loadedRef.current = null;
      setLoaded(null);
      setError(displayError(failure));
    } finally {
      setLoading(false);
    }
  }, [program, selected, session.pubkey]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const recheck = () => { if (!document.hidden) void refresh(); };
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [refresh]);
  const auth = useAuthorization(session, refresh);

  function lookup(event: FormEvent) {
    event.preventDefault();
    setLoaded(null);
    setSelected({ ...locator });
  }

  const payment = loaded?.payment;
  const states = payment && loaded ? paymentState(payment.status, payment.review, payment.version,
    loaded.vault.version, loaded.now, payment.executeAfter, payment.expires) : null;
  const why = payment && loaded && payment.version === loaded.vault.version
    ? [
        ...(!payment.recipient.equals(loaded.vault.policy.knownRecipient) ? ["The recipient is outside the owner’s known-recipient setting."] : []),
        ...(payment.amount > loaded.vault.policy.paymentLimit ? ["The amount exceeds the owner’s per-payment limit."] : []),
      ] : [];
  if (payment?.market && loaded?.vault.market && payment.version === loaded.vault.version) {
    if (exceedsReferenceLimit(loaded.vault.market, payment.market.initialPrice, payment.amount)) {
      why.push("The original reference value exceeded the owner’s USD limit.");
    }
    if (payment.market.generation > 0n) why.push("A material change to the reference value requires a renewed decision.");
  }
  if (payment && why.length === 0 && payment.version === loaded?.vault.version) why.push("This request requires review under the rules active when it was created. The original review reason was not permanently recorded.");
  const decision = (payment: Payment, approve: boolean) => payment.market
    ? { kind: "reviewMarket", request: payment.account, generation: payment.market.generation, approve } as const
    : { kind: approve ? "approve" : "decline", request: payment.account } as const;
  const activeRequest = states === "Awaiting review" && payment && loaded;

  function reviewFingerprint(value: Loaded) {
    const item = value.payment;
    return contactReviewFingerprint({
      vault: {
        address: value.key.toBase58(), version: value.vault.version.toString(), active: value.vault.active,
        contact: value.vault.policy.contact.toBase58(), knownRecipient: value.vault.policy.knownRecipient.toBase58(),
        paymentLimit: value.vault.policy.paymentLimit.toString(), dailyLimit: value.vault.policy.dailyLimit.toString(),
        cooldownSeconds: value.vault.policy.cooldownSeconds, verifier: value.vault.market?.verifier.toBase58() ?? null,
        usdLimit: value.vault.market?.usdLimit.toString() ?? null,
      },
      payment: item ? {
        address: item.account.toBase58(), id: item.id.toString(), amount: item.amount.toString(),
        recipient: item.recipient.toBase58(), status: item.status, version: item.version.toString(),
        review: item.review, executeAfter: item.executeAfter, expires: item.expires,
        market: item.market ? {
          generation: item.market.generation.toString(), initialPrice: item.market.initialPrice.toString(),
          anchor: item.market.anchor.toString(), latest: item.market.latest.toString(), marketAt: item.market.marketAt,
          issued: item.market.issued, expires: item.market.expires, evidence: item.market.evidence,
        } : null,
      } : null,
    });
  }

  async function decide(approve: boolean) {
    if (!loaded || !payment || auth.busy) return;
    try {
      const shown = reviewFingerprint(loaded);
      await refresh();
      const latest = loadedRef.current;
      if (!latest?.payment) throw new Error("This payment is no longer available for review.");
      if (reviewFingerprint(latest) !== shown) throw new Error("The payment or account rules changed. Review the updated information before deciding.");
      if (!latest.vault.active || !latest.vault.policy.contact.equals(session.pubkey)) throw new Error("This wallet no longer has permission to review this account.");
      const latestState = paymentState(latest.payment.status, latest.payment.review, latest.payment.version,
        latest.vault.version, latest.now, latest.payment.executeAfter, latest.payment.expires);
      if (latestState !== "Awaiting review" || latest.payment.status !== "Pending") {
        throw new Error(`This payment is ${latestState.toLowerCase()} and cannot be reviewed again.`);
      }
      const requestFingerprint = reviewFingerprint(latest);
      const beforeSubmit = async () => {
        await refresh();
        const current = loadedRef.current;
        if (!current?.payment || reviewFingerprint(current) !== requestFingerprint) {
          throw new Error("The payment changed after simulation. Review the latest request and prepare a new decision.");
        }
        if (!current.vault.active || !current.vault.policy.contact.equals(session.pubkey)
          || paymentState(current.payment.status, current.payment.review, current.payment.version,
            current.vault.version, current.now, current.payment.executeAfter, current.payment.expires) !== "Awaiting review"
          || current.payment.status !== "Pending") {
          throw new Error("This request is no longer eligible for trusted-contact review.");
        }
      };
      const item = latest.payment;
      const title = approve ? "Approve this payment" : "Decline this payment";
      const description = approve
        ? <p>Approve the owner’s request for <strong>{formatSol(item.amount)} SOL</strong> to <span className="address">{item.recipient.toBase58()}</span>. {item.market && `This approval applies to market review generation ${item.market.generation + 1n}. `}The owner signs to send.</p>
        : <p>Decline this exact request for <strong>{formatSol(item.amount)} SOL</strong>. The account keeps the funds.</p>;
      await auth.prepare(title, description, instruction(program, session.pubkey, latest.key, decision(item, approve)), [], undefined, beforeSubmit);
    } catch (failure) { auth.fail(failure); }
  }
  return <>
    <div className="account-bar"><div><span className="tag">Solana {network === "local" ? "local validator" : "devnet"}</span><p className="address">Review wallet {session.pubkey.toBase58()}</p></div>
      <button className="button button-quiet" onClick={session.disconnect} disabled={auth.busy}>Disconnect</button></div>
    {auth.feedback}
    {auth.modal}
    <div className="app-grid">
      <section className="paper-panel">
        <h2>Open a shared request</h2>
        <p>Use the nomination or request link from the owner, or enter the public addresses here.</p>
        <form className="form-stack" onSubmit={lookup}>
          <label>Protected account address<input value={locator.vault} maxLength={44} required spellCheck={false}
            onChange={event => setLocator({ ...locator, vault: event.target.value, version: "" })} /></label>
          <label>Request address (for payment review)<input value={locator.request} maxLength={44} spellCheck={false}
            onChange={event => setLocator({ ...locator, request: event.target.value })} /></label>
          <button className="button" disabled={loading || auth.busy}>Open request</button>
        </form>
        {loading && <p role="status">Checking Solana records…</p>}
        {error && <p className="feedback feedback-error" role="alert">{error}</p>}
      </section>
      {loaded && !payment && <section className="paper-panel">
        <h2>Trusted contact nomination</h2>
        <p>Owner wallet <span className="address">{loaded.vault.owner.toBase58()}</span></p>
        <p>Your role allows you to approve or decline specific requests. The owner signs settlement and retains the authority to manage protection settings.</p>
        <p>Nomination expires {marketTime(loaded.vault.inviteExpires * 1000)}.</p>
        {loaded.vault.active ? <p>Your trusted role is active. Open the payment request shared by the owner.</p> :
          loaded.now >= loaded.vault.inviteExpires ? <p>This nomination expired. Ask the owner to renew it.</p> :
          <button className="button" disabled={auth.busy} onClick={() => void auth.prepare(
            "Accept the trusted contact role",
            <p>Use your wallet to accept the role for this protected account. Each future review will require a separate decision.</p>,
            instruction(program, session.pubkey, loaded.key, { kind: "accept", version: loaded.vault.version }),
          )}>Review acceptance</button>}
      </section>}
      {payment && loaded && <section className="paper-panel">
        <span className="tag">{states}</span>
        <h2>{formatSol(payment.amount)} SOL</h2>
        <dl className="data-grid">
          <div><dt>Exact recipient</dt><dd className="address">{payment.recipient.toBase58()}</dd></div>
          <div><dt>Request created</dt><dd>{marketTime(payment.created * 1000)}</dd></div>
          <div><dt>Request expiration</dt><dd>{marketTime(payment.expires * 1000)}</dd></div>
          <div><dt>Earliest settlement</dt><dd>{marketTime(payment.executeAfter * 1000)}</dd></div>
          <div><dt>Request and policy</dt><dd>{String(payment.id)} / version {String(payment.version)}</dd></div>
        </dl>
        {payment.review && payment.version === loaded.vault.version && <p className="notice">
          The waiting period starts when the request is created, or when a material market change is recorded. Your approval is still required. If you approve after the displayed end time, no extra wait is added; the owner may send only after all current checks pass and they sign.
        </p>}
        <QuoteDetail quote={quote} amount={payment.amount} />
        <MarketTimeline payment={payment} now={loaded.now} rules={payment.version === loaded.vault.version ? loaded.vault.market : null} reference={quote} session={session} />
        <RecipientContext key={payment.recipient.toBase58()} address={payment.recipient.toBase58()} known={payment.recipient.equals(loaded.vault.policy.knownRecipient)} />
        {payment.version === loaded.vault.version && <>
          <h3>Why this needs review</h3><ul>{why.map(reason => <li key={reason}>{reason}</li>)}</ul>
          <Voice text={`Payment request for ${formatSol(payment.amount)} SOL. ${why.join(" ")} Your decision applies to this request only.`} />
        </>}
        <p>If something feels unusual, call the owner using a phone number you already know.</p>
        {activeRequest && <button className="text-button" type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText("Could you call me on the number you already have for me before sending this payment?");
            setShareNotice("Message copied. Send it through a communication channel you already trust.");
          } catch {
            setShareNotice("Clipboard access is unavailable. Ask the owner to call you before sending the payment.");
          }
        }}>Copy a request to call</button>}
        {shareNotice && <p role="status">{shareNotice}</p>}
        {activeRequest && <div className="actions">
          <button className="button" disabled={auth.busy || states !== "Awaiting review" || payment.status !== "Pending"} onClick={() => void decide(true)}>Approve this payment</button>
          <button className="button button-quiet" disabled={auth.busy || states !== "Awaiting review" || payment.status !== "Pending"} onClick={() => void decide(false)}>Decline this payment</button>
        </div>}
      </section>}
    </div>
  </>;
}

export function ContactWorkspace() {
  return <WalletAccess>{session => programId && <Contact session={session} program={programId} key={session.account.address} />}</WalletAccess>;
}
