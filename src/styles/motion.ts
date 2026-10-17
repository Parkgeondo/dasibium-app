/**
 * 모션 토큰 목록 — 값은 여기 없다. 값은 styles/motion.css 한 곳에만 있고,
 * 모션 가이드 화면(/landlord/dev/motion)이 이 목록의 이름으로 실제 값을 읽어 보여 준다.
 * motion.css 에 토큰을 더하면 여기에도 한 줄 더할 것.
 */
export interface MotionToken {
  name: string;
  /** 어느 토큰의 alias 인지 (3층 → 2층 → 1층) */
  from?: string;
  desc: string;
}

export interface MotionGroup {
  title: string;
  note: string;
  tokens: MotionToken[];
}

export const motionGroups: MotionGroup[] = [
  {
    title: '속도 · 곡선 (Semantic)',
    note: '앱 전체의 빠르기와 느낌. 여기 한 줄을 바꾸면 그걸 쓰는 모든 움직임이 같이 바뀐다.',
    tokens: [
      { name: '--motion-instant', from: '--duration-80', desc: '손가락에 바로 붙는 반응' },
      { name: '--motion-fast', from: '--duration-120', desc: '색·테두리 같은 상태 변화' },
      { name: '--motion-base', from: '--duration-180', desc: '페이드, 작은 요소의 등장' },
      { name: '--motion-slow', from: '--duration-240', desc: '화면·카드처럼 큰 덩어리의 이동' },
      { name: '--motion-slower', from: '--duration-320', desc: '바텀시트처럼 화면 절반이 움직일 때' },
      { name: '--motion-ease-move', from: '--easing-standard', desc: '화면 안에서 자리를 옮길 때' },
      { name: '--motion-ease-enter', from: '--easing-decelerate', desc: '들어올 때 — 빠르게 와서 부드럽게 선다' },
      { name: '--motion-ease-exit', from: '--easing-accelerate', desc: '나갈 때 — 천천히 떠나 빠르게 사라진다' },
      { name: '--motion-ease-sheet', from: '--easing-sheet', desc: 'iOS 시트 느낌 — 끝에서 길게 감속' },
    ],
  },
  {
    title: '누름 (Press)',
    note: 'Pressable 의 feedback 종류별 값. 누르면 빨리 줄고, 떼면 천천히 돌아온다.',
    tokens: [
      { name: '--press-in-duration', from: '--motion-instant', desc: '눌리는 데 걸리는 시간' },
      { name: '--press-out-duration', from: '--motion-slow', desc: '손을 뗀 뒤 돌아오는 시간' },
      { name: '--press-ease', from: '--motion-ease-move', desc: '누름 곡선' },
      { name: '--press-scale-button', desc: 'button — Button · FAB · 공유' },
      { name: '--press-scale-card', desc: 'card — 카드 · 사진 칸 (클수록 덜 줄인다)' },
      { name: '--press-scale-chip', desc: 'chip — 칩 · 탭 · 세그먼트' },
      { name: '--press-scale-icon', desc: 'icon — 뒤로가기 · 닫기 · 셔터' },
      { name: '--press-dim-opacity', desc: 'dim — 글자 링크 · 목록 줄은 흐려진다' },
      { name: '--state-duration', from: '--motion-fast', desc: '누름·선택으로 색/테두리가 바뀌는 시간' },
    ],
  },
  {
    title: '화면 전환 (Screen)',
    note: '앞으로 가면 오른쪽에서, 뒤로 가면 왼쪽에서 들어온다. 탭 이동은 페이드만.',
    tokens: [
      { name: '--screen-duration', from: '--motion-slow', desc: '밀려 들어오는 시간' },
      { name: '--screen-ease', from: '--motion-ease-enter', desc: '전환 곡선' },
      { name: '--screen-shift', from: '--distance-24', desc: '얼마나 옆에서 시작하는지' },
      { name: '--screen-fade-duration', from: '--motion-base', desc: '탭 이동·replace 의 페이드' },
    ],
  },
  {
    title: '바텀시트 (Sheet)',
    note: '올라올 땐 길게 감속, 내려갈 땐 짧게.',
    tokens: [
      { name: '--sheet-in-duration', from: '--motion-slower', desc: '올라오는 시간' },
      { name: '--sheet-in-ease', from: '--motion-ease-sheet', desc: '올라오는 곡선' },
      { name: '--sheet-out-duration', from: '--motion-slow', desc: '내려가는 시간' },
      { name: '--sheet-out-ease', from: '--motion-ease-exit', desc: '내려가는 곡선' },
      { name: '--scrim-duration', from: '--motion-base', desc: '뒤 배경이 어두워지는 시간' },
    ],
  },
  {
    title: '토스트 · 목록 · 입력칸 · 진행 막대',
    note: '',
    tokens: [
      { name: '--toast-duration', from: '--motion-slow', desc: '토스트가 내려오는 시간' },
      { name: '--toast-ease', from: '--motion-ease-enter', desc: '토스트 곡선' },
      { name: '--toast-shift', from: '--distance-8', desc: '토스트가 얼마나 위에서 시작하는지' },
      { name: '--list-duration', from: '--motion-slow', desc: '목록 한 줄이 떠오르는 시간' },
      { name: '--list-ease', from: '--motion-ease-enter', desc: '목록 곡선' },
      { name: '--list-shift', from: '--distance-8', desc: '한 줄이 얼마나 아래에서 시작하는지' },
      { name: '--list-step', desc: '줄마다 늦어지는 간격 (7번째부터는 같이 뜬다)' },
      { name: '--field-focus-duration', from: '--motion-fast', desc: '입력칸 포커스 링' },
      { name: '--pin-drop-duration', desc: '방을 고르면 핀이 떨어져 꽂히는 시간' },
      { name: '--pin-drop-ease', from: '--motion-ease-move', desc: '핀이 떨어지는 곡선 (눌림·되튐은 키프레임)' },
      { name: '--pin-drop-height', desc: '핀이 얼마나 위에서 떨어지는지' },
      { name: '--pin-step', desc: '핀마다 늦어지는 간격 (8번째부터는 같이 떨어진다)' },
      { name: '--pin-open-duration', from: '--motion-slow', desc: '사진 핀을 누르면 썸네일이 부풀어 오르는 시간' },
      { name: '--pin-open-ease', from: '--easing-sheet', desc: '썸네일이 부풀어 오르는 곡선' },
      { name: '--pin-open-scale-from', desc: '썸네일이 얼마나 작게 시작하는지' },
      { name: '--pin-settle-duration', from: '--motion-slow', desc: '썸네일을 접으면 핀이 다시 서는 시간' },
      { name: '--pin-dim-duration', from: '--motion-base', desc: '다른 핀을 고르면 나머지가 흐려지는 시간' },
      { name: '--pin-wobble-duration', desc: '핀 자리를 옮기면 좌우로 흔들리는 시간' },
      { name: '--pin-wobble-angle', desc: '흔들릴 때 기우는 각도 (아래 끝이 축)' },
      { name: '--roombar-ink-duration', from: '--motion-slow', desc: '방 탭 밑줄이 고른 탭으로 미끄러지는 시간' },
      { name: '--roombar-ink-ease', from: '--motion-ease-move', desc: '밑줄이 미끄러지는 곡선' },
      { name: '--roombar-panel-duration', from: '--motion-slow', desc: '방을 바꾸면 사진 줄이 밀려 들어오는 시간' },
      { name: '--roombar-panel-shift', from: '--distance-24', desc: '사진 줄이 얼마나 옆에서 시작하는지' },
      { name: '--roombar-thumb-duration', from: '--motion-slow', desc: '사진 한 칸이 떠오르는 시간' },
      { name: '--roombar-thumb-step', desc: '사진마다 늦어지는 간격 (7번째부터는 같이 뜬다)' },
      { name: '--compare-in-duration', from: '--motion-slow', desc: '핀을 고르면 화살표·지금 사진이 나타나는 시간' },
      { name: '--compare-in-ease', from: '--motion-ease-enter', desc: '나타나는 곡선' },
      { name: '--compare-out-duration', from: '--motion-fast', desc: '고른 걸 풀었을 때 사라지는 시간' },
      { name: '--compare-step', desc: '선 → 화살촉 → 사진이 차례로 늦어지는 간격' },
      { name: '--compare-scale-from', desc: '지금 사진이 얼마나 작게 시작하는지' },
      { name: '--cta-reveal-duration', from: '--motion-slow', desc: '보는 도중 새로 생긴 아래 버튼이 떠오르는 시간' },
      { name: '--cta-reveal-ease', from: '--motion-ease-enter', desc: '아래 버튼이 떠오르는 곡선' },
      { name: '--reveal-duration', from: '--motion-base', desc: '선택하면 새로 열리는 칸·오류 문구가 떠오르는 시간' },
      { name: '--reveal-ease', from: '--motion-ease-enter', desc: '새로 열리는 칸이 떠오르는 곡선' },
      { name: '--progress-duration', from: '--motion-slow', desc: '진행 막대가 차오르는 시간' },
      { name: '--progress-ease', from: '--motion-ease-move', desc: '진행 막대 곡선' },
    ],
  },
];
