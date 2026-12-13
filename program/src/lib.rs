use borsh::{BorshDeserialize, BorshSerialize};
use solana_program::{
    account_info::{next_account_info, AccountInfo},
    clock::Clock,
    entrypoint,
    entrypoint::ProgramResult,
    program::invoke_signed,
    program_error::ProgramError,
    pubkey::Pubkey,
    rent::Rent,
    sysvar::Sysvar,
};
use solana_system_interface::{instruction as system, program as system_program};

entrypoint!(process_instruction);

const VAULT: &[u8] = b"vault";
const REQUEST: &[u8] = b"request";
const VAULT_TAG: [u8; 8] = *b"KINVAULT";
const REQUEST_TAG: [u8; 8] = *b"KINPAY01";
const VAULT_SIZE: usize = 273;
const REQUEST_SIZE: usize = 122;
const DAY: i64 = 86_400;
const CHANGE_DELAY: i64 = 2 * DAY;
const INVITATION_TTL: i64 = 7 * DAY;
const PAYMENT_TTL: i64 = 7 * DAY;
const MAX_COOLDOWN: u32 = 3 * 86_400;

#[repr(u32)]
enum Fault {
    InvalidAccount = 6000,
    Unauthorized,
    InvalidPolicy,
    InvalidRequest,
    ReviewRequired,
    TooEarly,
    Expired,
    Closed,
    PolicyChanged,
    InsufficientFunds,
    RoutineBudget,
    ContactInactive,
    ChangePending,
}

impl From<Fault> for ProgramError {
    fn from(value: Fault) -> Self {
        Self::Custom(value as u32)
    }
}

#[derive(Clone, BorshDeserialize, BorshSerialize)]
struct Policy {
    contact: Pubkey,
    known_recipient: Pubkey,
    payment_limit: u64,
    daily_limit: u64,
    cooldown_seconds: u32,
}

impl Policy {
    fn validate(&self, owner: &Pubkey) -> ProgramResult {
        if self.contact == *owner
            || self.contact == Pubkey::default()
            || self.known_recipient == Pubkey::default()
            || self.payment_limit == 0
            || self.daily_limit < self.payment_limit
            || self.cooldown_seconds > MAX_COOLDOWN
        {
            return Err(Fault::InvalidPolicy.into());
        }
        Ok(())
    }
}

#[derive(BorshDeserialize, BorshSerialize)]
struct Vault {
    tag: [u8; 8],
    owner: Pubkey,
    version: u64,
    next_id: u64,
    policy: Policy,
    contact_active: bool,
    invitation_expires: i64,
    spending_day: i64,
    routine_spent: u64,
    policy_available_at: i64,
    pending_policy: Policy,
    exit_available_at: i64,
    exit_amount: u64,
}

#[derive(Clone, Copy, PartialEq, Eq, BorshDeserialize, BorshSerialize)]
enum Status {
    Pending,
    Approved,
    Declined,
    Cancelled,
    Executed,
}

#[derive(BorshDeserialize, BorshSerialize)]
struct Payment {
    tag: [u8; 8],
    vault: Pubkey,
    recipient: Pubkey,
    id: u64,
    amount: u64,
    policy_version: u64,
    needs_review: bool,
    status: Status,
    created_at: i64,
    execute_after: i64,
    expires_at: i64,
}

#[derive(BorshDeserialize)]
enum Action {
    Initialize(Policy),
    AcceptContact { version: u64 },
    Request { id: u64, amount: u64, version: u64 },
    Approve,
    Decline,
    Cancel,
    Execute,
    SchedulePolicy(Policy),
    CancelPolicy,
    ApplyPolicy,
    ScheduleExit { amount: u64 },
    CancelExit,
    ExecuteExit,
}

fn overflow() -> ProgramError {
    ProgramError::ArithmeticOverflow
}

fn after(now: i64, delay: i64) -> Result<i64, ProgramError> {
    now.checked_add(delay).ok_or_else(overflow)
}

fn require_signer(actor: &AccountInfo, expected: &Pubkey) -> ProgramResult {
    if !actor.is_signer || actor.key != expected {
        return Err(Fault::Unauthorized.into());
    }
    Ok(())
}

fn require_address(actual: &AccountInfo, expected: &Pubkey) -> ProgramResult {
    if actual.key != expected {
        return Err(Fault::InvalidAccount.into());
    }
    Ok(())
}

fn store<T: BorshSerialize>(account: &AccountInfo, value: &T) -> ProgramResult {
    value
        .serialize(&mut &mut account.try_borrow_mut_data()?[..])
        .map_err(|_| ProgramError::InvalidAccountData)
}

fn load<T: BorshDeserialize>(
    account: &AccountInfo,
    program_id: &Pubkey,
) -> Result<T, ProgramError> {
    if account.owner != program_id {
        return Err(Fault::InvalidAccount.into());
    }
    T::try_from_slice(&account.try_borrow_data()?).map_err(|_| ProgramError::InvalidAccountData)
}

fn create_pda<'a>(
    owner: &AccountInfo<'a>,
    target: &AccountInfo<'a>,
    system_program_account: &AccountInfo<'a>,
    program_id: &Pubkey,
    seeds: &[&[u8]],
    size: usize,
) -> ProgramResult {
    require_address(system_program_account, &system_program::ID)?;
    let (expected, bump) = Pubkey::find_program_address(seeds, program_id);
    require_address(target, &expected)?;
    if !system_program::check_id(target.owner) || !target.data_is_empty() {
        return Err(Fault::InvalidAccount.into());
    }
    let bump_seed = [bump];
    let mut signed_seeds = seeds.to_vec();
    signed_seeds.push(&bump_seed);

    // Allocate and assign a prefunded PDA rather than letting unsolicited SOL block setup.
    let top_up = Rent::get()?
        .minimum_balance(size)
        .saturating_sub(target.lamports());
    if top_up > 0 {
        invoke_signed(
            &system::transfer(owner.key, target.key, top_up),
            &[
                owner.clone(),
                target.clone(),
                system_program_account.clone(),
            ],
            &[],
        )?;
    }
    invoke_signed(
        &system::allocate(target.key, size as u64),
        &[target.clone(), system_program_account.clone()],
        &[&signed_seeds],
    )?;
    invoke_signed(
        &system::assign(target.key, program_id),
        &[target.clone(), system_program_account.clone()],
        &[&signed_seeds],
    )
}

fn require_wallet(destination: &AccountInfo, vault: &Pubkey) -> ProgramResult {
    if destination.key == vault
        || *destination.key == Pubkey::default()
        || !system_program::check_id(destination.owner)
        || !destination.data_is_empty()
        || destination.executable
    {
        return Err(Fault::InvalidAccount.into());
    }
    Ok(())
}

fn spendable(vault: &AccountInfo) -> Result<u64, ProgramError> {
    Ok(vault
        .lamports()
        .saturating_sub(Rent::get()?.minimum_balance(VAULT_SIZE)))
}

fn pay(vault: &AccountInfo, recipient: &AccountInfo, amount: u64) -> ProgramResult {
    require_wallet(recipient, vault.key)?;
    if amount > spendable(vault)? {
        return Err(Fault::InsufficientFunds.into());
    }
    let destination_balance = recipient
        .lamports()
        .checked_add(amount)
        .ok_or_else(overflow)?;
    let vault_balance = vault.lamports().checked_sub(amount).ok_or_else(overflow)?;
    **vault.try_borrow_mut_lamports()? = vault_balance;
    **recipient.try_borrow_mut_lamports()? = destination_balance;
    Ok(())
}

fn routine_allowed(vault: &Vault, recipient: &Pubkey, amount: u64, day: i64) -> bool {
    let spent = if vault.spending_day == day {
        vault.routine_spent
    } else {
        0
    };
    *recipient == vault.policy.known_recipient
        && amount <= vault.policy.payment_limit
        && amount <= vault.policy.daily_limit.saturating_sub(spent)
}

fn process_instruction(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    input: &[u8],
) -> ProgramResult {
    let action = Action::try_from_slice(input).map_err(|_| ProgramError::InvalidInstructionData)?;
    let accounts = &mut accounts.iter();
    let actor = next_account_info(accounts)?;
    let vault_account = next_account_info(accounts)?;
    if !actor.is_signer {
        return Err(Fault::Unauthorized.into());
    }
    let now = Clock::get()?.unix_timestamp;
    let day = now.div_euclid(DAY);

    if let Action::Initialize(policy) = action {
        require_wallet(actor, vault_account.key)?;
        policy.validate(actor.key)?;
        create_pda(
            actor,
            vault_account,
            next_account_info(accounts)?,
            program_id,
            &[VAULT, actor.key.as_ref()],
            VAULT_SIZE,
        )?;
        return store(
            vault_account,
            &Vault {
                tag: VAULT_TAG,
                owner: *actor.key,
                version: 1,
                next_id: 0,
                pending_policy: policy.clone(),
                policy,
                contact_active: false,
                invitation_expires: after(now, INVITATION_TTL)?,
                spending_day: day,
                routine_spent: 0,
                policy_available_at: 0,
                exit_available_at: 0,
                exit_amount: 0,
            },
        );
    }

    let mut vault: Vault = load(vault_account, program_id)?;
    if vault.tag != VAULT_TAG {
        return Err(Fault::InvalidAccount.into());
    }
    let (expected, _) = Pubkey::find_program_address(&[VAULT, vault.owner.as_ref()], program_id);
    require_address(vault_account, &expected)?;

    match action {
        Action::Initialize(_) => return Err(ProgramError::InvalidInstructionData),
        Action::AcceptContact { version } => {
            require_signer(actor, &vault.policy.contact)?;
            if vault.version != version {
                return Err(Fault::PolicyChanged.into());
            }
            if vault.contact_active {
                return Err(Fault::Closed.into());
            }
            if now >= vault.invitation_expires {
                return Err(Fault::Expired.into());
            }
            vault.contact_active = true;
        }
        Action::Request {
            id,
            amount,
            version,
        } => {
            require_signer(actor, &vault.owner)?;
            if version != vault.version {
                return Err(Fault::PolicyChanged.into());
            }
            if id != vault.next_id || amount == 0 {
                return Err(Fault::InvalidRequest.into());
            }
            if amount > spendable(vault_account)? {
                return Err(Fault::InsufficientFunds.into());
            }
            let request = next_account_info(accounts)?;
            let recipient = next_account_info(accounts)?;
            require_wallet(recipient, vault_account.key)?;
            let needs_review = !routine_allowed(&vault, recipient.key, amount, day);
            if needs_review && !vault.contact_active {
                return Err(Fault::ContactInactive.into());
            }
            create_pda(
                actor,
                request,
                next_account_info(accounts)?,
                program_id,
                &[REQUEST, vault_account.key.as_ref(), &id.to_le_bytes()],
                REQUEST_SIZE,
            )?;
            store(
                request,
                &Payment {
                    tag: REQUEST_TAG,
                    vault: *vault_account.key,
                    recipient: *recipient.key,
                    id,
                    amount,
                    policy_version: version,
                    needs_review,
                    status: Status::Pending,
                    created_at: now,
                    execute_after: after(
                        now,
                        if needs_review {
                            i64::from(vault.policy.cooldown_seconds)
                        } else {
                            0
                        },
                    )?,
                    expires_at: after(now, PAYMENT_TTL)?,
                },
            )?;
            vault.next_id = id.checked_add(1).ok_or_else(overflow)?;
        }
        Action::Approve | Action::Decline | Action::Cancel | Action::Execute => {
            let request_account = next_account_info(accounts)?;
            let mut request: Payment = load(request_account, program_id)?;
            let (expected, _) = Pubkey::find_program_address(
                &[
                    REQUEST,
                    vault_account.key.as_ref(),
                    &request.id.to_le_bytes(),
                ],
                program_id,
            );
            require_address(request_account, &expected)?;
            if request.tag != REQUEST_TAG || request.vault != *vault_account.key {
                return Err(Fault::InvalidAccount.into());
            }
            if !matches!(request.status, Status::Pending | Status::Approved) {
                return Err(Fault::Closed.into());
            }
            if !matches!(action, Action::Cancel) {
                if request.policy_version != vault.version {
                    return Err(Fault::PolicyChanged.into());
                }
                if now >= request.expires_at {
                    return Err(Fault::Expired.into());
                }
            }
            match action {
                Action::Approve | Action::Decline => {
                    require_signer(actor, &vault.policy.contact)?;
                    if !vault.contact_active
                        || !request.needs_review
                        || request.status != Status::Pending
                    {
                        return Err(Fault::InvalidRequest.into());
                    }
                    request.status = if matches!(action, Action::Approve) {
                        Status::Approved
                    } else {
                        Status::Declined
                    };
                }
                Action::Cancel => {
                    require_signer(actor, &vault.owner)?;
                    request.status = Status::Cancelled;
                }
                Action::Execute => {
                    require_signer(actor, &vault.owner)?;
                    if request.needs_review && request.status != Status::Approved {
                        return Err(Fault::ReviewRequired.into());
                    }
                    if now < request.execute_after {
                        return Err(Fault::TooEarly.into());
                    }
                    let recipient = next_account_info(accounts)?;
                    require_address(recipient, &request.recipient)?;
                    if !request.needs_review {
                        if !routine_allowed(&vault, recipient.key, request.amount, day) {
                            return Err(Fault::RoutineBudget.into());
                        }
                        if vault.spending_day != day {
                            vault.spending_day = day;
                            vault.routine_spent = 0;
                        }
                        vault.routine_spent = vault
                            .routine_spent
                            .checked_add(request.amount)
                            .ok_or_else(overflow)?;
                        store(vault_account, &vault)?;
                    }
                    pay(vault_account, recipient, request.amount)?;
                    request.status = Status::Executed;
                }
                _ => return Err(ProgramError::InvalidInstructionData),
            }
            return store(request_account, &request);
        }
        Action::SchedulePolicy(policy) => {
            require_signer(actor, &vault.owner)?;
            if vault.policy_available_at != 0 {
                return Err(Fault::ChangePending.into());
            }
            policy.validate(actor.key)?;
            vault.pending_policy = policy;
            vault.policy_available_at = after(now, CHANGE_DELAY)?;
        }
        Action::CancelPolicy => {
            require_signer(actor, &vault.owner)?;
            if vault.policy_available_at == 0 {
                return Err(Fault::InvalidRequest.into());
            }
            vault.policy_available_at = 0;
            vault.pending_policy = vault.policy.clone();
        }
        Action::ApplyPolicy => {
            require_signer(actor, &vault.owner)?;
            if vault.policy_available_at == 0 || now < vault.policy_available_at {
                return Err(Fault::TooEarly.into());
            }
            vault.contact_active =
                vault.contact_active && vault.policy.contact == vault.pending_policy.contact;
            vault.policy = vault.pending_policy.clone();
            vault.policy_available_at = 0;
            vault.version = vault.version.checked_add(1).ok_or_else(overflow)?;
            vault.invitation_expires = after(now, INVITATION_TTL)?;
        }
        Action::ScheduleExit { amount } => {
            require_signer(actor, &vault.owner)?;
            if vault.exit_available_at != 0 {
                return Err(Fault::ChangePending.into());
            }
            if amount == 0 || amount > spendable(vault_account)? {
                return Err(Fault::InsufficientFunds.into());
            }
            vault.exit_amount = amount;
            vault.exit_available_at = after(now, CHANGE_DELAY)?;
        }
        Action::CancelExit | Action::ExecuteExit => {
            require_signer(actor, &vault.owner)?;
            if vault.exit_available_at == 0 {
                return Err(Fault::InvalidRequest.into());
            }
            if matches!(action, Action::ExecuteExit) {
                if now < vault.exit_available_at {
                    return Err(Fault::TooEarly.into());
                }
                pay(vault_account, actor, vault.exit_amount)?;
            }
            vault.exit_amount = 0;
            vault.exit_available_at = 0;
        }
    }

    store(vault_account, &vault)
}
