import assert from "node:assert/strict";
import { test } from "node:test";
import { PublicKey } from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, PROGRAM_ID, SEEDS, TOKEN_2022_PROGRAM_ID } from "../../shared/constants";
import * as P from "../../shared/pda";

// 고정 지갑 (.keys 시연 지갑의 공개키 — 공개 주소다)
const merchant = new PublicKey("BFJtt6ZBhZBJYYtD3ULQSViYtuD2EUCCh9PiWXcmLR6P");
const tourist = new PublicKey("8vCxGR9uMuXtaKTx4p6JdhuDGTXeMRLAu3FPmeXZ3Jj7");
const creator = new PublicKey("72hzoRc8SSkNJjUEDTnwJ9c9pcgXaSWrfd1mGZjRuPFz");
const mint = new PublicKey("EEZVsuJh5vQyKH547uGt6C5CFjG1oVJsYz2buKBKW4GU");

test("orderIdSeed: u64 little-endian 8바이트 (설계 문서의 맞춤 확인값)", () => {
  assert.equal(Buffer.from(P.orderIdSeed(1796633400123000n)).toString("hex"), "781e9b4f07620600");
  assert.equal(Buffer.from(P.orderIdSeed("1796633400123000")).toString("hex"), "781e9b4f07620600");
  assert.equal(Buffer.from(P.orderIdSeed(1n)).toString("hex"), "0100000000000000");
  assert.equal(Buffer.from(P.orderIdSeed(0xffff_ffff_ffff_ffffn)).toString("hex"), "ffffffffffffffff");
  assert.throws(() => P.orderIdSeed(1n << 64n), RangeError);
  assert.throws(() => P.orderIdSeed(-1n), RangeError);
});

test("SEEDS는 §2.1과 글자 하나까지 같다", () => {
  assert.deepEqual(SEEDS, {
    config: "config",
    vault: "vault",
    vault_token: "vault_token",
    visit: "visit",
    order: "order",
    points: "points",
    creator: "creator",
    creator_token: "creator_token",
    point_reserve: "point_reserve",
  });
});

test("고정 지갑의 PDA 주소가 고정값과 같다 (프로그램 주소가 바뀌면 깨진다)", () => {
  assert.equal(PROGRAM_ID.toBase58(), "AM1eBKjrPemS5bfFmHWBaRe7NrUxZVbAQn4rfJSW4YzA");
  assert.equal(P.configPda()[0].toBase58(), "CUuemSiQRWdZbuG73h6q3Tuqy1qvV8VxySSgHSDBmwcB");
  assert.equal(P.vaultPda(merchant)[0].toBase58(), "6ZBB52uH4wVLzJCxB31RhzFW2cGR183oJrXnY1LU88sr");
  assert.equal(P.vaultTokenPda(merchant)[0].toBase58(), "BXNvUUawoimAiV14QvxLZh4eZotWLbZmxGkckyXhWm2c");
  assert.equal(P.visitPda(merchant, tourist)[0].toBase58(), "qw3QkbT1SkkgyMPefNvvzSRUNfA9WCMjGZsqc3fgfPd");
  assert.equal(P.orderPda(merchant, 1796633400123000n)[0].toBase58(), "3D9tLExuErJLN3wSgdA36b2Y8rwRNPVVJykVtwod8c7C");
  assert.equal(P.pointsPda(tourist)[0].toBase58(), "EvpNvuGSHtBsCADo9DKa8DNNcefR7RsmhBExAMKxwP3s");
  assert.equal(P.creatorPda(creator)[0].toBase58(), "GnmEAm88s82eHVpaSuY6SdiMeyV9ShV9JeYPKyrBA2ii");
  assert.equal(P.creatorTokenPda(creator)[0].toBase58(), "BPNxdwGdZgz5qjcpdU15MvAz8jCErr98WbuVChESkGsh");
  assert.equal(P.pointReservePda()[0].toBase58(), "AVacJH8cxSr1r8tCDMY36o9cDAmMmSegqTjPJ6ub74YJ");
});

test("bump로 PDA를 다시 만들면 같은 주소다", () => {
  const [addr, bump] = P.vaultPda(merchant);
  const again = PublicKey.createProgramAddressSync(
    [Buffer.from("vault"), merchant.toBuffer(), Buffer.from([bump])],
    PROGRAM_ID,
  );
  assert.equal(addr.toBase58(), again.toBase58());
});

test("paymentAta는 Token-2022 기준 (구 Token 프로그램 기준과 다르다)", () => {
  assert.equal(P.paymentAta(tourist, mint).toBase58(), "HyYwZ1LxQx6VxGYsChQRKWpGZQTz1fDo1YwyXZg3P139");
  const legacyToken = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
  const [legacy] = PublicKey.findProgramAddressSync(
    [tourist.toBytes(), legacyToken.toBytes(), mint.toBytes()],
    ASSOCIATED_TOKEN_PROGRAM_ID,
  );
  assert.notEqual(P.paymentAta(tourist, mint).toBase58(), legacy.toBase58());
  assert.equal(TOKEN_2022_PROGRAM_ID.toBase58(), "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
});
