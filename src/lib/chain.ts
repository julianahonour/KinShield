import { Buffer } from "buffer";
import {
  PublicKey, SYSVAR_INSTRUCTIONS_PUBKEY, SystemProgram, TransactionInstruction, type AccountInfo,
} from "@solana/web3.js";

export const VAULT_SIZE = 273;
export const PAYMENT_SIZE = 122;
export const MARKET_VAULT_SIZE = 363;
export const MARKET_PAYMENT_SIZE = 218;
export const DAY = 86400;
export const CHANGE_DELAY = 2 * DAY;

export type Policy = {
  contact: PublicKey;
  knownRecipient: PublicKey;
  paymentLimit: bigint;
  dailyLimit: bigint;
  cooldownSeconds: number;
};

export type MarketRules = {
  verifier: PublicKey;
  network: 1 | 2;
  usdLimit: bigint;
  maxAge: number;
  changeBps: number;
};

export type MarketState = {
  generation: bigint;
  initialPrice: bigint;
  anchor: bigint;
  latest: bigint;
  marketAt: number;
  issued: number;
  expires: number;
  evidence: string;
  initialMarketAt: number;
};

export type Vault = {
  owner: PublicKey;
  version: bigint;
  nextId: bigint;
  policy: Policy;
  active: boolean;
  inviteExpires: number;
  spentDay: number;
  spent: bigint;
  changeAt: number;
  pendingPolicy: Policy;
  exitAt: number;
  exitAmount: bigint;
  market: MarketRules | null;
  pendingMarket: MarketRules | null;
  marketCapable: boolean;
};

const statuses = ["Pending", "Approved", "Declined", "Cancelled", "Executed"] as const;

export type Payment = {
  account: PublicKey;
  vault: PublicKey;
  recipient: PublicKey;
  id: bigint;
  amount: bigint;
  version: bigint;
  review: boolean;
  status: (typeof statuses)[number];
  created: number;
  executeAfter: number;
  expires: number;
  market: MarketState | null;
};

export function walletAddress(address: string) {
  let key: PublicKey;
  try { key = new PublicKey(address.trim()); }
  catch { throw new Error("Enter a complete Solana wallet address."); }
  if (key.equals(PublicKey.default) || !PublicKey.isOnCurve(key.toBytes())) {
    throw new Error("Enter a Solana wallet address.");
  }
  return key;
}

function u64(value: bigint) {
  const output = Buffer.alloc(8);
  output.writeBigUInt64LE(value);
  return output;
}

export function vaultAddress(program: PublicKey, owner: PublicKey) {
  return PublicKey.findProgramAddressSync([Buffer.from("vault"), owner.toBuffer()], program)[0];
}

export function paymentAddress(program: PublicKey, vault: PublicKey, id: bigint) {
  return PublicKey.findProgramAddressSync([Buffer.from("request"), vault.toBuffer(), u64(id)], program)[0];
}

function policyBytes(policy: Policy) {
  const cooldown = Buffer.alloc(4);
  cooldown.writeUInt32LE(policy.cooldownSeconds);
  return Buffer.concat([
    policy.contact.toBuffer(), policy.knownRecipient.toBuffer(),
    u64(policy.paymentLimit), u64(policy.dailyLimit), cooldown,
  ]);
}

function pub(data: Buffer, offset: number) {
  return new PublicKey(data.subarray(offset, offset + 32));
}

function policyAt(data: Buffer, offset: number): Policy {
  return {
    contact: pub(data, offset),
    knownRecipient: pub(data, offset + 32),
    paymentLimit: data.readBigUInt64LE(offset + 64),
    dailyLimit: data.readBigUInt64LE(offset + 72),
    cooldownSeconds: data.readUInt32LE(offset + 80),
  };
}

function marketBytes(rules: MarketRules | null) {
  const bytes = Buffer.alloc(45);
  if (rules) {
    rules.verifier.toBuffer().copy(bytes);
    bytes[32] = rules.network;
    bytes.writeBigUInt64LE(rules.usdLimit, 33);
    bytes.writeUInt16LE(rules.maxAge, 41);
    bytes.writeUInt16LE(rules.changeBps, 43);
  }
  return bytes;
}

function marketAt(data: Buffer, offset: number): MarketRules | null {
  const usdLimit = data.readBigUInt64LE(offset + 33);
  if (!usdLimit) return null;
  const network = data[offset + 32];
  if (network !== 1 && network !== 2) throw new Error("Unknown market protection network.");
  return {
    verifier: pub(data, offset), network, usdLimit,
    maxAge: data.readUInt16LE(offset + 41), changeBps: data.readUInt16LE(offset + 43),
  };
}

export function readVault(info: AccountInfo<Buffer>, program: PublicKey, account: PublicKey): Vault {
  const data = Buffer.from(info.data);
  const marketCapable = data.length === MARKET_VAULT_SIZE;
  if (!info.owner.equals(program) || (!marketCapable && data.length !== VAULT_SIZE) || data.toString("ascii", 0, 8) !== "KINVAULT") {
    throw new Error("This address does not contain a KinShield vault.");
  }
  const owner = pub(data, 8);
  if (!account.equals(vaultAddress(program, owner))) throw new Error("Vault address could not be verified.");
  return {
    owner, version: data.readBigUInt64LE(40), nextId: data.readBigUInt64LE(48),
    policy: policyAt(data, 56), active: data[140] === 1,
    inviteExpires: Number(data.readBigInt64LE(141)), spentDay: Number(data.readBigInt64LE(149)),
    spent: data.readBigUInt64LE(157), changeAt: Number(data.readBigInt64LE(165)),
    pendingPolicy: policyAt(data, 173), exitAt: Number(data.readBigInt64LE(257)),
    exitAmount: data.readBigUInt64LE(265),
    market: marketCapable ? marketAt(data, VAULT_SIZE) : null,
    pendingMarket: marketCapable ? marketAt(data, VAULT_SIZE + 45) : null,
    marketCapable,
  };
}

export function readPayment(info: AccountInfo<Buffer>, program: PublicKey, account: PublicKey): Payment {
  const data = Buffer.from(info.data);
  const extended = data.length === MARKET_PAYMENT_SIZE;
  if (!info.owner.equals(program) || (!extended && data.length !== PAYMENT_SIZE) || data.toString("ascii", 0, 8) !== "KINPAY01") {
    throw new Error("This address does not contain a KinShield request.");
  }
  const vault = pub(data, 8);
  const id = data.readBigUInt64LE(72);
  const status = statuses[data[97]];
  if (!status || !account.equals(paymentAddress(program, vault, id))) {
    throw new Error("Payment request address could not be verified.");
  }
  return {
    account, vault, id, recipient: pub(data, 40), amount: data.readBigUInt64LE(80),
    version: data.readBigUInt64LE(88), review: data[96] === 1, status,
    created: Number(data.readBigInt64LE(98)), executeAfter: Number(data.readBigInt64LE(106)),
    expires: Number(data.readBigInt64LE(114)),
    market: extended ? {
      generation: data.readBigUInt64LE(122), initialPrice: data.readBigUInt64LE(130),
      anchor: data.readBigUInt64LE(138), latest: data.readBigUInt64LE(146),
      marketAt: Number(data.readBigInt64LE(154)), issued: Number(data.readBigInt64LE(162)),
      expires: Number(data.readBigInt64LE(170)), evidence: data.subarray(178, 210).toString("hex"),
      initialMarketAt: Number(data.readBigInt64LE(210)),
    } : null,
  };
}

export type Action =
  | { kind: "initialize" | "schedulePolicy"; policy: Policy }
  | { kind: "initializeMarket" | "scheduleMarket"; policy: Policy; market: MarketRules | null }
  | { kind: "accept"; version: bigint }
  | { kind: "request"; id: bigint; amount: bigint; version: bigint; recipient: PublicKey; market?: boolean }
  | { kind: "approve" | "decline" | "cancel"; request: PublicKey }
  | { kind: "execute"; request: PublicKey; recipient: PublicKey; market?: boolean }
  | { kind: "recordMarket"; request: PublicKey }
  | { kind: "reviewMarket"; request: PublicKey; generation: bigint; approve: boolean }
  | { kind: "scheduleExit"; amount: bigint }
  | { kind: "cancelPolicy" | "applyPolicy" | "cancelExit" | "executeExit" };

const codes = {
  initialize: 0, accept: 1, request: 2, approve: 3, decline: 4, cancel: 5, execute: 6,
  schedulePolicy: 7, cancelPolicy: 8, applyPolicy: 9, scheduleExit: 10, cancelExit: 11, executeExit: 12,
  initializeMarket: 13, scheduleMarket: 14, recordMarket: 15, reviewMarket: 16,
} as const;

export function instruction(programId: PublicKey, actor: PublicKey, vault: PublicKey, action: Action) {
  const kind = action.kind;
  const keys = [
    { pubkey: actor, isSigner: true, isWritable: true },
    { pubkey: vault, isSigner: false, isWritable: !["approve", "decline", "cancel", "reviewMarket", "recordMarket"].includes(kind) },
  ];
  const readonly = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: false });
  const system = readonly(SystemProgram.programId);
  const parts = [Buffer.from([codes[kind]])];
  switch (kind) {
    case "initialize":
      keys.push(system);
      parts.push(policyBytes(action.policy));
      break;
    case "initializeMarket":
      keys.push(system);
      parts.push(policyBytes(action.policy), marketBytes(action.market));
      break;
    case "accept":
      parts.push(u64(action.version));
      break;
    case "request":
      keys.push(
        { ...readonly(paymentAddress(programId, vault, action.id)), isWritable: true },
        readonly(action.recipient), system,
      );
      parts.push(u64(action.id), u64(action.amount), u64(action.version));
      if (action.market) keys.push(readonly(SYSVAR_INSTRUCTIONS_PUBKEY));
      break;
    case "execute":
      keys.push({ ...readonly(action.request), isWritable: true }, { ...readonly(action.recipient), isWritable: true });
      if (action.market) keys.push(readonly(SYSVAR_INSTRUCTIONS_PUBKEY));
      break;
    case "approve":
    case "decline":
    case "cancel":
      keys.push({ ...readonly(action.request), isWritable: true });
      break;
    case "schedulePolicy":
      parts.push(policyBytes(action.policy));
      break;
    case "scheduleMarket":
      keys.push(system);
      parts.push(policyBytes(action.policy), marketBytes(action.market));
      break;
    case "recordMarket":
      keys.push({ ...readonly(action.request), isWritable: true }, readonly(SYSVAR_INSTRUCTIONS_PUBKEY));
      break;
    case "reviewMarket":
      keys.push({ ...readonly(action.request), isWritable: true });
      parts.push(u64(action.generation), Buffer.from([Number(action.approve)]));
      break;
    case "scheduleExit":
      parts.push(u64(action.amount));
      break;
  }
  return new TransactionInstruction({ programId, keys, data: Buffer.concat(parts) });
}

export const programErrors: Record<number, string> = {
  6000: "An account or recipient is incompatible with this payment.",
  6001: "This wallet does not have permission for this action.",
  6002: "Check the contact, recipient, limits and cooling-off period.",
  6003: "This request changed or is no longer available. Refresh and check the details.",
  6004: "Your trusted contact must approve this payment first.",
  6005: "The waiting period is still active.",
  6006: "This request or invitation has expired.",
  6007: "This request is already closed.",
  6008: "Protection settings changed. Prepare a new request.",
  6009: "The protected balance is too low for this amount.",
  6010: "The remaining routine allowance is too low. Prepare a new request for review.",
  6011: "Your trusted contact needs to accept before you can request a review.",
  6012: "A change is already scheduled. Apply or cancel it first.",
  6013: "A fresh, valid market assessment is required for this payment.",
  6014: "Market conditions changed. Record the reassessment and check the required approval.",
};

export function errorCode(error: unknown) {
  if (typeof error === "object" && error !== null && "InstructionError" in error) {
    const detail = (error as { InstructionError: [number, { Custom?: number } | string] }).InstructionError[1];
    if (typeof detail === "object") return detail.Custom;
  }
}
