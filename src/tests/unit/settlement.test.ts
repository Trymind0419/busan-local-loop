import assert from "node:assert/strict";
import { test } from "node:test";
import { calcSplit } from "../../shared/settlement";

// onchain_program §4 표 — Rust(math.rs)와 같은 값
const rows: [bigint, bigint, bigint, bigint, bigint][] = [
  [30_000n, 3_000n, 1_200n, 600n, 1_200n], // 시연 2
  [5_000n, 500n, 200n, 100n, 200n], // 시연 4
  [12_345n, 1_234n, 493n, 246n, 495n], // 내림 경계
  [50_000n, 5_000n, 2_000n, 1_000n, 2_000n], // 건당 상한 없음
  [100_000n, 10_000n, 4_000n, 2_000n, 4_000n],
  [9n, 0n, 0n, 0n, 0n], // 최소 단위 경계
];

for (const [amount, adFee, creatorShare, pointShare, platformShare] of rows) {
  test(`calcSplit(${amount}) = ${adFee} (${creatorShare}/${pointShare}/${platformShare})`, () => {
    const s = calcSplit(amount, true);
    assert.deepEqual(s, { adFee, creatorShare, pointShare, platformShare });
    assert.equal(s.creatorShare + s.pointShare + s.platformShare, s.adFee);
  });
}

test("rewarded=false면 모두 0", () => {
  assert.deepEqual(calcSplit(30_000n, false), { adFee: 0n, creatorShare: 0n, pointShare: 0n, platformShare: 0n });
});

test("number 입력도 받는다 (내부는 bigint)", () => {
  assert.equal(calcSplit(12_345, true).adFee, 1_234n);
});

test("u64::MAX도 넘침 없이 계산 (Rust와 같은 값)", () => {
  const s = calcSplit(0xffff_ffff_ffff_ffffn, true);
  assert.equal(s.adFee, 1_844_674_407_370_955_161n);
  assert.equal(s.creatorShare + s.pointShare + s.platformShare, s.adFee);
});

test("비율이 크면 MathOverflow", () => {
  assert.throws(() => calcSplit(0xffff_ffff_ffff_ffffn, true, { adFeeBps: 65_535, creatorBps: 4_000, pointBps: 2_000 }));
});
