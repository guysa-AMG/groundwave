use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};

use crate::{
    constants::UNLOCK_SEED,
    state::{Drop, UnlockReceipt},
};

#[derive(Accounts)]
pub struct Unlock<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: Destination is validated against the Drop creator.
    #[account(mut)]
    pub creator: UncheckedAccount<'info>,
    #[account(
        constraint = drop.creator == creator.key()
    )]
    pub drop: Account<'info, Drop>,
    #[account(
        init,
        payer = payer,
        space = 8 + UnlockReceipt::INIT_SPACE,
        seeds = [UNLOCK_SEED, drop.key().as_ref(), payer.key().as_ref()],
        bump
    )]
    pub receipt: Account<'info, UnlockReceipt>,
    pub system_program: Program<'info, System>,
}

pub fn handle_unlock(ctx: Context<Unlock>) -> Result<()> {
    let cpi_accounts = Transfer {
        from: ctx.accounts.payer.to_account_info(),
        to: ctx.accounts.creator.to_account_info(),
    };
    transfer(
        CpiContext::new(anchor_lang::system_program::ID, cpi_accounts),
        ctx.accounts.drop.price,
    )?;

    let receipt = &mut ctx.accounts.receipt;
    receipt.drop = ctx.accounts.drop.key();
    receipt.payer = ctx.accounts.payer.key();
    receipt.bump = ctx.bumps.receipt;
    Ok(())
}
