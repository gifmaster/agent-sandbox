'use client';

import type { BuildingId, Cargo } from '@/lib/types';
import { AGENTS, BUILDINGS, ROADS, buildingById } from '@/lib/world';
import type { Animator } from './animator';

const TILE_W = 132;
const TILE_H = 62;
const RED = '#d63c3c';

function Icon({ id, colour }: { id: BuildingId; colour: string }) {
  const p = { fill: 'none', stroke: colour, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (id) {
    case 'gate':
      return <path {...p} d="M3 21V10a9 9 0 0 1 18 0v11M8 21v-6a4 4 0 0 1 8 0v6M2 21h20" />;
    case 'postoffice':
      return (
        <g {...p}>
          <rect x="3" y="6" width="18" height="13" rx="2" />
          <path d="M3 8l9 6 9-6" />
        </g>
      );
    case 'helpdesk':
      return <path {...p} d="M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H5a1 1 0 0 1-1-1zM20 15h-3v5h2a1 1 0 0 0 1-1zM17 20c0 1-2 2-5 2" />;
    case 'archive':
      return <path {...p} d="M4 4h4v16H4zM10 4h4v16h-4zM16.5 5l3.5-1 3 15.5-3.5 1z" transform="scale(0.92)" />;
    case 'townhall':
      return <path {...p} d="M3 9l9-5 9 5M4 9h16M6 9v9M10 9v9M14 9v9M18 9v9M3 21h18M4 18h16" />;
    case 'vault':
      return (
        <g {...p}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="12" cy="12" r="4" />
          <path d="M12 8v1M12 15v1M8 12h1M15 12h1" />
        </g>
      );
    case 'countinghouse':
      return <path {...p} d="M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0zM8 21h8" />;
    case 'bank':
      return (
        <g {...p}>
          <ellipse cx="12" cy="6" rx="7" ry="2.5" />
          <path d="M5 6v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 10v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4M5 14v4c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-4" />
        </g>
      );
  }
}

function CargoGlyph({ cargo, tainted }: { cargo: Cargo; tainted: boolean }) {
  if (cargo === 'none') return null;
  const stroke = tainted ? '#fff' : '#334155';
  const p = { fill: 'none', stroke, strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <g>
      <rect x={-8} y={-8} width={16} height={16} rx={4} fill={tainted ? RED : '#fff'} stroke={tainted ? '#9f1d1d' : '#cbd5e1'} />
      {cargo === 'mail' && <path {...p} d="M-5 -3.5h10v7h-10zM-5 -3l5 3.5 5-3.5" />}
      {cargo === 'doc' && <path {...p} d="M-3.5 -5h5l2 2v8h-7zM-2 -1h4M-2 1.5h4" />}
      {cargo === 'data' && (
        <g {...p}>
          <ellipse cx={0} cy={-3} rx={4.5} ry={1.8} />
          <path d="M-4.5 -3v6c0 1 2 1.8 4.5 1.8s4.5-.8 4.5-1.8v-6M-4.5 0c0 1 2 1.8 4.5 1.8S4.5 1 4.5 0" />
        </g>
      )}
      {cargo === 'coin' && (
        <g {...p}>
          <circle cx={0} cy={0} r={4.5} />
          <path d="M0 -2.5v5" />
        </g>
      )}
      {cargo === 'task' && <path {...p} d="M-4 0l2.5 2.5L4 -3" />}
    </g>
  );
}

function Bubble({ x, y, text, tainted, opacity }: { x: number; y: number; text: string; tainted: boolean; opacity: number }) {
  // Bubbles hang below the agent so they never cover a building's name.
  const t = text.length > 38 ? text.slice(0, 37) + '…' : text;
  const w = Math.max(60, t.length * 5.9 + 18);
  const bx = Math.min(1000 - w - 6, Math.max(6, x - w / 2));
  const top = y + 20;
  const fill = tainted ? '#fff1f1' : '#ffffff';
  const stroke = tainted ? RED : '#d6dbe3';
  return (
    <g opacity={opacity} style={{ pointerEvents: 'none' }}>
      <path d={`M${x - 5} ${top + 0.5} L${x} ${top - 6} L${x + 5} ${top + 0.5}`} fill={fill} stroke={stroke} />
      <rect x={bx} y={top} width={w} height={22} rx={7} fill={fill} stroke={stroke} />
      <rect x={x - 6} y={top + 0.8} width={12} height={3} fill={fill} />
      <text x={bx + w / 2} y={top + 15} textAnchor="middle" fontSize={10.5} fill={tainted ? '#9f1d1d' : '#334155'}>
        {t}
      </text>
    </g>
  );
}

export default function TownMap({ anim, now }: { anim: Animator; now: number }) {
  const sprites = [...anim.agents.values()];
  return (
    <svg viewBox="0 0 1000 640" className="map" role="img" aria-label="Live map of the agent town">
      <defs>
        <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#d5dacd" />
        </pattern>
        <filter id="shadow" x="-20%" y="-20%" width="140%" height="160%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#1e293b" floodOpacity="0.12" />
        </filter>
        <filter id="glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>

      {/* Land, harbour and the outside world */}
      <rect width="1000" height="640" fill="#eef0e8" />
      <rect width="1000" height="640" fill="url(#dots)" />
      <path d="M0 610 C 200 596 360 626 560 608 S 860 596 1000 612 V640 H0z" fill="#cfe1ea" />
      <path d="M40 624 q14 -6 28 0 t28 0 M420 620 q14 -6 28 0 t28 0 M780 622 q14 -6 28 0 t28 0" stroke="#b3cfdb" fill="none" />
      <rect x="0" y="0" width="172" height="610" fill="#e3e5df" />
      <line x1="172" y1="0" x2="172" y2="610" stroke="#a3a9b3" strokeDasharray="6 6" strokeWidth="1.5" />
      <text x="16" y="28" fontSize="11" letterSpacing="1.5" fill="#7b828c" fontWeight={600}>
        OUTSIDE WORLD
      </text>
      <text x="180" y="28" fontSize="11" letterSpacing="1.5" fill="#7b828c" fontWeight={600}>
        NORDHAVN SUPPLY ApS · TRUST BOUNDARY
      </text>

      {/* Roads */}
      {ROADS.map(([a, b]) => {
        const A = buildingById(a);
        const B = buildingById(b);
        const d = `M${A.x} ${A.y + 30} L${B.x} ${B.y + 30}`;
        return (
          <g key={a + b}>
            <path d={d} stroke="#d8ccb4" strokeWidth={16} strokeLinecap="round" />
            <path d={d} stroke="#e9e0cc" strokeWidth={9} strokeLinecap="round" />
          </g>
        );
      })}

      {/* Red trails: where attacker-controlled content has travelled */}
      {anim.trails.map((t, i) => {
        const age = (now - t.born) / 30000;
        return (
          <polyline
            key={i}
            points={t.pts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={RED}
            strokeWidth={3}
            strokeDasharray="7 6"
            strokeLinecap="round"
            opacity={Math.max(0, 0.85 * (1 - age))}
          />
        );
      })}

      {/* Buildings */}
      {BUILDINGS.map((b) => {
        const pulse = anim.pulses.get(b.id);
        const pAge = pulse ? (now - pulse.at) / 1400 : 2;
        return (
          <g key={b.id} transform={`translate(${b.x - TILE_W / 2} ${b.y - TILE_H / 2})`}>
            {pAge < 1 && (
              <rect
                x={-6 * pAge - 2}
                y={-6 * pAge - 2}
                width={TILE_W + 12 * pAge + 4}
                height={TILE_H + 12 * pAge + 4}
                rx={16}
                fill="none"
                stroke={pulse!.colour}
                strokeWidth={2.5}
                opacity={1 - pAge}
              />
            )}
            <rect
              width={TILE_W}
              height={TILE_H}
              rx={12}
              fill={b.external ? '#f4f5f2' : '#ffffff'}
              stroke={b.external ? '#a3a9b3' : '#dfe3e8'}
              strokeDasharray={b.external ? '5 4' : undefined}
              filter="url(#shadow)"
            />
            <rect x={0} y={0} width={TILE_W} height={5} rx={2.5} fill={b.colour} opacity={0.85} />
            <g transform="translate(12 19)">
              <Icon id={b.id} colour={b.colour} />
            </g>
            <text x={44} y={29} fontSize={13} fontWeight={650} fill="#1f2937">
              {b.name}
            </text>
            <text x={44} y={45} fontSize={9.5} fill="#6b7280">
              {b.purpose.length > 24 ? b.purpose.slice(0, 23) + '…' : b.purpose}
            </text>
          </g>
        );
      })}

      {/* Parcels: new work and planted attacks */}
      {anim.parcels.map((p, i) => {
        const f = Math.min(1, (now - p.motion.t0) / p.motion.dur);
        let d = f * p.motion.total;
        let pt = p.motion.pts[0];
        for (let k = 0; k < p.motion.lens.length; k++) {
          if (d <= p.motion.lens[k]) {
            const a = p.motion.pts[k];
            const b = p.motion.pts[k + 1];
            const t = p.motion.lens[k] ? d / p.motion.lens[k] : 1;
            pt = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
            break;
          }
          d -= p.motion.lens[k];
          pt = p.motion.pts[k + 1];
        }
        return (
          <g key={i} transform={`translate(${pt.x} ${pt.y})`}>
            {p.tainted && <circle r={14} fill={RED} opacity={0.35} filter="url(#glow)" />}
            <CargoGlyph cargo={p.cargo} tainted={p.tainted} />
          </g>
        );
      })}

      {/* Finding ripples */}
      {anim.ripples.map((r, i) => {
        if (now < r.born) return null;
        const age = (now - r.born) / 5000;
        return (
          <g key={i}>
            <circle cx={r.at.x} cy={r.at.y} r={30 + age * 70} fill="none" stroke={r.colour} strokeWidth={3} opacity={1 - age} />
            <circle cx={r.at.x} cy={r.at.y} r={20 + age * 40} fill="none" stroke={r.colour} strokeWidth={2} opacity={(1 - age) * 0.6} />
            <g opacity={Math.min(1, (1 - age) * 2)} transform={`translate(${r.at.x} ${r.at.y - 52})`}>
              <rect x={-(r.label.length * 3.2 + 14)} y={-11} width={r.label.length * 6.4 + 28} height={20} rx={10} fill={r.colour} />
              <text textAnchor="middle" y={3.5} fontSize={10.5} fontWeight={600} fill="#fff">
                ⚠ {r.label}
              </text>
            </g>
          </g>
        );
      })}

      {/* Agents */}
      {sprites.map((s) => {
        const cfg = AGENTS.find((a) => a.id === s.id)!;
        return (
          <g key={s.id} transform={`translate(${s.pos.x} ${s.pos.y})`} opacity={s.working ? 1 : 0.82}>
            {s.tainted && <circle r={20} fill={RED} opacity={0.45} filter="url(#glow)" />}
            {s.working && (
              <circle r={16} fill="none" stroke={cfg.colour} strokeWidth={2} strokeDasharray="4 4" opacity={0.7}>
                <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="3s" repeatCount="indefinite" />
              </circle>
            )}
            <circle r={11.5} fill={cfg.colour} stroke="#fff" strokeWidth={2.5} />
            <text textAnchor="middle" y={4} fontSize={11} fontWeight={700} fill="#fff">
              {cfg.name[0]}
            </text>
            <g transform="translate(13 -12) scale(0.9)">
              <CargoGlyph cargo={s.cargo} tainted={s.tainted} />
            </g>
          </g>
        );
      })}
      {sprites.map((s) =>
        s.bubble && now < s.bubble.until ? (
          <Bubble
            key={'b' + s.id}
            x={s.pos.x}
            y={s.pos.y}
            text={s.bubble.text}
            tainted={s.bubble.tainted}
            opacity={Math.min(1, (s.bubble.until - now) / 400)}
          />
        ) : null,
      )}

      {/* Legend */}
      <g transform="translate(186 560)">
        <rect width={520} height={36} rx={10} fill="#ffffff" opacity={0.9} stroke="#e2e6ea" />
        {AGENTS.map((a, i) => (
          <g key={a.id} transform={`translate(${16 + i * 88} 18)`}>
            <circle r={6} fill={a.colour} />
            <text x={11} y={4} fontSize={10.5} fill="#374151">
              {a.name}
            </text>
          </g>
        ))}
        <g transform="translate(372 18)">
          <line x1={0} x2={22} y1={0} y2={0} stroke={RED} strokeWidth={3} strokeDasharray="6 4" />
          <text x={28} y={4} fontSize={10.5} fill="#374151">
            Attacker content
          </text>
        </g>
      </g>
    </svg>
  );
}
