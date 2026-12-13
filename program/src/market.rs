use crate::{Fault, Payment, Vault};
use borsh::{BorshDeserialize, BorshSerialize};
use solana_program::{
    account_info::AccountInfo,
    ed25519_program,
    program_error::ProgramError,
    pubkey::Pubkey,
    sysvar::instructions::{load_current_index_checked, load_instruction_at_checked},
};

pub const POLICY_SIZE: usize = 45;
pub const STATE_SIZE: usize = 96;
const MAX_LIFETIME: i64 = 90;
const LAMPORTS_PER_SOL: u128 = 1_000_000_000;
const BASIS_POINTS: u128 = 10_000;
const DOMAIN: [u8; 16] = *b"KINSHIELD-MKT-01";

#[derive(Clone, Default, BorshSerialize, BorshDeserialize)]
pub struct Rules {
    pub verifier: Pubkey,
    pub network: u8,
    pub usd_limit: u64,
    max_age: u16,
    change_bps: u16,
}

impl Rules {
    pub fn enabled(&self) -> bool {
        self.usd_limit != 0
    }

    pub fn validate(&self, owner: &Pubkey, contact: &Pubkey) -> Result<(), ProgramError> {
        let empty = self.verifier == Pubkey::default()
            && self.network == 0
            && self.max_age == 0
            && self.change_bps == 0;
        if (!self.enabled() && !empty)
            || (self.enabled()
                && (self.verifier == Pubkey::default()
                    || self.verifier == *owner
                    || self.verifier == *contact
                    || !matches!(self.network, 1 | 2)
                    || !(30..=300).contains(&self.max_age)
                    || !(1..=10_000).contains(&self.change_bps)))
        {
            return Err(Fault::InvalidPolicy.into());
        }
        Ok(())
    }

    pub fn exceeds(&self, price: u64, amount: u64) -> bool {
        u128::from(price) * u128::from(amount) > u128::from(self.usd_limit) * LAMPORTS_PER_SOL
    }

    pub fn material(&self, anchor: u64, price: u64, amount: u64) -> bool {
        (!self.exceeds(anchor, amount) && self.exceeds(price, amount))
            || (u128::from(anchor.abs_diff(price)) * BASIS_POINTS
                >= u128::from(anchor) * u128::from(self.change_bps))
    }
}

#[derive(Default, BorshSerialize, BorshDeserialize)]
pub struct State {
    pub generation: u64,
    pub initial_price: u64,
    pub anchor: u64,
    pub latest: u64,
    pub market_at: i64,
    pub issued: i64,
    pub expires: i64,
    pub evidence: [u8; 32],
    pub initial_market_at: i64,
}

#[derive(BorshDeserialize)]
pub struct Quote {
    domain: [u8; 16],
    network: u8,
    asset: u8,
    currency: u8,
    program: Pubkey,
    vault: Pubkey,
    request: Pubkey,
    owner: Pubkey,
    recipient: Pubkey,
    version: u64,
    generation: u64,
    amount: u64,
    pub price: u64,
    market_at: i64,
    issued: i64,
    expires: i64,
    evidence: [u8; 32],
}

impl Quote {
    pub fn record(&self, state: &mut State) {
        state.latest = self.price;
        state.market_at = self.market_at;
        state.issued = self.issued;
        state.expires = self.expires;
        state.evidence = self.evidence;
    }

    #[allow(clippy::too_many_arguments)]
    pub fn checked(
        sysvar: &AccountInfo,
        program: &Pubkey,
        account: &Pubkey,
        payment: &Payment,
        vault: &Vault,
        rules: &Rules,
        state: &State,
        now: i64,
    ) -> Result<Self, ProgramError> {
        let invalid = || ProgramError::from(Fault::MarketEvidence);
        let index = load_current_index_checked(sysvar).map_err(|_| invalid())?;
        let preceding = index.checked_sub(1).ok_or_else(invalid)?;
        let current =
            load_instruction_at_checked(usize::from(index), sysvar).map_err(|_| invalid())?;
        let verification =
            load_instruction_at_checked(usize::from(preceding), sysvar).map_err(|_| invalid())?;
        let bytes = &verification.data;
        const MESSAGE_SIZE: usize = 267;
        let mut header = [
            1, 0, 48, 0, 255, 255, 16, 0, 255, 255, 112, 0, 0, 0, 255, 255,
        ];
        header[12..14].copy_from_slice(&(MESSAGE_SIZE as u16).to_le_bytes());
        if current.program_id != *program
            || verification.program_id != ed25519_program::id()
            || !verification.accounts.is_empty()
            || bytes.len() != 112 + MESSAGE_SIZE
            || bytes[..16] != header
            || &bytes[16..48] != rules.verifier.as_ref()
        {
            return Err(invalid());
        }
        let quote = Self::try_from_slice(&bytes[112..]).map_err(|_| invalid())?;
        if quote.domain != DOMAIN
            || quote.network != rules.network
            || quote.asset != 0
            || quote.currency != 1
            || quote.program != *program
            || quote.vault != payment.vault
            || quote.request != *account
            || quote.owner != vault.owner
            || quote.recipient != payment.recipient
            || quote.version != vault.version
            || quote.generation != state.generation
            || quote.amount != payment.amount
            || quote.price == 0
            || quote.evidence == [0; 32]
            || quote.market_at <= 0
            || quote.market_at > quote.issued
            || quote.issued > now.saturating_add(15)
            || quote.expires <= quote.issued
            || quote.expires > quote.issued.saturating_add(MAX_LIFETIME)
            || now >= quote.expires
            || now.saturating_sub(quote.market_at) >= i64::from(rules.max_age)
            || quote.market_at < state.market_at
            || quote.issued < state.issued
            || (quote.market_at == state.market_at && quote.price != state.latest)
        {
            return Err(invalid());
        }
        Ok(quote)
    }
}
