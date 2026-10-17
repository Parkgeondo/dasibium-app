import { GRID } from '../room-draw/geometry';

/** 화면에 그려진 조립 평면을 그대로 떠낸 그림 + 그 그림이 도면(3D) 좌표에서 차지하는 자리 */
export interface PlanSnapshot {
  image: HTMLCanvasElement;
  /** 그림 가운데의 도면 좌표 */
  cx: number;
  cy: number;
  /** 그림이 덮는 도면 크기 */
  w: number;
  h: number;
}

/* SVG 를 <img> 로 그리면 CSS 모듈 클래스가 안 먹는다 — 계산된 값을 속성으로 박아 넣는다 */
const STYLE_PROPS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'opacity',
  'display',
  'vector-effect',
];

/**
 * 방문 단계의 평면(SVG)을 지금 보이는 모습 그대로 비트맵으로 떠낸다.
 * 글자는 웹폰트라 <img> 안에서는 대체 글꼴로 바뀌므로, 글자만 빼고 그린 뒤 캔버스 2D 로 같은 자리에 다시 쓴다.
 */
export async function snapshotPlan(svg: SVGSVGElement): Promise<PlanSnapshot> {
  const rect = svg.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.round(rect.width * dpr);
  const H = Math.round(rect.height * dpr);
  const vb = svg.viewBox.baseVal;

  /* 1. 글자를 뺀 복제본에 계산된 스타일을 박아 넣는다 */
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const src = svg.querySelectorAll<SVGElement>('*');
  const dst = clone.querySelectorAll<SVGElement>('*');
  const texts: { el: SVGTextElement; x: number; y: number }[] = [];
  src.forEach((s, i) => {
    const d = dst[i];
    const cs = getComputedStyle(s);
    for (const p of STYLE_PROPS) {
      const v = cs.getPropertyValue(p);
      if (v) d.setAttribute(p, v);
    }
    d.removeAttribute('class');
    if (s instanceof SVGTextElement) {
      texts.push({ el: s, x: Number(s.getAttribute('x')), y: Number(s.getAttribute('y')) });
      d.remove();
    }
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(W));
  clone.setAttribute('height', String(H));
  /* 무대 바탕색 — 3D 위에 깔렸을 때 가장자리가 비치지 않게 */
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('x', String(vb.x - vb.width));
  bg.setAttribute('y', String(vb.y - vb.height));
  bg.setAttribute('width', String(vb.width * 3));
  bg.setAttribute('height', String(vb.height * 3));
  bg.setAttribute('fill', '#f7f7f7');
  clone.insertBefore(bg, clone.firstChild);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#f7f7f7';
  g.fillRect(0, 0, W, H);

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  try {
    await new Promise<void>((res, rej) => {
      const im = new Image();
      im.onload = () => {
        g.drawImage(im, 0, 0, W, H);
        res();
      };
      im.onerror = () => rej(new Error('svg'));
      im.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }

  /* 2. 글자 — viewBox → 픽셀 (xMidYMid meet) */
  const scale = Math.min(W / vb.width, H / vb.height);
  const ox = (W - vb.width * scale) / 2;
  const oy = (H - vb.height * scale) / 2;
  for (const t of texts) {
    const cs = getComputedStyle(t.el);
    /* 부모 <g> 의 흐림(opacity)도 같이 */
    let alpha = 1;
    for (let p: Element | null = t.el; p && p !== svg; p = p.parentElement) alpha *= Number(getComputedStyle(p).opacity || 1);
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = cs.fill;
    /*
     * 글자 크기는 도면 단위(인라인 style)로 읽는다. getComputedStyle 의 font-size 는 모바일 브라우저의
     * 글자 확대·최소 글꼴 크기 설정이 끼어들어(0.4px → 8px 등) 여기에 배율을 곱하면 화면을 덮을 만큼 커진다.
     */
    const unit = parseFloat(t.el.style.fontSize) || parseFloat(t.el.getAttribute('font-size') ?? '') || parseFloat(cs.fontSize);
    g.font = `${cs.fontWeight} ${unit * scale}px ${cs.fontFamily}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t.el.textContent ?? '', ox + (t.x - vb.x) * scale, oy + (t.y - vb.y) * scale);
    g.restore();
  }

  /* 그림 전체가 도면에서 차지하는 자리 — viewBox 바깥 여백까지 */
  return {
    image: canvas,
    cx: (vb.x + vb.width / 2) * GRID,
    cy: (vb.y + vb.height / 2) * GRID,
    w: (W / scale) * GRID,
    h: (H / scale) * GRID,
  };
}
