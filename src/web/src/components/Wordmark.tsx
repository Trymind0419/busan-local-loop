// 워드마크 「로컬 루프」를 글자색(currentColor)으로 그린다 — 배경 밝기에 따라 색이 바뀌는 곳(소개 홈페이지 메뉴줄)용.
// 선 모양은 public/brand/logo-wordmark.svg와 같다 (글자 칸 100 × 100, 굵기 12, 둥근 끝).
export function Wordmark({ height = 14, className }: { height?: number; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="-8 -8 472 116"
      height={height}
      width={Math.round((height * 472) / 116)}
      role="img"
      aria-label="로컬 루프"
      fill="none"
      stroke="currentColor"
      strokeWidth="12"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16 5H84V25H16V45H84M50 65V89M6 89H94" />
      <path transform="translate(110 0)" d="M6 5H40V40M8 23H40M82 2V44M60 23H82M14 60H86V78H14V96H86" />
      <path transform="translate(246 0)" d="M16 5H84V24H16V43H84M6 60H94M50 60V97" />
      <path transform="translate(356 0)" d="M12 5H88M10 54H90M34 5V54M66 5V54M6 89H94" />
    </svg>
  );
}
