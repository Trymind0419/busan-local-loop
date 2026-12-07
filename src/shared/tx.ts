// 명령·거래 조립 (onchain_program §10.2). 스크립트·테스트·웹 서버·가게 화면이 같은 함수를 쓴다.
// 브라우저에서도 쓰므로 fs를 쓰지 않는다. 금액·주문 ID는 bigint로 받고 Anchor에 넘길 때만 BN으로 바꾼다.
// @anchor-lang/core는 CJS라 값은 기본 가져오기로 받는다 (Node ESM에서 이름 가져오기가 BN을 못 찾는다).
import anchor from "@anchor-lang/core";
import type { AnchorProvider as AnchorProviderT, Program as ProgramT } from "@anchor-lang/core";
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import idl from "./idl/ad_vault.json" with { type: "json" };
import type { AdVault } from "./idl/ad_vault";
import { SYSTEM_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from "./constants";
import {
  configPda,
  creatorPda,
  creatorTokenPda,
  orderPda,
  paymentAta,
  pointsPda,
  vaultPda,
  vaultTokenPda,
  visitPda,
} from "./pda";

const { AnchorProvider, BN, Program } = anchor;

export type AdVaultProgram = ProgramT<AdVault>;

/** 온체인 Config에서 읽은 값 (Anchor 클라이언트의 `program.account.config.fetch` 결과와 같은 이름). */
export interface ConfigAccounts {
  authority: PublicKey;
  paymentMint: PublicKey;
  platformToken: PublicKey;
  pointReserveToken: PublicKey;
}

/** 서명 능력이 없는 지갑 — 거래 조립(.instruction())과 계정 조회 전용. */
const READ_ONLY_WALLET = {
  publicKey: PublicKey.default,
  signTransaction: async <T>(tx: T) => tx,
  signAllTransactions: async <T>(txs: T[]) => txs,
};

/** IDL로 Program 객체를 만든다. wallet을 주면 그 지갑으로 서명·전송하는 provider가 된다. */
export function makeProgram(connection: Connection, wallet?: AnchorProviderT["wallet"]): AdVaultProgram {
  const provider = new AnchorProvider(connection, wallet ?? (READ_ONLY_WALLET as never), {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  return new Program<AdVault>(idl as unknown as AdVault, provider);
}

export const bn = (v: bigint | number) => new BN(v.toString());

export interface PayParams {
  program: AdVaultProgram;
  orderId: bigint;
  amount: bigint;
  expiresAt: number;
  onCourse: boolean;
  expectReward: boolean;
  tourist: PublicKey;
  merchant: PublicKey;
  merchantReceiveToken: PublicKey;
  creator: PublicKey;
  config: ConfigAccounts;
}

/** `pay` 명령 — 계정 18개를 PAY_ACCOUNT_ORDER 순서로 전부 직접 넣는다 (accountsStrict). */
export async function buildPayInstruction(p: PayParams): Promise<TransactionInstruction> {
  const pid = p.program.programId;
  return p.program.methods
    .pay(bn(p.orderId), bn(p.amount), bn(p.expiresAt), p.onCourse, p.expectReward)
    .accountsStrict({
      tourist: p.tourist,
      platformSigner: p.config.authority,
      config: configPda(pid)[0],
      merchant: p.merchant,
      merchantVault: vaultPda(p.merchant, pid)[0],
      vaultToken: vaultTokenPda(p.merchant, pid)[0],
      touristToken: paymentAta(p.tourist, p.config.paymentMint),
      merchantReceiveToken: p.merchantReceiveToken,
      paymentMint: p.config.paymentMint,
      creatorEscrow: creatorPda(p.creator, pid)[0],
      creatorToken: creatorTokenPda(p.creator, pid)[0],
      pointReserveToken: p.config.pointReserveToken,
      platformToken: p.config.platformToken,
      touristPoints: pointsPda(p.tourist, pid)[0],
      visitRecord: visitPda(p.merchant, p.tourist, pid)[0],
      orderRecord: orderPda(p.merchant, p.orderId, pid)[0],
      tokenProgram: TOKEN_2022_PROGRAM_ID,
      systemProgram: SYSTEM_PROGRAM_ID,
    })
    .instruction();
}

/**
 * legacy 거래 (fee payer = tourist, 명령은 pay 하나). 서명하지 않는다 —
 * 공동 서명은 서버가, 관광객 서명은 지갑이 한다.
 */
export async function buildPayTransaction(p: PayParams, recentBlockhash: string): Promise<Transaction> {
  const ix = await buildPayInstruction(p);
  const tx = new Transaction({ feePayer: p.tourist, recentBlockhash });
  tx.add(ix);
  return tx;
}

export interface DepositParams {
  program: AdVaultProgram;
  merchant: PublicKey;
  amount: bigint;
  config: Pick<ConfigAccounts, "paymentMint">;
}

export async function buildDepositInstruction(p: DepositParams): Promise<TransactionInstruction> {
  const pid = p.program.programId;
  return p.program.methods
    .deposit(bn(p.amount))
    .accountsStrict({
      merchant: p.merchant,
      config: configPda(pid)[0],
      merchantVault: vaultPda(p.merchant, pid)[0],
      vaultToken: vaultTokenPda(p.merchant, pid)[0],
      merchantToken: paymentAta(p.merchant, p.config.paymentMint),
      paymentMint: p.config.paymentMint,
      tokenProgram: TOKEN_2022_PROGRAM_ID,
      systemProgram: SYSTEM_PROGRAM_ID,
    })
    .instruction();
}

export interface WithdrawParams {
  program: AdVaultProgram;
  /** 금고 주인 (금고 PDA 시드). */
  merchant: PublicKey;
  amount: bigint;
  config: Pick<ConfigAccounts, "paymentMint">;
  /** 프로그램의 merchant 서명자 자리에 들어갈 키 (기본 merchant). 시연 5-1은 platform. */
  signer?: PublicKey;
  /** 받을 토큰 계정 (기본 paymentAta(signer, paymentMint)). */
  receiveToken?: PublicKey;
}

export async function buildWithdrawInstruction(p: WithdrawParams): Promise<TransactionInstruction> {
  const pid = p.program.programId;
  const signer = p.signer ?? p.merchant;
  return p.program.methods
    .withdraw(bn(p.amount))
    .accountsStrict({
      merchant: signer,
      merchantVault: vaultPda(p.merchant, pid)[0],
      vaultToken: vaultTokenPda(p.merchant, pid)[0],
      merchantReceiveToken: p.receiveToken ?? paymentAta(signer, p.config.paymentMint),
      paymentMint: p.config.paymentMint,
      config: configPda(pid)[0],
      tokenProgram: TOKEN_2022_PROGRAM_ID,
    })
    .instruction();
}

/** 운영자용: init_config. platformToken은 운영자 지갑의 ATA다. */
export async function buildInitConfigInstruction(p: {
  program: AdVaultProgram;
  authority: PublicKey;
  paymentMint: PublicKey;
  platformToken: PublicKey;
  adFeeBps: number;
  creatorBps: number;
  pointBps: number;
  pointReserveToken: PublicKey;
}): Promise<TransactionInstruction> {
  const pid = p.program.programId;
  return p.program.methods
    .initConfig(p.adFeeBps, p.creatorBps, p.pointBps)
    .accountsStrict({
      authority: p.authority,
      config: configPda(pid)[0],
      paymentMint: p.paymentMint,
      platformToken: p.platformToken,
      pointReserveToken: p.pointReserveToken,
      tokenProgram: TOKEN_2022_PROGRAM_ID,
      systemProgram: SYSTEM_PROGRAM_ID,
    })
    .instruction();
}

/** 운영자용: register_creator. */
export async function buildRegisterCreatorInstruction(p: {
  program: AdVaultProgram;
  authority: PublicKey;
  creator: PublicKey;
  paymentMint: PublicKey;
}): Promise<TransactionInstruction> {
  const pid = p.program.programId;
  return p.program.methods
    .registerCreator()
    .accountsStrict({
      authority: p.authority,
      config: configPda(pid)[0],
      creator: p.creator,
      creatorEscrow: creatorPda(p.creator, pid)[0],
      creatorToken: creatorTokenPda(p.creator, pid)[0],
      paymentMint: p.paymentMint,
      tokenProgram: TOKEN_2022_PROGRAM_ID,
      systemProgram: SYSTEM_PROGRAM_ID,
    })
    .instruction();
}
