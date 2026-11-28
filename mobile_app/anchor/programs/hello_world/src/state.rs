use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Drop {
    pub creator: Pubkey,
    pub drop_id: u64,
    #[max_len(128)]
    pub cid: String,
    pub geohash: [u8; 7],
    pub location_commitment: [u8; 32],
    pub price: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct UnlockReceipt {
    pub drop: Pubkey,
    pub payer: Pubkey,
    pub bump: u8,
}
