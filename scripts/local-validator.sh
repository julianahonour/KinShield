#!/usr/bin/env bash
set -euo pipefail

program_id="$(node --input-type=module -e '
  import { createHash } from "node:crypto";
  import { PublicKey } from "@solana/web3.js";
  console.log(new PublicKey(createHash("sha256").update("KinShield local validator program v1").digest()).toBase58());
')"
exec solana-test-validator \
  --ledger "${KINSHIELD_LEDGER:-.local/validator}" \
  --bind-address 127.0.0.1 \
  --rpc-port "${KINSHIELD_RPC_PORT:-8899}" \
  --bpf-program "$program_id" program/target/deploy/kinshield.so
