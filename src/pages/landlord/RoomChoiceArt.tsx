/**
 * 방 구조 선택 카드 그림 — Figma `2331:3813` 04 세입자 추가 - 방 구조 선택 의
 * `2332:4307`(조립: 아이소메트릭 방 두 칸) · `2339:4320`(도면 스캔: 평면 + 훑는 빛)을 그대로 옮긴 것.
 */

export function AssembleArt() {
  return (
    <svg width="96.076" height="59.5337" viewBox="0 0 96.076 59.5337" fill="none" aria-hidden>
      <path
        d="M38.7152 0.766113V25.867M38.7152 25.867L2.69995 41.9008M38.7152 25.867L67.0455 38.5517L76.3683 42.7196M93.3759 50.2364L81.2107 44.8941L76.3683 42.7196M76.3683 42.7196V17.6186M76.3683 42.7196L57.5417 50.2364"
        stroke="#AFA69D"
        strokeWidth="1.4"
        strokeDasharray="2 2"
      />
      <path d="M38.7152 24.6484L0.699951 41.7984L38.7152 58.7659L57.5417 50.1909L76.3683 58.7659L95.3759 50.1909L38.7152 24.6484Z" fill="#FEC6A8" />
      <path
        d="M57.5417 50.2471L76.3683 58.7658L95.3759 50.2471V26.141L38.7152 0.766113L0.699951 17.6223V41.9096L38.7152 58.7658L57.5417 50.2471ZM0.699951 17.6223L38.7152 34.6597M38.7152 34.6597V58.7658M38.7152 34.6597L57.5417 26.1442M76.3683 17.6286L57.5417 26.1442M95.3759 26.141L76.3683 34.6597M76.3683 58.7658V34.6597M57.5417 50.2471V26.1442M57.5417 26.1442L76.3683 34.6597"
        stroke="#1C1A18"
        strokeWidth="1.4"
      />
    </svg>
  );
}

export function ScanArt() {
  return (
    <svg width="81" height="49" viewBox="0 0 81 49" fill="none" aria-hidden>
      <rect x="6" y="1" width="69" height="47" fill="#E8E8E8" stroke="#1C1A18" strokeWidth="2" />
      <path d="M35 33V43C29.4772 43 25 38.5228 25 33H35Z" stroke="#8B96A4" strokeWidth="0.5" />
      <path d="M24.5 33H35.7037" stroke="#1C1A18" strokeWidth="1.4" />
      <path d="M35 33V26H6V48H35V42.5" stroke="#1C1A18" strokeWidth="1.4" />
      {/* 스캔하며 훑고 지나가는 빛 */}
      <rect y="8" width="81" height="32" fill="url(#roomChoiceScanFade)" />
      <rect width="81" height="1" transform="matrix(1 0 0 -1 0 41)" fill="white" />
      <defs>
        <linearGradient id="roomChoiceScanFade" x1="40.5" y1="8" x2="40.5" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FEC6A8" stopOpacity="0" />
          <stop offset="1" stopColor="#FEC6A8" />
        </linearGradient>
      </defs>
    </svg>
  );
}
