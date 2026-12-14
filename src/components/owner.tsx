"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, ArrowUpRight, Copy, RefreshCw } from "lucide-react";
import { Buffer } from "buffer";
import { PublicKey, SystemProgram, type ConfirmedSignatureInfo } from "@solana/web3.js";
import { activityLabel } from "../lib/activity";
import { assessPayment, formatSol, parseSol, paymentExplanation, paymentState } from "../lib/assessment";
import {
  DAY, MARKET_PAYMENT_SIZE, MARKET_VAULT_SIZE, PAYMENT_SIZE, VAULT_SIZE, instruction, paymentAddress, readPayment, readVault, vaultAddress, walletAddress,
  type Action, type MarketRules, type Payment, type Policy, type Vault,
} from "../lib/chain";
import { displayError, network, programId, rpc, simulate, transactionLink, verifyNetwork } from "../lib/transactions";
import { QuoteDetail, useQuote } from "./market-panels";
import { marketTime } from "../lib/market-types";
import { fetchAssessment, materialChange, usdMicros, usdText, validateHostedVerifier } from "../lib/protection";
import { MarketSettings, MarketTimeline, SignedAssessment } from "./protection-detail";
import { RecipientContext } from "./recipient-context";
import { Voice } from "./voice";
import { useAuthorization, WalletAccess, type Session } from "./wallet";

function policyFromForm(data: FormData, owner: PublicKey): Policy {
  const text = (name: string) => String(data.get(name) ?? "");
  const contact = walletAddress(text("contact"));
  const knownRecipient = walletAddress(text("knownRecipient"));
  const paymentLimit = parseSol(text("paymentLimit"));
  const dailyLimit = parseSol(text("dailyLimit"));
  const cooldownSeconds = Number(text("cooldownSeconds"));
  if (contact.equals(owner)) throw new Error("Choose a trusted contact with a different wallet.");
  if (dailyLimit < paymentLimit) throw new Error("The daily allowance must be at least as large as the per-payment limit.");
  if (![0, 120, 3600, 86400].includes(cooldownSeconds)) throw new Error("Choose a waiting period.");
  return { contact, knownRecipient, paymentLimit, dailyLimit, cooldownSeconds };
}

function PolicyFields({ policy }: { policy?: Policy }) {
  const durations = [[0, "No wait"], [120, "2 minutes"], [3600, "1 hour"], [86400, "24 hours"]] as const;
  const currentIsCustom = policy && !durations.some(([time]) => time === policy.cooldownSeconds);
  return <>
    <label>Trusted contact wallet address<input name="contact" required maxLength={44} spellCheck={false} autoComplete="off" defaultValue={policy?.contact.toBase58()} /></label>
    <label>Known recipient wallet address<input name="knownRecipient" required maxLength={44} spellCheck={false} autoComplete="off" defaultValue={policy?.knownRecipient.toBase58()} /></label>
    <div className="field-pair">
      <label>Routine payment limit (SOL)<input name="paymentLimit" inputMode="decimal" required maxLength={22} defaultValue={policy && formatSol(policy.paymentLimit)} /></label>
      <label>Daily routine allowance (SOL)<input name="dailyLimit" inputMode="decimal" required maxLength={22} defaultValue={policy && formatSol(policy.dailyLimit)} /></label>
    </div>
    <label>Waiting period for reviewed payments<select aria-label="Waiting period for reviewed payments" name="cooldownSeconds" required defaultValue={policy?.cooldownSeconds ?? ""}>
      <option value="" disabled>Choose a waiting period</option>
      {durations.map(([time, label]) => <option value={time} key={time}>{label}</option>)}
      {currentIsCustom && <option disabled value={policy.cooldownSeconds}>Current value is {policy.cooldownSeconds} seconds</option>}
    </select></label>
  </>;
}

function PolicySummary({ policy }: { policy: Policy }) {
  return <><dl className="data-grid">
    <div><dt>Known recipient</dt><dd className="address">{policy.knownRecipient.toBase58()}</dd></div>
    <div><dt>Trusted contact</dt><dd className="address">{policy.contact.toBase58()}</dd></div>
    <div><dt>Per payment</dt><dd>{formatSol(policy.paymentLimit)} SOL</dd></div>
    <div><dt>Daily routine allowance</dt><dd>{formatSol(policy.dailyLimit)} SOL</dd></div>
    <div><dt>Cooling-off period</dt><dd>{policy.cooldownSeconds ? `${policy.cooldownSeconds / 60} minutes` : "None"}</dd></div>
  </dl><p>The daily routine allowance resets at 00:00 UTC. Requests that need review do not spend this routine allowance.</p></>;
}

function MarketFields({ rules, verifier, verifierStatus }: { rules?: MarketRules | null; verifier: string; verifierStatus: "loading" | "ready" | "unavailable" | "network-mismatch" }) {
  return <details open={Boolean(rules)}>
    <summary>Optional USD protection</summary>
    <p>A payment above your USD limit needs trusted review even if it fits your SOL limits. If fresh evidence is unavailable, payments wait. Your scheduled owner return still works.</p>
    <div className="field-pair">
      <label>Routine USD limit<input name="usdLimit" inputMode="decimal" maxLength={19}
        defaultValue={rules ? usdText(rules.usdLimit) : ""} placeholder="Leave blank to turn off" /></label>
      <label>Price change for renewed review (%)<input name="changePercent" type="number" min=".01" max="100" step=".01" defaultValue={rules ? rules.changeBps / 100 : 10} /></label>
    </div>
    <label>Maximum quote age (seconds)<input name="maxAge" type="number" min="30" max="300" step="1" defaultValue={rules?.maxAge ?? 180} /></label>
    <label>Assessment verifier address<input name="verifier" maxLength={44} spellCheck={false}
      defaultValue={rules?.verifier.toBase58()} placeholder={verifier || "Enter the service's public key"} /></label>
    {verifierStatus === "loading" && <p role="status">Checking the hosted market assessment service…</p>}
    {verifierStatus === "unavailable" && <p role="alert">The hosted market assessment signer is not configured or could not be reached. USD protection cannot be enabled until it is available.</p>}
    {verifierStatus === "network-mismatch" && <p role="alert">The hosted assessment service is configured for another Solana network. Check your selected network before enabling USD protection.</p>}
    {verifierStatus === "ready" && verifier && <p>Hosted verifier for this network: <code className="address">{verifier}</code>. KinShield signs market evidence with this key. It cannot move your funds. If an existing account has another verifier, enter this address to schedule a change; the current setting remains active during the 48-hour delay.</p>}
    {rules && verifierStatus === "ready" && verifier && rules.verifier.toBase58() !== verifier && <p role="alert">
      This account’s verifier differs from the hosted signer. Fresh USD assessments will be rejected until you enter the hosted address above and authorize the scheduled policy change. The existing setting stays active until the 48-hour delay ends; after it applies, cancel requests created under the old policy and prepare new ones.
    </p>}
  </details>;
}

type Loaded = {
  vault: Vault;
  balance: bigint;
  requests: Payment[];
  activity: Array<ConfirmedSignatureInfo & { label?: string }>;
  chainNow: number | null;
};
const requestPageSize = 12;

function Owner({ session, program }: { session: Session; program: PublicKey }) {
  const actor = session.pubkey;
  const vault = vaultAddress(program, actor);
  const vaultKey = vault.toBase58();
  const [state, setState] = useState<Loaded | undefined>();
  const [checked, setChecked] = useState(false);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [copyNotice, setCopyNotice] = useState("");
  const [page, setPage] = useState(0);
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [recipientLabel, setRecipientLabel] = useState("");
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [simulationNotice, setSimulationNotice] = useState("");
  const [simulating, setSimulating] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [verifier, setVerifier] = useState("");
  const [verifierStatus, setVerifierStatus] = useState<"loading" | "ready" | "unavailable" | "network-mismatch">("loading");
  const activityLabels = useRef(new Map<string, string>());
  const privateLabelKey = "kinshield-recipient-labels-" + vaultKey;
  const { quote } = useQuote();

  useEffect(() => {
    let live = true;
    fetch("/api/protection", { cache: "no-store", signal: AbortSignal.timeout(8_000) }).then(async response => {
      if (!response.ok) throw new Error("unavailable");
      return response.json();
    }).then(value => {
      if (!live) return;
      if (value?.network !== network) { setVerifierStatus("network-mismatch"); return; }
      if (typeof value?.verifier !== "string" || !value.verifier) { setVerifierStatus("unavailable"); return; }
      setVerifier(value.verifier);
      setVerifierStatus("ready");
    }).catch(() => { if (live) setVerifierStatus("unavailable"); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(privateLabelKey) ?? "{}");
      const entries = saved && typeof saved === "object" ? Object.entries(saved) : [];
      setLabels(Object.fromEntries(entries.filter((item): item is [string, string] => typeof item[1] === "string")));
    } catch {
      setLabels({});
    }
  }, [privateLabelKey]);

  useEffect(() => {
    const interval = setInterval(() => setElapsed(value => value + 1), 1_000);
    return () => clearInterval(interval);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const address = new PublicKey(vaultKey);
      const [data, slot] = await Promise.all([
        rpc.getAccountInfo(address), rpc.getSlot(),
      ]);
      setLoadError("");
      if (!data || (data.owner.equals(SystemProgram.programId) && data.data.length === 0)) {
        setState(undefined);
        setChecked(true);
        return;
      }
      const current = readVault(data, program, address);
      const end = current.nextId - BigInt(page * requestPageSize);
      const addresses: PublicKey[] = [];
      for (let id = end - 1n; id >= 0n && addresses.length < requestPageSize; id--) {
        addresses.push(paymentAddress(program, address, id));
      }
      const [accountInfos, activity, chainNow, rent] = await Promise.all([
        addresses.length ? rpc.getMultipleAccountsInfo(addresses) : Promise.resolve([]),
        rpc.getSignaturesForAddress(address, { limit: 10 }).catch(() => []),
        rpc.getBlockTime(slot).catch(() => null),
        rpc.getMinimumBalanceForRentExemption(data.data.length),
      ]);
      if (!Number.isSafeInteger(data.lamports) || !Number.isSafeInteger(rent)) {
        throw new Error("The protected balance could not be represented exactly.");
      }
      const missing = activity.filter(item => !activityLabels.current.has(item.signature));
      if (missing.length) {
        const receipts = await rpc.getParsedTransactions(missing.map(item => item.signature), {
          maxSupportedTransactionVersion: 0,
          commitment: "confirmed",
        }).catch(() => []);
        receipts.forEach((receipt, index) => {
          if (!receipt) return;
          const label = activityLabel(receipt, program.toBase58(), vaultKey);
          activityLabels.current.set(missing[index].signature, label ?? "");
        });
      }
      setElapsed(0);
      setState({
        vault: current, balance: BigInt(Math.max(0, data.lamports - rent)), chainNow,
        activity: activity.map(item => ({ ...item, label: activityLabels.current.get(item.signature) })),
        requests: accountInfos.flatMap((account, index) => account ? [readPayment(account, program, addresses[index])] : []),
      });
      setChecked(true);
    } catch (failure) {
      setLoadError(displayError(failure));
      throw failure;
    }
  }, [page, program, vaultKey]);

  useEffect(() => {
    let live = true;
    verifyNetwork(program).then(() => { if (live) setReady(true); })
      .catch(failure => { if (live) setLoadError(displayError(failure)); });
    return () => { live = false; };
  }, [program]);
  useEffect(() => {
    if (!ready) return;
    void refresh().catch(() => {});
    const interval = setInterval(() => { if (!document.hidden) void refresh().catch(() => {}); }, 25_000);
    return () => clearInterval(interval);
  }, [ready, refresh]);

  const auth = useAuthorization(session, refresh);
  const run = (title: string, description: React.ReactNode, action: Action, observe?: PublicKey[]) =>
    auth.prepare(title, description, instruction(program, actor, vault, action), observe);

  async function configure(event: FormEvent<HTMLFormElement>, mode: "initialize" | "schedulePolicy") {
    event.preventDefault();
    try {
      const form = new FormData(event.currentTarget);
      const policy = policyFromForm(form, actor);
      const usd = String(form.get("usdLimit") ?? "").trim();
      let market: MarketRules | null = null;
      if (usd) {
        if (verifierStatus === "loading") throw new Error("Wait while KinShield checks the hosted assessment verifier.");
        if (verifierStatus === "unavailable") throw new Error("The hosted market assessment signer is unavailable. USD protection cannot be enabled until its verifier is confirmed.");
        if (verifierStatus === "network-mismatch") throw new Error("The hosted market assessment service is configured for another Solana network. Select the matching network before enabling USD protection.");
        const usdLimit = /^\d+(?:\.\d{1,2})?$/.test(usd) && usdMicros(usd);
        const percentage = String(form.get("changePercent") ?? "");
        const [whole, fraction = ""] = percentage.split(".");
        const changeBps = /^\d{1,3}(\.\d{1,2})?$/.test(percentage)
          ? Number(whole) * 100 + Number(fraction.padEnd(2, "0")) : 0;
        const maxAge = Number(form.get("maxAge"));
        if (!usdLimit || !Number.isInteger(maxAge) || maxAge < 30 || maxAge > 300 || changeBps < 1 || changeBps > 10_000) {
          throw Error("Check the USD limit, percentage change and quote age.");
        }
        market = {
          usdLimit, maxAge, changeBps, network: network === "local" ? 1 : 2,
          verifier: validateHostedVerifier(
            String(form.get("verifier") ?? "").trim() || verifier,
            verifier || null,
            network,
            network,
          ),
        };
      }
      const action: Action = mode === "initialize"
        ? { kind: "initializeMarket", policy, market }
        : market || state?.vault.marketCapable ? { kind: "scheduleMarket", policy, market } : { kind: mode, policy };
      const rent = mode === "initialize" ? await rpc.getMinimumBalanceForRentExemption(MARKET_VAULT_SIZE) : null;
      void run(mode === "initialize" ? "Review protected account setup" : "Review scheduled policy change",
        <><PolicySummary policy={policy} /><MarketSettings rules={market} /><p>{mode === "initialize"
          ? "This creates a separate program-owned vault. Your nominated contact accepts separately. An owner exit takes 48 hours."
          : "The new settings become available after 48 hours. Applying them invalidates requests under the old policy."}</p>
          {rent !== null && <p>Vault rent reserve up to <strong>{formatSol(BigInt(rent))} SOL</strong>. The reserve stays in the vault while it is open.</p>}</>,
        action, rent === null && !(market && !state?.vault.marketCapable) ? undefined : [actor, vault]);
    } catch (failure) { auth.fail(failure); }
  }

  const now = state?.chainNow;
  const estimatedNow = now == null ? null : now + elapsed;
  const policy = state?.vault.policy;
  const day = now === null || now === undefined ? null : Math.floor(now / DAY);
  const spent = day !== null && day === state?.vault.spentDay ? state.vault.spent : 0n;
  const remaining = policy ? (policy.dailyLimit > spent ? policy.dailyLimit - spent : 0n) : 0n;
  let assessment: ReturnType<typeof assessPayment> | null = null;
  let amountValue: bigint | undefined;
  try {
    if (policy && recipient && day !== null) {
      amountValue = parseSol(amount);
      assessment = assessPayment({
        amount: amountValue, known: walletAddress(recipient).equals(policy.knownRecipient),
        limit: policy.paymentLimit, remaining, cooldownSeconds: policy.cooldownSeconds,
      });
    }
  } catch { /* A complete valid draft is required for policy preview. */ }

  async function preparePayment(event: FormEvent) {
    event.preventDefault();
    if (!state) return;
    try {
      const destination = walletAddress(recipient);
      if (destination.equals(vault)) throw new Error("Choose a recipient different from the protected account.");
      const item = parseSol(amount);
      if (item > state.balance) throw new Error("The protected balance is too low for this amount.");
      if (!assessment) throw new Error("Refresh account information to assess this payment.");
      const rules = state.vault.market;
      const id = state.vault.nextId;
      const evidence = rules && await fetchAssessment(
        { network: rules.network, program, vault, request: paymentAddress(program, vault, id), owner: actor, recipient: destination,
          version: state.vault.version, generation: 0n, amount: item }, rules.verifier, { id },
      );
      const marketReview = Boolean(rules && evidence?.exceeds(rules));
      const review = assessment.review || marketReview;
      if (review && !state.vault.active) throw new Error("Your trusted contact needs to accept first.");
      const explanation = paymentExplanation({
        amount: item, recipient: destination.toBase58(), known: destination.equals(state.vault.policy.knownRecipient),
        review, cooldownSeconds: state.vault.policy.cooldownSeconds, settlement: false,
      });
      const rent = await rpc.getMinimumBalanceForRentExemption(rules ? MARKET_PAYMENT_SIZE : PAYMENT_SIZE);
      const action = { kind: "request", id, amount: item, recipient: destination, version: state.vault.version, market: Boolean(rules) } as const;
      const ix = instruction(program, actor, vault, action);
      void auth.prepare("Review payment request", <>
        <p>{explanation.summary}</p><p className="address">{explanation.destination}</p>
        <p>{explanation.authorization}</p>
        <p>Policy version {String(state.vault.version)}. Saving the request uses up to {formatSol(BigInt(rent))} SOL of rent in addition to the fee.</p>
        {marketReview && <p>This payment exceeds your routine USD limit.</p>}
        <RecipientContext key={destination.toBase58()} address={destination.toBase58()} known={destination.equals(state.vault.policy.knownRecipient)} />
        {evidence ? <SignedAssessment price={evidence.price} amount={item} marketAt={evidence.marketAt} /> : <QuoteDetail quote={quote} amount={item} />}
      </>, evidence ? [evidence.instruction, ix] : ix, [vault, actor], () => {
        const label = recipientLabel.trim();
        if (!label) return;
        const updated = { ...labels, [destination.toBase58()]: label };
        try { localStorage.setItem(privateLabelKey, JSON.stringify(updated)); setLabels(updated); } catch {}
      });
    } catch (failure) { auth.fail(failure); }
  }

  function fund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const item = parseSol(String(new FormData(event.currentTarget).get("deposit") ?? ""));
      void auth.prepare("Review funding transfer", <><p>Move {formatSol(item)} test SOL from your connected wallet into your protected account.</p><p className="address">{vaultKey}</p></>,
        SystemProgram.transfer({ fromPubkey: actor, toPubkey: vault, lamports: item }), [vault, actor]);
    } catch (failure) { auth.fail(failure); }
  }

  async function testSettlement(item: Payment) {
    if (simulating) return;
    setSimulating(true);
    setSimulationNotice("");
    try {
      const evidence = await paymentEvidence(item);
      const ix = instruction(program, actor, vault, { kind: "execute", request: item.account, recipient: item.recipient, market: Boolean(evidence) });
      await simulate(actor, evidence ? [evidence.instruction, ix] : ix, [vault, item.recipient]);
      setSimulationNotice("Solana simulation passed for the current state. Refresh the request to see its latest status. No transaction was signed.");
    } catch (failure) {
      setSimulationNotice("Solana simulation did not allow settlement. " + displayError(failure) + " No transaction was signed.");
    } finally {
      setSimulating(false);
    }
  }

  async function paymentEvidence(item: Payment) {
    if (!item.market) return null;
    const rules = state?.vault.market;
    if (!rules || item.version !== state?.vault.version) throw Error("Protection settings changed. Prepare a new request.");
    return fetchAssessment({
      network: rules.network, program, vault, request: item.account, owner: actor, recipient: item.recipient,
      version: item.version, generation: item.market.generation, amount: item.amount,
    }, rules.verifier);
  }

  async function reviewSettlement(item: Payment, refreshOnly = false) {
    try {
      const evidence = await paymentEvidence(item);
      const rules = state?.vault.market;
      const changed = Boolean(rules && item.market && evidence && materialChange(rules, item.market, evidence.price, item.amount));
      if (evidence && (refreshOnly || changed)) {
        await auth.prepare("Record market reassessment", <>
          <SignedAssessment price={evidence.price} amount={item.amount} marketAt={evidence.marketAt} />
          <p>{changed ? "The change requires a new trusted review. Your configured waiting period restarts." : "The existing review remains valid for this request."} No funds move in this transaction.</p>
        </>, [evidence.instruction, instruction(program, actor, vault, { kind: "recordMarket", request: item.account })]);
        return;
      }
      const ix = instruction(program, actor, vault, { kind: "execute", request: item.account, recipient: item.recipient, market: Boolean(evidence) });
      await auth.prepare("Confirm protected settlement", <>
        <p>Send <strong>{formatSol(item.amount)} SOL</strong> to <span className="address">{item.recipient.toBase58()}</span>.</p>
        <p>{item.review ? "This request has a recorded trusted contact approval." : "This request follows the routine policy."} Policy version {String(item.version)}.</p>
        <p>This signature authorizes the transfer. A confirmed transfer is generally irreversible.</p>
        {evidence ? <SignedAssessment price={evidence.price} amount={item.amount} marketAt={evidence.marketAt} /> : <QuoteDetail quote={quote} amount={item.amount} />}
      </>, evidence ? [evidence.instruction, ix] : ix, [vault, item.recipient]);
    } catch (failure) { auth.fail(failure); }
  }

  function scheduleExit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const item = parseSol(String(new FormData(event.currentTarget).get("exit") ?? ""));
      void run("Review scheduled return", <p>Schedule a return of <strong>{formatSol(item)} SOL</strong> to your owner wallet <span className="address">{actor.toBase58()}</span>. After 48 hours you can sign to complete the return.</p>,
        { kind: "scheduleExit", amount: item });
    } catch (failure) { auth.fail(failure); }
  }

  async function copyLink(label: string, request?: Payment) {
    try {
      const url = new URL("/review", window.location.origin);
      const fragment = new URLSearchParams();
      fragment.set("vault", vaultKey);
      if (request) fragment.set("request", request.account.toBase58());
      else fragment.set("version", String(state!.vault.version));
      url.hash = fragment.toString();
      await navigator.clipboard.writeText(url.href);
      setCopyNotice(`${label} copied. Share it through a channel you trust.`);
    } catch {
      setCopyNotice("Clipboard permission was unavailable. Open the review workspace and share the resulting URL.");
    }
  }

  return <>
    <div className="account-bar"><div><span className="tag">Solana {network === "local" ? "local validator" : "devnet"}</span><p className="address">Wallet {actor.toBase58()}</p></div>
      <div className="actions"><button className="button button-quiet" type="button" onClick={() => void refresh().catch(() => {})} disabled={!ready}><RefreshCw size={16} aria-hidden="true" />Refresh</button><button className="button button-quiet" type="button" onClick={session.disconnect} disabled={auth.busy}>Disconnect</button></div></div>
    {loadError && <p className="feedback feedback-error" role="alert">{loadError}</p>}
    {auth.feedback}
    {auth.modal}
    {!checked && !loadError && <p role="status">Checking the protected account on Solana…</p>}
    {checked && !state && !loadError && <section className="paper-panel onboarding">
      <h2>Set up your safeguards</h2>
      <p>Use your connected wallet to create a separate account. Test SOL placed in this account follows the rules you choose here. Your trusted contact accepts separately and can review a payment you share.</p>
      <form className="form-stack" onSubmit={event => configure(event, "initialize")}>
        <PolicyFields />
        <MarketFields verifier={verifier} verifierStatus={verifierStatus} />
        <label className="check-label"><input type="checkbox" required />I am creating an experimental test account. I understand that returning funds to my connected wallet takes 48 hours and requires access to my owner wallet.</label>
        <button className="button" disabled={auth.busy}>Review account setup <ArrowRight size={17} aria-hidden="true" /></button>
      </form>
    </section>}
    {state && <>
      <div className="app-grid">
        <section className="balance-panel">
          <p>Spendable protected balance</p>
          <h2>{formatSol(state.balance)} <span>SOL</span></h2>
          <QuoteDetail quote={quote} amount={state.balance} />
          <p className="address">{vaultKey}</p>
          <p>{state.vault.active ? "Trusted contact active" : "Trusted contact hasn’t accepted yet"}</p>
        </section>
        <section className="paper-panel">
          <h2>Add test SOL</h2>
          <p>Use the connected wallet to fund the protected account.</p>
          <form className="form-stack" onSubmit={fund}>
            <label>Amount to add (SOL)<input name="deposit" inputMode="decimal" required maxLength={22} /></label>
            <button className="button" disabled={auth.busy || Boolean(loadError)}>Review deposit</button>
          </form>
        </section>
        <section className="paper-panel">
          <h2>Prepare a payment</h2>
          <form className="form-stack" onSubmit={preparePayment}>
            <label>Recipient wallet address<input required maxLength={44} value={recipient} spellCheck={false} onChange={event => setRecipient(event.target.value)} /></label>
            <label>Private recipient label (optional)<input value={recipientLabel} maxLength={48} onChange={event => setRecipientLabel(event.target.value)} /></label>
            <small className="request-help">Labels stay in this browser.</small>
            <label>Amount (SOL)<input required inputMode="decimal" maxLength={22} value={amount} onChange={event => setAmount(event.target.value)} /></label>
            <p>Routine allowance remaining today <strong>{day === null ? "Unavailable" : `${formatSol(remaining)} SOL`}</strong></p>
            {amountValue !== undefined && <QuoteDetail quote={quote} amount={amountValue} />}
            {assessment && <div className="assessment" role="status">
              <strong>{state.vault.market && !assessment.review ? "SOL rules satisfied" : assessment.title}</strong>
              <p>{state.vault.market && !assessment.review ? "A fresh USD assessment will determine whether trusted review is also needed." : assessment.explanation}</p>
              {assessment.reasons.map(reason => <p key={reason}>{reason}</p>)}
              <Voice text={state.vault.market && !assessment.review ? "The SOL rules are satisfied. A fresh USD assessment may require trusted review." : `${assessment.explanation} ${assessment.reasons.join(" ")}`} />
            </div>}
            <button className="button" disabled={auth.busy || Boolean(loadError)}>Review payment request</button>
          </form>
        </section>
        <section className="paper-panel">
          <h2>Protection settings</h2>
          <p>Policy version {String(state.vault.version)}.</p>
          {Object.keys(labels).length > 0 && <button className="text-button" type="button" onClick={() => {
            try { localStorage.removeItem(privateLabelKey); } catch {}
            setLabels({});
          }}>Clear saved recipient labels</button>}
          <PolicySummary policy={state.vault.policy} />
          <MarketSettings rules={state.vault.market} />
          {!state.vault.active && <button className="button button-quiet" type="button" disabled={auth.busy} onClick={() => void copyLink("Nomination link")}><Copy size={16} aria-hidden="true" />Copy nomination link</button>}
          {!state.vault.active && <p>Invitation expires {marketTime(state.vault.inviteExpires * 1000)}.</p>}
          <details><summary>Change protection settings</summary>
            {state.vault.changeAt ? <>
              <p>Scheduled settings available {marketTime(state.vault.changeAt * 1000)}.</p>
              <PolicySummary policy={state.vault.pendingPolicy} />
              <MarketSettings rules={state.vault.pendingMarket} />
              <div className="actions">
                <button className="button" disabled={auth.busy || now == null || now < state.vault.changeAt} onClick={() => void run("Apply protection settings", <><PolicySummary policy={state.vault.pendingPolicy} /><MarketSettings rules={state.vault.pendingMarket} /></>, { kind: "applyPolicy" })}>Apply change</button>
                <button className="button button-quiet" disabled={auth.busy} onClick={() => void run("Cancel policy change", <p>Your current rules will keep applying.</p>, { kind: "cancelPolicy" })}>Cancel change</button>
              </div>
            </> : <form className="form-stack" onSubmit={event => configure(event, "schedulePolicy")}>
              <PolicyFields key={String(state.vault.version)} policy={state.vault.policy} />
              <MarketFields key={`market-${state.vault.version}`} rules={state.vault.market} verifier={verifier} verifierStatus={verifierStatus} />
              <button className="button" disabled={auth.busy || Boolean(loadError)}>Review policy change</button>
            </form>}
          </details>
          <details><summary>Return funds to my owner wallet</summary>
            <p>Your owner wallet can complete the return 48 hours after you schedule it. Disconnecting a wallet leaves funds in the protected account.</p>
            {state.vault.exitAt ? <>
              <p>{formatSol(state.vault.exitAmount)} SOL available to return {marketTime(state.vault.exitAt * 1000)}.</p>
              <div className="actions">
                <button className="button" disabled={auth.busy || now == null || now < state.vault.exitAt} onClick={() => void run("Review return to your wallet", <p>Return {formatSol(state.vault.exitAmount)} SOL to your owner wallet <span className="address">{actor.toBase58()}</span>.</p>, { kind: "executeExit" }, [vault, actor])}>Complete return</button>
                <button className="button button-quiet" disabled={auth.busy} onClick={() => void run("Cancel scheduled return", <p>The requested amount stays in your protected account.</p>, { kind: "cancelExit" })}>Cancel return</button>
              </div>
            </> : <form className="form-stack" onSubmit={scheduleExit}>
              <label>Amount to return (SOL)<input name="exit" inputMode="decimal" required maxLength={22} /></label>
              <button className="button" disabled={auth.busy}>Review scheduled return</button>
            </form>}
          </details>
        </section>
      </div>
      {copyNotice && <p role="status" className="feedback">{copyNotice}</p>}
      <section className="paper-panel activity-panel">
        <h2>Payment requests</h2>
        {simulationNotice && <p className="feedback" role="status">{simulationNotice}</p>}
        {state.requests.length === 0 && <p>Payments you request will appear here.</p>}
        <ul className="lined-list request-list">{state.requests.map(item => {
          const status = paymentState(item.status, item.review, item.version, state.vault.version, now ?? item.created, item.executeAfter, item.expires);
          return <li key={String(item.id)}>
            <div><strong>{formatSol(item.amount)} SOL</strong>
              {labels[item.recipient.toBase58()] && <small>{labels[item.recipient.toBase58()]}</small>}
              <small className="address">{item.recipient.toBase58()}</small>
              <small>Request {String(item.id)}, created {marketTime(item.created * 1000)}</small>
              <MarketTimeline payment={item} now={estimatedNow ?? item.created}
                rules={item.version === state.vault.version ? state.vault.market : null} reference={quote} session={session} />
              {(status === "Awaiting review" || status === "Cooling off") && <small className="request-time">
                Earliest settlement {marketTime(item.executeAfter * 1000)}.
                {estimatedNow != null && item.executeAfter > estimatedNow && <> Approximately {Math.ceil((item.executeAfter - estimatedNow) / 60)} min remaining.</>}
              </small>}
              {item.review && item.version === state.vault.version && <small className="request-time">
                The wait starts when this request is created. A material market change can start it again. Trusted approval remains required; if approval arrives after the end time, no additional wait is added. You must still sign after fresh checks pass.
              </small>}
            </div>
            <div className="request-controls"><span className="tag">{status}</span>
              {status === "Awaiting review" && <button className="text-button" type="button" disabled={auth.busy} onClick={() => void copyLink("Payment review link", item)}><Copy size={16} aria-hidden="true" />Copy review link</button>}
              {(status === "Awaiting review" || status === "Cooling off") && <button className="text-button" type="button" disabled={auth.busy || simulating} onClick={() => void testSettlement(item)}>Check settlement conditions</button>}
              {item.market && ["Ready to send", "Awaiting review", "Cooling off"].includes(status) && <button className="text-button" type="button" disabled={auth.busy} onClick={() => void reviewSettlement(item, true)}>Refresh market assessment</button>}
              {status === "Ready to send" && now != null && <button className="button" type="button" disabled={auth.busy} onClick={() => void reviewSettlement(item)}>Review settlement</button>}
              {(item.status === "Pending" || item.status === "Approved") && <button className="text-button" type="button" disabled={auth.busy} onClick={() => void run("Cancel the payment request",
                <p>Close request {String(item.id)} for {formatSol(item.amount)} SOL.</p>, { kind: "cancel", request: item.account })}>Cancel request</button>}
            </div>
          </li>;
        })}</ul>
        <div className="actions">{page > 0 && <button className="button button-quiet" onClick={() => setPage(page - 1)}>Newer requests</button>}
          {BigInt((page + 1) * requestPageSize) < state.vault.nextId && <button className="button button-quiet" onClick={() => setPage(page + 1)}>Older requests</button>}</div>
      </section>
      <section className="paper-panel activity-panel">
        <h2>Protection history</h2>
        <p>Recent Solana transactions. Waiting periods are shown in the payment requests above.</p>
        {state.activity.length === 0 && <p>No transaction receipts are currently available from the RPC.</p>}
        <ul className="lined-list">{state.activity.map(item => {
          const link = transactionLink(item.signature);
          return <li key={item.signature}><div>
            <strong>{item.label || (item.err ? "Rejected transaction" : "Confirmed transaction")}</strong>
            <small>Slot {item.slot}{item.blockTime ? <>, {marketTime(item.blockTime * 1000)}</> : null}</small>
          </div>
            {link ? <a className="source-link" href={link} target="_blank" rel="noreferrer">View receipt <ArrowUpRight size={15} aria-hidden="true" /></a> : <small className="address">{item.signature}</small>}</li>;
        })}</ul>
      </section>
    </>}
  </>;
}

export function OwnerWorkspace() {
  return <WalletAccess>{session => programId && <Owner session={session} program={programId} key={Buffer.from(session.account.publicKey).toString("hex")} />}</WalletAccess>;
}
