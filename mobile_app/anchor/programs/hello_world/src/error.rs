use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Drop ID overflow")]
    DropIdOverflow,
    #[msg("Geohash must contain exactly 7 bytes")]
    InvalidGeohash,
    #[msg("CID is too long")]
    InvalidCid,
    #[msg("Unlock price must be greater than zero")]
    InvalidPrice,
}
