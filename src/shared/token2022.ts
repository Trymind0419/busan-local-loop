// Token-2022(확장 없음, decimals 0) 최소 명령 조립 — @solana/spl-token을 쓰지 않는다.
// 이유: spl-token → bigint-buffer 네이티브 애드온이 Node 24에서 프로세스 종료 때 `free(): invalid pointer`로 죽는다 (종료 코드 134).
// 브라우저에서도 쓸 수 있다 (fs 없음).
import { Connection, PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, SYSTEM_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from "./constants";
import { paymentAta } from "./pda";

/** 확장 없는 Mint 계정 크기. */
export const MINT_SIZE = 82;
/** 확장 없는 토큰 계정 크기 (`vault_token` 등 PDA 토큰 계정도 165). */
export const TOKEN_ACCOUNT_SIZE = 165;

/** 민트 계정 생성 + InitializeMint2 (mint authority만 지정, freeze authority 없음). */
export function createMintInstructions(p: {
  payer: PublicKey;
  mint: PublicKey;
  decimals: number;
  mintAuthority: PublicKey;
  lamports: number;
}): TransactionInstruction[] {
  const data = Buffer.alloc(67);
  data[0] = 20; // InitializeMint2
  data[1] = p.decimals;
  p.mintAuthority.toBuffer().copy(data, 2);
  data[34] = 0; // freeze authority: None
  return [
    SystemProgram.createAccount({
      fromPubkey: p.payer,
      newAccountPubkey: p.mint,
      lamports: p.lamports,
      space: MINT_SIZE,
      programId: TOKEN_2022_PROGRAM_ID,
    }),
    new TransactionInstruction({
      programId: TOKEN_2022_PROGRAM_ID,
      keys: [{ pubkey: p.mint, isSigner: false, isWritable: true }],
      data: data.subarray(0, 35),
    }),
  ];
}

/** 연결 토큰 계정(ATA) 만들기 — 이미 있으면 건너뛴다 (CreateIdempotent). */
export function createAtaIdempotentInstruction(p: {
  payer: PublicKey;
  owner: PublicKey;
  mint: PublicKey;
}): TransactionInstruction {
  return new TransactionInstruction({
    programId: ASSOCIATED_TOKEN_PROGRAM_ID,
    keys: [
      { pubkey: p.payer, isSigner: true, isWritable: true },
      { pubkey: paymentAta(p.owner, p.mint), isSigner: false, isWritable: true },
      { pubkey: p.owner, isSigner: false, isWritable: false },
      { pubkey: p.mint, isSigner: false, isWritable: false },
      { pubkey: SYSTEM_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: Buffer.from([1]),
  });
}

/** MintTo (decimals 0이라 금액 = 토큰 개수). */
export function mintToInstruction(p: {
  mint: PublicKey;
  destination: PublicKey;
  authority: PublicKey;
  amount: bigint;
}): TransactionInstruction {
  const data = Buffer.alloc(9);
  data[0] = 7;
  data.writeBigUInt64LE(p.amount, 1);
  return new TransactionInstruction({
    programId: TOKEN_2022_PROGRAM_ID,
    keys: [
      { pubkey: p.mint, isSigner: false, isWritable: true },
      { pubkey: p.destination, isSigner: false, isWritable: true },
      { pubkey: p.authority, isSigner: true, isWritable: false },
    ],
    data,
  });
}

export interface TokenAccountInfo {
  mint: PublicKey;
  owner: PublicKey;
  amount: bigint;
  programOwner: PublicKey;
}

/** 토큰 계정 데이터(앞 72바이트)를 읽는다. 없으면 null. */
export async function readTokenAccount(connection: Connection, address: PublicKey): Promise<TokenAccountInfo | null> {
  const info = await connection.getAccountInfo(address, "confirmed");
  if (!info) return null;
  const d = info.data;
  return {
    mint: new PublicKey(d.subarray(0, 32)),
    owner: new PublicKey(d.subarray(32, 64)),
    amount: d.readBigUInt64LE(64),
    programOwner: info.owner,
  };
}

/** 토큰 잔액 (계정이 없으면 0n). */
export async function tokenBalance(connection: Connection, address: PublicKey): Promise<bigint> {
  return (await readTokenAccount(connection, address))?.amount ?? 0n;
}

export interface MintInfo {
  mintAuthority: PublicKey | null;
  supply: bigint;
  decimals: number;
  freezeAuthority: PublicKey | null;
  programOwner: PublicKey;
  dataLength: number;
}

export async function readMint(connection: Connection, address: PublicKey): Promise<MintInfo | null> {
  const info = await connection.getAccountInfo(address, "confirmed");
  if (!info) return null;
  const d = info.data;
  const hasAuth = d.readUInt32LE(0) === 1;
  const hasFreeze = d.readUInt32LE(46) === 1;
  return {
    mintAuthority: hasAuth ? new PublicKey(d.subarray(4, 36)) : null,
    supply: d.readBigUInt64LE(36),
    decimals: d[44],
    freezeAuthority: hasFreeze ? new PublicKey(d.subarray(50, 82)) : null,
    programOwner: info.owner,
    dataLength: d.length,
  };
}
