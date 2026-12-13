import original from "../../evidence/devnet.json";

type DevnetReceipt = {
  label: string; signature: string; slot: number; blockTime: number | null;
  error: unknown; vaultBefore: number; vaultAfter: number; explorer?: string;
};
export type DevnetEvidence = {
  network: string; program: string; vault: string; reports: DevnetReceipt[];
};
const devnet: DevnetEvidence | null = process.env.NEXT_PUBLIC_KINSHIELD_NETWORK === "local" ? null : original;
export default devnet;
