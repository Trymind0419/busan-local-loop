import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair, PublicKey } from "@solana/web3.js";
import { ERROR_CODES, ERROR_NAME_TO_CODE, SEED_TARGETS } from "../../shared/constants";
import { GENESIS_DEVNET, GENESIS_MAINNET, parseCluster, resolveFromRoot } from "../../shared/env";
import { createAtaIdempotentInstruction, createMintInstructions, mintToInstruction } from "../../shared/token2022";
import { base58Encode, parseArgs, UsageError } from "../../scripts/lib";

test("base58Encode: 알려진 값 (hello world, 앞쪽 0바이트)", () => {
  assert.equal(base58Encode(Buffer.from("hello world")), "StV1DL6CwTryKyV");
  assert.equal(base58Encode(Uint8Array.from([0, 0, 1])), "112");
  const pk = Keypair.generate().publicKey;
  assert.equal(base58Encode(pk.toBytes()), pk.toBase58());
});

test("parseArgs: 알려진 인자만, -- 는 무시", () => {
  const a = parseArgs(["--", "--cluster", "devnet", "--dry-run", "--new-cast"]);
  assert.deepEqual(a, { cluster: "devnet", dryRun: true, dbOnly: false, newCast: true });
  assert.throws(() => parseArgs(["--bogus"]), UsageError);
  assert.throws(() => parseArgs(["--cluster", "mainnet"]));
});

test("env: 클러스터 이름·경로·genesis 상수", () => {
  assert.equal(parseCluster(undefined), "localnet");
  assert.equal(parseCluster("devnet"), "devnet");
  assert.equal(resolveFromRoot("/abs/x", "/root"), "/abs/x");
  assert.equal(resolveFromRoot(".keys", "/root"), "/root/.keys");
  assert.equal(GENESIS_MAINNET, "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d");
  assert.equal(GENESIS_DEVNET, "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG");
});

test("ERROR_CODES·SEED_TARGETS 값", () => {
  assert.equal(ERROR_NAME_TO_CODE.InsufficientVaultBalance, 6002);
  assert.equal(ERROR_NAME_TO_CODE.Unauthorized, 6006);
  assert.equal(Object.keys(ERROR_CODES).length, 10);
  assert.equal(SEED_TARGETS.merchant_a.token, 100_000);
  assert.equal(SEED_TARGETS.tourist_1.token, 40_000);
  assert.equal(SEED_TARGETS.tourist_2.token, 20_000);
});

test("token2022 명령 조립: 프로그램·데이터 모양", () => {
  const k = () => Keypair.generate().publicKey;
  const [payer, mint, auth] = [k(), k(), k()];
  const [create, init] = createMintInstructions({ payer, mint, decimals: 0, mintAuthority: auth, lamports: 1 });
  assert.equal(create.programId.toBase58(), "11111111111111111111111111111111");
  assert.equal(init.programId.toBase58(), "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
  assert.equal(init.data.length, 35);
  assert.equal(init.data[0], 20);
  assert.equal(init.data[1], 0);
  assert.equal(init.data[34], 0); // freeze authority 없음
  const mt = mintToInstruction({ mint, destination: k(), authority: auth, amount: 40_000n });
  assert.equal(mt.data[0], 7);
  assert.equal(mt.data.readBigUInt64LE(1), 40_000n);
  const ata = createAtaIdempotentInstruction({ payer, owner: k(), mint });
  assert.deepEqual([...ata.data], [1]);
  assert.equal(ata.keys.length, 6);
  void PublicKey;
});
