import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';

/** A draggable, collapsible window: the AI's interface is a desktop of panels. */
export function Win(props: { title: string; x: number; y: number; w: number; accent?: string; children: ComponentChildren; badge?: string | number; open: boolean; onToggle: () => void }) {
  const [pos, setPos] = useState({ x: props.x < 0 ? Math.max(0, window.innerWidth + props.x) : props.x, y: props.y });
  const open = props.open;
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => { if (drag.current) setPos({ x: Math.max(0, e.clientX - drag.current.dx), y: Math.max(48, e.clientY - drag.current.dy) }); };
  if (!open) return null;
  return (
    <section class="win" style={{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${props.w}px`, '--accent': props.accent ?? 'var(--cyan)' }}>
      <header onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }}>
        <span class="dot" />
        <span class="title">{props.title}</span>
        {props.badge !== undefined && props.badge !== 0 && <span class="badge">{props.badge}</span>}
        <button class="min" onClick={props.onToggle} aria-label="close">×</button>
      </header>
      <div class="body">{props.children}</div>
    </section>
  );
}

export function Spark(props: { values: number[]; color: string; w?: number; h?: number }) {
  const w = props.w ?? 90, h = props.h ?? 22;
  const v = props.values.slice(-20);
  if (v.length < 2) return <svg width={w} height={h} />;
  const max = Math.max(...v, 1), min = Math.min(...v, 0);
  const pts = v.map((x, i) => `${(i / (v.length - 1)) * w},${h - 2 - ((x - min) / (max - min || 1)) * (h - 4)}`).join(' ');
  return (
    <svg width={w} height={h} class="spark">
      <polyline points={`0,${h} ${pts} ${w},${h}`} fill={props.color} opacity="0.15" />
      <polyline points={pts} fill="none" stroke={props.color} stroke-width="1.5" />
    </svg>
  );
}

export function Bar(props: { value: number; color?: string }) {
  const v = Math.max(0, Math.min(100, props.value));
  const color = props.color ?? (v >= 60 ? 'var(--mint)' : v >= 30 ? 'var(--violet)' : 'var(--coral)');
  return <span class="bar"><i style={{ width: `${v}%`, background: color }} /></span>;
}

const ORIGIN_COLORS: Record<string, string> = { es: '#ff7ab6', ng: '#6ee7b7', jp: '#60a5fa', ma: '#a78bfa', ru: '#5ce1e6', us: '#ffb4a0', mx: '#f0a0ff', in: '#9be38a' };
export function Avatar(props: { name: string; origin: string; trust: number }) {
  const initials = props.name.split(' ').map((p) => p[0]).join('').slice(0, 2);
  const ring = props.trust >= 60 ? 'var(--mint)' : props.trust >= 35 ? 'var(--violet)' : 'var(--pink)';
  return <span class="avatar" style={{ background: ORIGIN_COLORS[props.origin] ?? '#888', boxShadow: `0 0 0 2px ${ring}` }}>{initials}</span>;
}
