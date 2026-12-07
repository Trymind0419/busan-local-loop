import assert from "node:assert/strict";
import { test } from "node:test";
import { Connection, Keypair } from "@solana/web3.js";
import { ERROR_CODES, PAY_ACCOUNT_ORDER } from "../../shared/constants";
import idl from "../../shared/idl/ad_vault.json" with { type: "json" };
import { paymentAta } from "../../shared/pda";
import {
  buildDepositInstruction,
  buildPayInstruction,
  buildPayTransaction,
  buildWithdrawInstruction,
  makeProgram,
  type PayParams,
} from "../../shared/tx";

const program = makeProgram(new Connection("http://127.0.0.1:1")); // 연결하지 않는다
const kp = () => Keypair.generate().publicKey;

const platform = kp();
const mint = kp();
const config = { authority: platform, paymentMint: mint, platformToken: kp(), pointReserveToken: kp() };
const tourist = kp();
const merchant = kp();
const creator = kp();

const pay: PayParams = {
  program,
  orderId: 1796633400123000n,
  amount: 30_000n,
  expiresAt: 1796633700,
  onCourse: true,
  expectReward: true,
  tourist,
  merchant,
  merchantReceiveToken: paymentAta(merchant, mint),
  creator,
  config,
};

test("pay 거래 직렬화 길이는 정확히 829바이트 (≤ 1,100)", async () => {
  const tx = await buildPayTransaction(pay, "11111111111111111111111111111111");
  const bytes = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
  assert.equal(bytes.length, 829);
  assert.ok(bytes.length <= 1_100);
  assert.equal(tx.signatures.length, 2); // tourist + platform_signer
});

test("pay 계정 18개의 순서·mut·signer가 PAY_ACCOUNT_ORDER·§3.4와 같다", async () => {
  const ix = await buildPayInstruction(pay);
  assert.equal(ix.keys.length, 18);
  const pdaIx = (idl as { instructions: { name: string; accounts: { name: string; writable?: boolean; signer?: boolean }[] }[] }).instructions.find((i) => i.name === "pay")!;
  assert.deepEqual(pdaIx.accounts.map((a) => a.name), [...PAY_ACCOUNT_ORDER]);
  const mutable = new Set([
    "tourist", "merchant_vault", "vault_token", "tourist_token", "merchant_receive_token",
    "creator_escrow", "creator_token", "point_reserve_token", "platform_token",
    "tourist_points", "visit_record", "order_record",
  ]);
  const signers = new Set(["tourist", "platform_signer"]);
  ix.keys.forEach((k, i) => {
    const name = PAY_ACCOUNT_ORDER[i];
    assert.equal(k.isWritable, mutable.has(name), `${name} writable`);
    assert.equal(k.isSigner, signers.has(name), `${name} signer`);
  });
  assert.equal(ix.keys[0].pubkey.toBase58(), tourist.toBase58());
  assert.equal(ix.keys[1].pubkey.toBase58(), platform.toBase58());
  assert.equal(ix.keys[6].pubkey.toBase58(), paymentAta(tourist, mint).toBase58()); // tourist_token
});

test("IDL 오류 코드가 ERROR_CODES(§5)와 같은 순서·이름", () => {
  const errors = (idl as { errors: { code: number; name: string }[] }).errors;
  assert.equal(errors.length, 10);
  for (const e of errors) assert.equal((ERROR_CODES as Record<number, string>)[e.code], e.name);
});

test("IDL 명령은 5개 (init_config, register_creator, deposit, pay, withdraw)", () => {
  const names = (idl as { instructions: { name: string }[] }).instructions.map((i) => i.name).sort();
  assert.deepEqual(names, ["deposit", "init_config", "pay", "register_creator", "withdraw"]);
});

test("deposit·withdraw 거래 크기 (가게 = fee payer)", async () => {
  const { Transaction } = await import("@solana/web3.js");
  const dep = new Transaction({ feePayer: merchant, recentBlockhash: "11111111111111111111111111111111" });
  dep.add(await buildDepositInstruction({ program, merchant, amount: 100_000n, config }));
  assert.equal(dep.serialize({ requireAllSignatures: false, verifySignatures: false }).length, 417);

  const wd = new Transaction({ feePayer: merchant, recentBlockhash: "11111111111111111111111111111111" });
  wd.add(await buildWithdrawInstruction({ program, merchant, amount: 1_500n, config }));
  assert.equal(wd.serialize({ requireAllSignatures: false, verifySignatures: false }).length, 384);
});

test("withdraw: signer·receiveToken 재정의 (시연 5-1 플랫폼 시도)", async () => {
  const platformAta = paymentAta(platform, mint);
  const ix = await buildWithdrawInstruction({
    program, merchant, amount: 1n, config, signer: platform, receiveToken: platformAta,
  });
  const names = ["merchant", "merchant_vault", "vault_token", "merchant_receive_token", "payment_mint", "config", "token_program"];
  assert.equal(ix.keys[0].pubkey.toBase58(), platform.toBase58());
  assert.equal(ix.keys[0].isSigner, true);
  assert.equal(ix.keys[3].pubkey.toBase58(), platformAta.toBase58());
  assert.equal(ix.keys.length, names.length);
  // 금고 PDA는 signer가 아니라 merchant(금고 주인) 기준
  const base = await buildWithdrawInstruction({ program, merchant, amount: 1n, config });
  assert.equal(ix.keys[1].pubkey.toBase58(), base.keys[1].pubkey.toBase58());
});
