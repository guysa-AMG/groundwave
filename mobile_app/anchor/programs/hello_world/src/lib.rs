pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("BneHHhN7nSXgjZytQWLsi1TRY7xMz83FxpkKgoCb1n2d");

#[program]
pub mod hello_world {
    use super::*;

    pub fn create_drop(
        ctx: Context<CreateDrop>,
        drop_id: u64,
        cid: String,
        geohash: [u8; 7],
        location_commitment: [u8; 32],
        price: u64,
    ) -> Result<()> {
        crate::instructions::create_drop::handle_create_drop(
            ctx,
            drop_id,
            cid,
            geohash,
            location_commitment,
            price,
        )
    }

    pub fn unlock(ctx: Context<Unlock>) -> Result<()> {
        crate::instructions::unlock::handle_unlock(ctx)
    }
}
