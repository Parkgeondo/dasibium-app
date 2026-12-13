import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getUiClip, markUiSaved, savedUiClip, setUiClipOverride, UI_CLIP_IDS, type UiClipId } from '../../motion/clips';
import { evalTrack, reverseUiClip, thinKeys, type UiClip, type UiKey } from '../../motion/uiClip';
import { EaseBox, Num } from './editorParts';
import { clamp } from './editorUtil';
import styles from './MotionEditor.module.css';

/* ── 고를 수 있는 것들 ───────────────────────────────────────────────── */

const HELP: Record<UiClipId, string> = {
  'loc-fold': '사진 위 위치 모형을 접을 때 — 3D 모형이 작은 평면도 버튼으로 줄어든다',
  'loc-unfold': '평면도 버튼을 눌러 펼칠 때 — 버튼이 3D 모형으로 커진다',
};

/* 미리 보는 실제 화면 — 자리가 붙은 사진 한 장 */
const PREVIEW_SRC = '/landlord/photos/wall%2Fin-1?item=wall';
const DEVICE = { w: 375, h: 812 };
/* 「모형만 크게」 — 모형 둘레 이만큼(px)을 상자 폭에 맞춰 키운다 */
const ZOOM = { boxW: 520, boxH: 620, span: 300 };

const FRAME = 1000 / 60;
const NEAR_KEY = 0.004;
const GAP = 0.002;
const same = (a: UiClip, b: UiClip) => JSON.stringify(a) === JSON.stringify(b);
const stepOf = (unit: string) => (unit === 'px' ? 0.1 : 0.01);
const snap = (v: number, unit: string) => Math.round(v / stepOf(unit)) * stepOf(unit);
const tidy = (v: number) => Math.round(v * 1e4) / 1e4;
const fmt = (v: number, unit: string) => (unit === 'px' ? `${v.toFixed(1)}px` : `${v.toFixed(2)}${unit}`);

interface Sel {
  layer: number;
  track: number;
  key: number;
}

type PreviewWindow = Window & {
  __locFoldPreview?: (p: { kind: 'fold' | 'unfold'; clip: UiClip; t: number } | null) => void;
};

/* ── 화면 ────────────────────────────────────────────────────────────── */

/**
 * 화면 요소 클립 고치기 — 사진 위 위치 모형의 접기 · 펼치기 (모션 에디터의 뒤 두 탭).
 * 왼쪽에 실제 사진 화면을 띄워 놓고, 겹(3D 모형 · 빈 판 · 평면도 그림)마다 값을 키프레임으로 고친다.
 */
export default function UiEditor({ initial, otherTabs }: { initial: UiClipId; otherTabs?: ReactNode }) {
  const [clipId, setClipId] = useState<UiClipId>(initial);
  const [work, setWork] = useState<Record<UiClipId, UiClip>>(
    () => Object.fromEntries(UI_CLIP_IDS.map((id) => [id, getUiClip(id)])) as Record<UiClipId, UiClip>,
  );
  const [saved, setSaved] = useState<Record<UiClipId, UiClip>>(
    () => Object.fromEntries(UI_CLIP_IDS.map((id) => [id, savedUiClip(id)])) as Record<UiClipId, UiClip>,
  );
  const clip = work[clipId];
  const undo = useRef<{ id: UiClipId; clip: UiClip }[]>([]);

  const [sel, setSel] = useState<Sel>({ layer: 0, track: 0, key: 0 });
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [note, setNote] = useState('');
  const [tols, setTols] = useState({ px: 0.5, other: 0.01 });

  const layer = clip.layers[Math.min(sel.layer, clip.layers.length - 1)];
  const track = layer.tracks[Math.min(sel.track, layer.tracks.length - 1)];
  const keyIdx = Math.min(sel.key, track.keys.length - 1);
  const key = track.keys[keyIdx];

  /* 최신 값을 rAF·이벤트에서 읽는다 */
  const live = useRef({ work, clip, clipId, t, playing, loop, speed });
  useLayoutEffect(() => {
    live.current = { work, clip, clipId, t, playing, loop, speed };
  });

  const say = useCallback((msg: string) => {
    setNote(msg);
    window.setTimeout(() => setNote((cur) => (cur === msg ? '' : cur)), 2600);
  }, []);

  /** 클립을 고친다 — 되돌리기 기록을 남기고, 다른 탭으로 넘어가도 남게 등록부에도 걸어 둔다 */
  const commit = useCallback((next: UiClip, record = true, id: UiClipId = live.current.clipId) => {
    if (record) {
      undo.current.push({ id, clip: live.current.work[id] });
      if (undo.current.length > 200) undo.current.shift();
    }
    setUiClipOverride(id, next);
    setWork((w) => ({ ...w, [id]: next }));
  }, []);

  const seek = useCallback((at: number) => {
    const v = clamp(at, 0, 1);
    live.current.t = v;
    setT(v);
  }, []);

  /* ── 실제 화면 미리보기 ── */
  const frameRef = useRef<HTMLIFrameElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [focus, setFocus] = useState({ cx: DEVICE.w / 2, cy: 470 });
  const [room, setRoom] = useState(DEVICE.h);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRoom(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* 사진 화면이 뜨면(= 미리보기 손잡이가 생기면) 그때부터 시점을 보낸다 — 새로 고친 뒤에도 다시 잡는다 */
  useEffect(() => {
    const id = window.setInterval(() => {
      const w = frameRef.current?.contentWindow as PreviewWindow | null | undefined;
      let has = false;
      try {
        has = typeof w?.__locFoldPreview === 'function';
      } catch {
        has = false;
      }
      setReady((cur) => {
        if (has && !cur) {
          /* 모형이 서는 자리 — 「모형만 크게」가 여기를 가운데로 잡는다 */
          const box = frameRef.current?.contentDocument?.querySelector<HTMLElement>('[class*="modelClip"]');
          const host = box?.offsetParent;
          if (host) {
            const r = host.getBoundingClientRect();
            setFocus({ cx: r.left + r.width / 2, cy: r.top - 20 - 195 / 2 + 24 });
          }
        }
        return has;
      });
    }, 150);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const w = frameRef.current?.contentWindow as PreviewWindow | null | undefined;
    w?.__locFoldPreview?.({ kind: clipId === 'loc-fold' ? 'fold' : 'unfold', clip, t });
  }, [ready, clipId, clip, t]);

  const device = useMemo(() => {
    if (zoom) {
      const z = ZOOM.boxW / ZOOM.span;
      const h = Math.min(ZOOM.boxH, room);
      const tx = clamp(ZOOM.boxW / 2 - focus.cx * z, ZOOM.boxW - DEVICE.w * z, 0);
      const ty = clamp(h / 2 - focus.cy * z, h - DEVICE.h * z, 0);
      return { w: ZOOM.boxW, h, transform: `translate(${tx}px, ${ty}px) scale(${z})` };
    }
    const s = Math.min(1, room / DEVICE.h);
    return { w: DEVICE.w * s, h: DEVICE.h * s, transform: `scale(${s})` };
  }, [zoom, room, focus]);

  /* ── 재생 ── */
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let holdUntil = 0;
    const tick = (now: number) => {
      const s = live.current;
      const dt = now - last;
      last = now;
      if (holdUntil) {
        /* 반복 — 끝 모습을 잠깐 보여 주고 처음으로 */
        if (now >= holdUntil) {
          holdUntil = 0;
          s.t = 0;
          setT(0);
        }
      } else {
        let v = s.t + (dt * s.speed) / s.clip.duration;
        if (v >= 1) {
          v = 1;
          if (s.loop) holdUntil = now + 450;
          else setPlaying(false);
        }
        s.t = v;
        setT(v);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  /* ── 고치기 ── */
  const setKeys = (li: number, ti: number, keys: UiKey[], record = true) => {
    commit(
      {
        ...clip,
        layers: clip.layers.map((l, a) =>
          a !== li ? l : { ...l, tracks: l.tracks.map((tr, b) => (b !== ti ? tr : { ...tr, keys })) },
        ),
      },
      record,
    );
  };

  /** 키프레임의 시점은 양옆 키프레임 사이에서만 움직인다 */
  const boundT = (keys: UiKey[], i: number, v: number) =>
    clamp(v, i > 0 ? keys[i - 1].t + GAP : 0, i < keys.length - 1 ? keys[i + 1].t - GAP : 1);

  const setKey = (patch: Partial<UiKey>, record = true, at: Sel = { ...sel, key: keyIdx }) => {
    const keys = clip.layers[at.layer].tracks[at.track].keys;
    const next = { ...keys[at.key], ...patch };
    if (patch.t !== undefined) next.t = tidy(boundT(keys, at.key, patch.t));
    setKeys(at.layer, at.track, keys.map((k, j) => (j === at.key ? next : k)), record);
  };

  const addKey = () => {
    const near = track.keys.findIndex((k) => Math.abs(k.t - t) < NEAR_KEY);
    if (near >= 0) {
      setSel({ ...sel, key: near });
      return say('이 시점에는 이미 키프레임이 있어요');
    }
    const fresh: UiKey = { t: tidy(t), v: tidy(snap(evalTrack(track.keys, t), track.unit)) };
    const keys = [...track.keys, fresh].sort((p, q) => p.t - q.t);
    setKeys(sel.layer, sel.track, keys);
    setSel({ ...sel, key: keys.indexOf(fresh) });
  };

  const removeKey = () => {
    if (track.keys.length <= 1) return say('키프레임이 하나는 남아 있어야 해요');
    setKeys(sel.layer, sel.track, track.keys.filter((_, j) => j !== keyIdx));
    setSel({ ...sel, key: Math.max(0, keyIdx - 1) });
  };

  const thin = () => {
    const tol = track.unit === 'px' ? tols.px : tols.other;
    const keys = thinKeys(track.keys, tol);
    if (keys.length === track.keys.length) return say('이 오차 안에서는 더 뺄 키프레임이 없어요');
    setKeys(sel.layer, sel.track, keys);
    setSel({ ...sel, key: 0 });
    say(`키프레임 ${track.keys.length}개 → ${keys.length}개`);
  };

  const otherId: UiClipId = clipId === 'loc-fold' ? 'loc-unfold' : 'loc-fold';
  const mirror = () => {
    commit(reverseUiClip(clip, { id: otherId, label: work[otherId].label }), true, otherId);
    say(`거꾸로 돌려 「${work[otherId].label}」에 덮어썼어요 (저장은 그 탭에서)`);
  };

  const undoOnce = () => {
    const last = undo.current.pop();
    if (!last) return say('되돌릴 것이 없어요');
    setUiClipOverride(last.id, last.clip);
    setWork((w) => ({ ...w, [last.id]: last.clip }));
    setClipId(last.id);
  };

  const revert = () => {
    if (same(clip, saved[clipId])) return;
    commit(saved[clipId]);
    say('저장된 값으로 되돌렸어요');
  };

  const save = async () => {
    try {
      const res = await fetch('/__motion/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(clip),
      });
      const body = (await res.json()) as { ok?: boolean; file?: string; error?: string };
      if (!res.ok || !body.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      markUiSaved(clipId, clip);
      setSaved((s) => ({ ...s, [clipId]: clip }));
      say(`저장했어요 · ${body.file}`);
    } catch (e) {
      say(`저장하지 못했어요 — ${(e as Error).message}`);
    }
  };

  /* 단축키 */
  const keysRef = useRef({ addKey, removeKey, undoOnce, save, seek });
  useLayoutEffect(() => {
    keysRef.current = { addKey, removeKey, undoOnce, save, seek };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA';
      const f = keysRef.current;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void f.save();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (typing) return;
        e.preventDefault();
        f.undoOnce();
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = live.current;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!s.playing && s.t >= 1) f.seek(0);
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'k') f.addKey();
      else if (e.key === 'Delete' || e.key === 'Backspace') f.removeKey();
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        f.seek(s.t + ((e.key === 'ArrowLeft' ? -1 : 1) * FRAME * (e.shiftKey ? 5 : 1)) / s.clip.duration);
      } else if (e.key === 'Home') f.seek(0);
      else if (e.key === 'End') f.seek(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const dirty = !same(clip, saved[clipId]);
  const ms = Math.round(t * clip.duration);
  const hasNext = keyIdx < track.keys.length - 1;
  const tolKey = track.unit === 'px' ? 'px' : 'other';

  return (
    <div className={styles.root}>
      <header className={styles.top}>
        <h1>모션 에디터</h1>
        <div className={styles.tabs} role="tablist" aria-label="클립">
          {otherTabs}
          {UI_CLIP_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={id === clipId}
              className={id === clipId ? styles.on : ''}
              onClick={() => {
                setPlaying(false);
                setClipId(id);
                seek(0);
              }}
            >
              {work[id].label}
              {!same(work[id], saved[id]) && <i className={styles.dirtyDot} aria-label="저장 안 됨" />}
            </button>
          ))}
        </div>
        <span className={styles.note} role="status">
          {note || HELP[clipId]}
        </span>
        <div className={styles.actions}>
          <button type="button" onClick={undoOnce} title="Ctrl+Z">
            되돌리기
          </button>
          <button type="button" onClick={revert} disabled={!dirty}>
            저장본으로
          </button>
          <button type="button" className={styles.primary} onClick={() => void save()} disabled={!dirty} title="Ctrl+S">
            {dirty ? '저장' : '저장됨'}
          </button>
        </div>
      </header>

      <div className={styles.uiMain}>
        <section className={styles.uiPreview}>
          <div className={styles.uiPreviewBar}>
            <div className={styles.seg} role="radiogroup" aria-label="미리보기 크기">
              <button type="button" role="radio" aria-checked={!zoom} className={!zoom ? styles.on : ''} onClick={() => setZoom(false)}>
                화면 전체
              </button>
              <button type="button" role="radio" aria-checked={zoom} className={zoom ? styles.on : ''} onClick={() => setZoom(true)}>
                모형만 크게
              </button>
            </div>
            <span>실제 사진 화면</span>
          </div>
          <div ref={wrapRef} className={styles.uiDeviceWrap}>
            <div className={styles.uiDevice} style={{ width: device.w, height: device.h }}>
              <iframe
                ref={frameRef}
                title="사진 화면 미리보기"
                src={PREVIEW_SRC}
                width={DEVICE.w}
                height={DEVICE.h}
                style={{ transform: device.transform }}
                onLoad={() => setReady(false)}
              />
              {!ready && <div className={styles.uiWaiting}>사진 화면을 불러오는 중…</div>}
            </div>
          </div>
        </section>

        <section className={styles.uiCenter}>
          <div className={styles.transport}>
            <button type="button" onClick={() => seek(0)} aria-label="처음으로" title="Home">
              ⏮
            </button>
            <button
              type="button"
              className={styles.play}
              onClick={() => {
                if (!playing && t >= 1) seek(0);
                setPlaying((p) => !p);
              }}
              title="Space"
            >
              {playing ? '❚❚ 멈춤' : '▶ 재생'}
            </button>
            <label className={styles.check}>
              <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
              반복
            </label>
            <div className={styles.seg} role="radiogroup" aria-label="재생 속도">
              {[1, 0.5, 0.25, 0.1].map((x) => (
                <button key={x} type="button" role="radio" aria-checked={speed === x} className={speed === x ? styles.on : ''} onClick={() => setSpeed(x)}>
                  {x}×
                </button>
              ))}
            </div>
            <span className={styles.time}>
              {ms} / {clip.duration}ms
            </span>
            <span className={styles.keysHint}>값 줄을 누르면 펼쳐져요 · 점을 끌면 시점과 값(Shift: 값만) · K 추가 · Delete 삭제</span>
          </div>
          <div className={styles.uiTracks}>
            <UiTracks
              clip={clip}
              t={t}
              sel={{ ...sel, key: keyIdx }}
              onSeek={(v) => {
                setPlaying(false);
                seek(v);
              }}
              onSelect={(next, seekTo) => {
                setPlaying(false);
                setSel(next);
                if (seekTo !== undefined) seek(seekTo);
              }}
              onMoveKey={(at, patch, record) => setKey(patch, record, at)}
            />
          </div>
        </section>

        <aside className={styles.side}>
          <h2>
            키프레임 {keyIdx + 1} / {track.keys.length}
            <em>
              {layer.label} › {track.label}
            </em>
          </h2>
          <Num label="시점" unit="ms" step={1} value={Math.round(key.t * clip.duration * 10) / 10} onChange={(v) => setKey({ t: v / clip.duration })} />
          <Num label={track.label} unit={track.unit} step={stepOf(track.unit) * 10} value={key.v} onChange={(v) => setKey({ v })} />
          <div className={styles.row}>
            <button type="button" onClick={addKey} title="K">
              지금 시점에 추가
            </button>
            <button type="button" onClick={removeKey} disabled={track.keys.length <= 1} title="Delete">
              삭제
            </button>
          </div>

          <h2>
            속도 곡선
            <em>{hasNext ? `키프레임 ${keyIdx + 1} → ${keyIdx + 2}` : '끝 키프레임은 곡선이 없어요'}</em>
          </h2>
          {hasNext && <EaseBox value={key.ease ?? [0, 0, 1, 1]} onChange={(ease, record) => setKey({ ease }, record)} />}

          <h2>
            이 값 줄<em>키프레임 {track.keys.length}개</em>
          </h2>
          <Num
            label="줄일 때 허용 오차"
            unit={track.unit}
            step={stepOf(track.unit)}
            value={tols[tolKey]}
            onChange={(v) => setTols((cur) => ({ ...cur, [tolKey]: Math.max(0, v) }))}
          />
          <button type="button" className={styles.wide} onClick={thin}>
            키프레임 줄이기
          </button>

          <h2>클립</h2>
          <Num label="길이" unit="ms" step={10} value={clip.duration} onChange={(v) => commit({ ...clip, duration: clamp(Math.round(v), 50, 10000) })} />
          <button type="button" className={styles.wide} onClick={mirror}>
            거꾸로 돌려 「{work[otherId].label}」에 덮어쓰기
          </button>
          <p className={styles.sideNote}>
            빈 판의 너비 · 높이 · 세로 이동은 3D 모형을 잘라 내는 상자에도 그대로 쓰여요. 모서리 둥글기는 크기를 따라가요(다 줄었을 때 8px).
          </p>
        </aside>
      </div>
    </div>
  );
}

/* ── 타임라인 — 겹마다 값 줄, 고른 줄은 펼쳐서 값까지 끌어 고친다 ───────── */

const RULER_H = 22;
const LAYER_H = 24;
const ROW_H = 34;
const ROW_OPEN_H = 148;
const LABEL_W = 150;
const PAD = 7;
const SAMPLES = 140;

type Row =
  | { kind: 'layer'; li: number; y: number; h: number }
  | { kind: 'track'; li: number; ti: number; y: number; h: number; open: boolean };

function UiTracks({
  clip,
  t,
  sel,
  onSeek,
  onSelect,
  onMoveKey,
}: {
  clip: UiClip;
  t: number;
  sel: Sel;
  onSeek: (t: number) => void;
  onSelect: (sel: Sel, seekTo?: number) => void;
  onMoveKey: (at: Sel, patch: Partial<UiKey>, record: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  /* 끄는 동안엔 세로 눈금을 얼려 둔다 — 값이 범위를 벗어나도 눈금이 따라 움직여 손에서 미끄러지지 않게 */
  const [frozen, setFrozen] = useState<{ li: number; ti: number; lo: number; hi: number } | null>(null);
  const drag = useRef<
    | { kind: 'seek' }
    | { kind: 'key'; at: Sel; moved: boolean; value: { lo: number; hi: number; y: number; h: number; unit: string } | null }
    | null
  >(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rows = useMemo(() => {
    const out: Row[] = [];
    let y = 0;
    clip.layers.forEach((l, li) => {
      out.push({ kind: 'layer', li, y, h: LAYER_H });
      y += LAYER_H;
      l.tracks.forEach((_, ti) => {
        const open = li === sel.layer && ti === sel.track;
        const h = open ? ROW_OPEN_H : ROW_H;
        out.push({ kind: 'track', li, ti, y, h, open });
        y += h;
      });
    });
    return { list: out, height: y };
  }, [clip.layers, sel.layer, sel.track]);

  const x = (v: number) => v * w;
  const tOf = (e: React.PointerEvent) => clamp((e.clientX - ref.current!.getBoundingClientRect().left) / w, 0, 1);
  const yOf = (e: React.PointerEvent) => e.clientY - ref.current!.getBoundingClientRect().top - RULER_H;

  /* 줄마다 값 곡선 — 그 줄의 최소·최대에 맞춰 세로를 편다 */
  const curves = useMemo(
    () =>
      rows.list.map((row) => {
        if (row.kind !== 'track') return null;
        const tr = clip.layers[row.li].tracks[row.ti];
        const vals = Array.from({ length: SAMPLES + 1 }, (_, i) => evalTrack(tr.keys, i / SAMPLES));
        let lo: number;
        let hi: number;
        if (frozen && frozen.li === row.li && frozen.ti === row.ti) {
          lo = frozen.lo;
          hi = frozen.hi;
        } else {
          lo = Math.min(...vals, ...tr.keys.map((k) => k.v));
          hi = Math.max(...vals, ...tr.keys.map((k) => k.v));
          if (hi - lo < 1e-6) {
            lo -= 0.5;
            hi += 0.5;
          }
        }
        const y = (v: number) => row.h - PAD - ((v - lo) / (hi - lo)) * (row.h - PAD * 2);
        return { lo, hi, y, pts: vals.map((v, i) => `${((i / SAMPLES) * w).toFixed(1)},${y(v).toFixed(1)}`).join(' ') };
      }),
    [rows, clip.layers, w, frozen],
  );

  const ticks = useMemo(() => {
    const step = [25, 50, 100, 200, 250, 500, 1000].find((s) => (s / clip.duration) * w >= 56) ?? 1000;
    return Array.from({ length: Math.floor(clip.duration / step) + 1 }, (_, i) => i * step);
  }, [clip.duration, w]);

  const end = () => {
    drag.current = null;
    setFrozen(null);
  };

  return (
    <div className={styles.track}>
      <div className={styles.labels} style={{ width: LABEL_W }}>
        <div style={{ height: RULER_H }} />
        {rows.list.map((row) => {
          const l = clip.layers[row.li];
          if (row.kind === 'layer') {
            return (
              <div key={`l${row.li}`} className={styles.layerLabel} style={{ height: row.h }}>
                {l.label}
              </div>
            );
          }
          const tr = l.tracks[row.ti];
          return (
            <div
              key={`t${row.li}-${row.ti}`}
              className={`${styles.trackLabel} ${row.open ? styles.trackLabelOn : ''}`}
              style={{ height: row.h }}
              onClick={() => onSelect({ layer: row.li, track: row.ti, key: nearest(tr.keys, t) })}
            >
              {tr.label}
              <b>{fmt(evalTrack(tr.keys, t), tr.unit)}</b>
            </div>
          );
        })}
      </div>
      <div
        ref={ref}
        className={styles.lanes}
        onPointerDown={(e) => {
          drag.current = { kind: 'seek' };
          e.currentTarget.setPointerCapture(e.pointerId);
          const at = tOf(e);
          onSeek(at);
          /* 누른 줄을 고른다 (펼쳐진다) */
          const py = yOf(e);
          const row = rows.list.find((r) => r.kind === 'track' && py >= r.y && py < r.y + r.h);
          if (row && row.kind === 'track' && !row.open) {
            onSelect({ layer: row.li, track: row.ti, key: nearest(clip.layers[row.li].tracks[row.ti].keys, at) });
          }
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          if (d.kind === 'seek') return onSeek(tOf(e));
          const patch: Partial<UiKey> = {};
          if (!e.shiftKey || !d.value) patch.t = tOf(e);
          if (d.value) {
            const { lo, hi, y, h, unit } = d.value;
            patch.v = tidy(snap(lo + ((y + h - PAD - yOf(e)) / (h - PAD * 2)) * (hi - lo), unit));
          }
          onMoveKey(d.at, patch, !d.moved);
          d.moved = true;
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div className={styles.ruler}>
          {ticks.map((msTick) => (
            <span key={msTick} style={{ left: x(msTick / clip.duration) }}>
              {msTick}
            </span>
          ))}
        </div>
        <svg width={w} height={rows.height} className={styles.lanesSvg}>
          {rows.list.map((row, ri) => {
            if (row.kind === 'layer') {
              return <rect key={`l${row.li}`} x={0} y={row.y} width={w} height={row.h} className={styles.layerBand} />;
            }
            const c = curves[ri]!;
            const tr = clip.layers[row.li].tracks[row.ti];
            return (
              <g key={`t${row.li}-${row.ti}`} transform={`translate(0 ${row.y})`}>
                {row.open && <rect x={0} y={0} width={w} height={row.h} className={styles.rowOn} />}
                <line x1={0} x2={w} y1={row.h - 0.5} y2={row.h - 0.5} className={styles.laneLine} />
                <polyline points={c.pts} className={styles.curve} />
                {tr.keys.map((k, ki) => {
                  const on = row.open && ki === sel.key;
                  return (
                    <circle
                      key={ki}
                      cx={x(k.t)}
                      cy={c.y(k.v)}
                      r={row.open ? (on ? 6 : 4.5) : 3}
                      className={`${styles.valueDot} ${on ? styles.valueDotOn : ''}`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const at = { layer: row.li, track: row.ti, key: ki };
                        onSelect(at, k.t);
                        /* 펼쳐진 줄에서만 값까지 끈다 — 접힌 줄은 누르는 순간 펼쳐져 자리가 바뀌므로 시점만 */
                        const value = row.open ? { lo: c.lo, hi: c.hi, y: row.y, h: row.h, unit: tr.unit } : null;
                        drag.current = { kind: 'key', at, moved: false, value };
                        if (value) setFrozen({ li: row.li, ti: row.ti, lo: c.lo, hi: c.hi });
                        ref.current!.setPointerCapture(e.pointerId);
                      }}
                    />
                  );
                })}
              </g>
            );
          })}
          <line x1={x(t)} x2={x(t)} y1={0} y2={rows.height} className={styles.playhead} />
        </svg>
      </div>
    </div>
  );
}

function nearest(keys: UiKey[], t: number) {
  let best = 0;
  keys.forEach((k, i) => {
    if (Math.abs(k.t - t) < Math.abs(keys[best].t - t)) best = i;
  });
  return best;
}
