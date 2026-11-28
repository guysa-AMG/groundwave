use anchor_lang::prelude::*;

use crate::{constants::DROP_SEED, error::ErrorCode, state::Drop};

#[derive(Accounts)]
#[instruction(drop_id: u64)]
pub struct CreateDrop<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + Drop::INIT_SPACE,
        seeds = [DROP_SEED, creator.key().as_ref(), &drop_id.to_le_bytes()],
        bump
    )]
    pub drop: Account<'info, Drop>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_drop(
    ctx: Context<CreateDrop>,
    drop_id: u64,
    cid: String,
    geohash: [u8; 7],
    location_commitment: [u8; 32],
    price: u64,
) -> Result<()> {
    require!(cid.len() <= 128, ErrorCode::InvalidCid);
    require!(geohash.len() == 7, ErrorCode::InvalidGeohash);
    require!(price > 0, ErrorCode::InvalidPrice);

    let drop = &mut ctx.accounts.drop;
    drop.creator = ctx.accounts.creator.key();
    drop.drop_id = drop_id;
    drop.cid = cid;
    drop.geohash = geohash;
    drop.location_commitment = location_commitment;
    drop.price = price;
    drop.bump = ctx.bumps.drop;
    Ok(())
}
