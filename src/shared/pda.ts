// PDA·ATA 주소 계산 (onchain_program §10.2). 모두 [주소, bump]를 돌려준다 (paymentAta·orderIdSeed 제외).
import { PublicKey } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  PROGRAM_ID,
  SEEDS,
  TOKEN_2022_PROGRAM_ID,
} from "./constants";

const enc = (s: string) => new TextEncoder().encode(s);

/** u64 little-endian 8바이트. JS number로 받지 않는다. */
export function orderIdSeed(orderId: bigint | string): Uint8Array {
  const id = typeof orderId === "string" ? BigInt(orderId) : orderId;
  if (id < 0n || id > 0xffff_ffff_ffff_ffffn) throw new RangeError("order_id는 u64 범위여야 한다");
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, id, true);
  return out;
}

export const configPda = (programId = PROGRAM_ID) =>
  PublicKey.findProgramAddressSync([enc(SEEDS.config)], programId);

export const vaultPda = (merchant: PublicKey, programId = PROGRAM_ID) =>
  PublicKey.findProgramAddressSync([enc(SEEDS.vault), merchant.toBytes()], programId);

export const vaultTokenPda = (merchant: PublicKey, programId = PROGRAM_ID) =>
  PublicKey.findProgramAddressSync([enc(SEEDS.vault_token), merchant.toBytes()], programId);

export const visitPda = (merchant: PublicKey, tourist: PublicKey, programId = PROGRAM_ID) =>
  PublicKey.findProgramAddressSync(
    [enc(SEEDS.visit), merchant.toBytes(), tourist.toBytes()],
    programId,
  );

export const orderPda = (merchant: PublicKey, orderId: bigint | string, programId = PROGRAM_ID) =>
  PublicKey.findProgramAddressSync(
    [enc(SEEDS.order), merchant.toBytes(), orderIdSeed(orderId)],
    programId,
  );

export const pointsPda = (tourist: PublicKey, programId = PROGRAM_ID) =>
  PublicKey.findProgramAddressSync([enc(SEEDS.points), tourist.toBytes()], programId);

export const creatorPda = (creator: PublicKey, programId = PROGRAM_ID) =>
  PublicKey.findProgramAddressSync([enc(SEEDS.creator), creator.toBytes()], programId);

export const creatorTokenPda = (creator: PublicKey, programId = PROGRAM_ID) =>
  PublicKey.findProgramAddressSync([enc(SEEDS.creator_token), creator.toBytes()], programId);

export const pointReservePda = (programId = PROGRAM_ID) =>
  PublicKey.findProgramAddressSync([enc(SEEDS.point_reserve)], programId);

/** 연결 토큰 계정(ATA) 주소. 토큰 프로그램은 Token-2022로 계산한다. */
export function paymentAta(owner: PublicKey, mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [owner.toBytes(), TOKEN_2022_PROGRAM_ID.toBytes(), mint.toBytes()],
    ASSOCIATED_TOKEN_PROGRAM_ID,
  )[0];
}
