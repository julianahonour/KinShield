type DevnetReceipt = {
  label: string; signature: string; slot: number; blockTime: number | null;
  error: unknown; vaultBefore: number; vaultAfter: number; explorer?: string;
};
export type DevnetEvidence = {
  network: string; program: string; vault: string; reports: DevnetReceipt[];
};
const devnet: DevnetEvidence | null = null;
export default devnet;
