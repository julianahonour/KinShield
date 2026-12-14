"use client";

import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import type { StandardConnectFeature, StandardDisconnectFeature, StandardEventsFeature } from "@wallet-standard/features";
import { PublicKey, type TransactionInstruction } from "@solana/web3.js";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Wallet as WalletIcon } from "lucide-react";
import { formatSol } from "../lib/assessment";
import {
  displayError, network, programId, signAndSend, simulate, transactionLink, walletChain, type Simulation,
} from "../lib/transactions";

type Features = Partial<StandardConnectFeature & StandardDisconnectFeature & StandardEventsFeature>;
export type Session = { wallet: Wallet; account: WalletAccount; pubkey: PublicKey; disconnect: () => void };

export function WalletAccess({ children }: { children: (session: Session) => ReactNode }) {
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  const [selection, setSelection] = useState<{ wallet: Wallet; account: WalletAccount } | null>(null);
  const [error, setError] = useState("");
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    const registry = getWallets();
    function refresh() {
      setWallets(registry.get().filter(wallet => "standard:connect" in wallet.features && "solana:signTransaction" in wallet.features));
    }
    refresh();
    const add = registry.on("register", refresh);
    const remove = registry.on("unregister", refresh);
    return () => { add(); remove(); };
  }, []);

  useEffect(() => {
    if (!selection) return;
    const events = (selection.wallet.features as Features)["standard:events"];
    return events?.on("change", values => {
      if (!values.accounts) return;
      const current = values.accounts.find(account =>
        account.address === selection.account.address && account.chains.includes(walletChain));
      if (current) setSelection({ wallet: selection.wallet, account: current });
      else {
        setSelection(null);
        setError("The wallet account changed. Connect the correct test account again.");
      }
    });
  }, [selection]);

  async function connect(wallet: Wallet) {
    setError("");
    setConnecting(true);
    try {
      const result = await (wallet.features as Features)["standard:connect"]?.connect();
      const account = result?.accounts.find(item => item.chains.includes(walletChain));
      if (!account) throw new Error(`Choose a wallet account that supports Solana ${network === "local" ? "localnet" : "devnet"}.`);
      setSelection({ wallet, account });
    } catch (failure) {
      setError(displayError(failure));
    } finally {
      setConnecting(false);
    }
  }

  function disconnect() {
    if (selection) void (selection.wallet.features as Features)["standard:disconnect"]?.disconnect().catch(() => {});
    setSelection(null);
    setError("");
  }

  if (selection) {
    const pubkey = new PublicKey(selection.account.publicKey);
    return <>{children({ ...selection, pubkey, disconnect })}</>;
  }
  return <section className="paper-panel connect-panel">
    <span className="connect-icon"><WalletIcon size={25} aria-hidden="true" /></span>
    <h2>Connect a test wallet</h2>
    <p>{programId
      ? `Continue with a Solana ${network === "local" ? "localnet" : "devnet"} account. Authorizing a transaction is a separate step.`
      : "Wallet transactions become available when a KinShield test program is configured."}</p>
    {programId && (wallets.length > 0 ? <div className="actions">
      {wallets.map(wallet => <button key={wallet.name} className="button" type="button" disabled={connecting} onClick={() => void connect(wallet)}>Connect {wallet.name}</button>)}
    </div> : <p>No compatible browser wallet is available. You can use the <a href="/#protection">public walkthrough</a> without connecting.</p>)}
    {connecting && <p role="status">Waiting for wallet connection…</p>}
    {error && <p className="feedback feedback-error" role="alert">{error}</p>}
  </section>;
}

type Review = { title: string; description: ReactNode; simulation: Simulation; onConfirmed?: () => void; beforeSubmit?: () => Promise<void> };

export function useAuthorization(session: Session, refresh: () => Promise<void>) {
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [signature, setSignature] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const inProgress = useRef(false);

  useEffect(() => {
    if (review && !dialog.current?.open) dialog.current?.showModal();
    if (!review && dialog.current?.open) dialog.current.close();
  }, [review]);

  const fail = useCallback((err: unknown) => {
    setError(displayError(err));
    setNotice("");
  }, []);

  async function prepare(title: string, description: ReactNode, ix: TransactionInstruction | TransactionInstruction[], observe: PublicKey[] = [], onConfirmed?: () => void, beforeSubmit?: () => Promise<void>) {
    if (inProgress.current) return;
    inProgress.current = true;
    setError("");
    setNotice("Checking the transaction with Solana…");
    setSignature("");
    setBusy(true);
    try {
      const result = await simulate(session.pubkey, ix, observe);
      setReview({ title, description, simulation: result, onConfirmed, beforeSubmit });
      setNotice("");
    } catch (failure) {
      fail(failure);
    } finally {
      inProgress.current = false;
      setBusy(false);
    }
  }

  async function submit() {
    if (!review || inProgress.current) return;
    inProgress.current = true;
    setBusy(true);
    setNotice("Confirm the exact transaction in your wallet.");
    setError("");
    try {
      await review.beforeSubmit?.();
      await signAndSend(session.wallet, session.account, review.simulation, value => {
        setSignature(value);
        setNotice("Waiting for Solana confirmation…");
      });
      review.onConfirmed?.();
      setReview(null);
      setNotice("Transaction confirmed on Solana.");
      try { await refresh(); } catch { setNotice("Transaction confirmed. Refresh the workspace to load account state."); }
    } catch (failure) {
      setReview(null);
      fail(failure);
    } finally {
      inProgress.current = false;
      setBusy(false);
    }
  }

  const link = signature ? transactionLink(signature) : null;
  const feedback = <div className="feedback-area">
    {notice && <p className="feedback" role="status">{notice}</p>}
    {error && <p className="feedback feedback-error" role="alert">{error}</p>}
    {signature && <p className="address">{link ? <a href={link} target="_blank" rel="noreferrer">Check signature on Solana Explorer <ArrowUpRight size={15} aria-hidden="true" /></a> : "Local signature"}<br />{signature}</p>}
  </div>;

  const modal = <dialog ref={dialog} className="confirm-dialog" aria-labelledby="confirm-heading"
    onCancel={event => { if (busy) event.preventDefault(); else setReview(null); }}>
    {review && <>
      <h2 id="confirm-heading">{review.title}</h2>
      {review.description}
      <p>Estimated network fee <strong>{formatSol(review.simulation.fee)} SOL</strong></p>
      {review.simulation.after.length > 0 && <details><summary>Expected balances after simulation</summary>
        <dl className="data-grid">{review.simulation.after.map(item => <div key={item.address}>
          <dt className="address">{item.address}</dt><dd>{item.lamports === null ? "Unavailable" : `${formatSol(item.lamports)} SOL`}</dd>
        </div>)}</dl>
      </details>}
      <p className="muted">Solana simulation passed. Network state can change before settlement.</p>
      {busy && <p role="status">{notice}</p>}
      <div className="actions">
        <button className="button" type="button" onClick={() => void submit()} disabled={busy}>Authorize in wallet</button>
        <button className="button button-quiet" type="button" onClick={() => setReview(null)} disabled={busy} autoFocus>Back</button>
      </div>
    </>}
  </dialog>;

  return { prepare, feedback, modal, busy, fail };
}
