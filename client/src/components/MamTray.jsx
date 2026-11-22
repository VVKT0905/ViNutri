/**
 * HÌNH MÂM CƠM (nhìn từ trên xuống) – điểm nhấn thị giác của ViNutri.
 * Nồi cơm ở giữa, các đĩa quanh mâm, mỗi thành viên một chỗ ngồi quanh mâm.
 * Chọn một chỗ ngồi => mỗi đĩa tô phần (hình quạt) và ghi số gram của người đó; món người đó không ăn bị làm mờ.
 */
const C = 200; // tâm mâm
const ROLE = {
  STAPLE: { rim: '#233f8c', fill: '#ffffff' },
  PROTEIN: { rim: '#a8322d', fill: '#ffffff' },
  VEG: { rim: '#3e7b3e', fill: '#ffffff' },
  SOUP: { rim: '#233f8c', fill: '#f5f7fc' },
  EXTRA: { rim: '#b3641c', fill: '#fffaf3' },
};

const polar = (r, deg) => [C + r * Math.cos((deg * Math.PI) / 180), C + r * Math.sin((deg * Math.PI) / 180)];

/** Hình quạt từ 12 giờ, chiếm tỉ lệ `frac` của đĩa. */
function wedge(cx, cy, r, frac) {
  if (frac >= 0.999) return `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`;
  const a = -Math.PI / 2 + frac * 2 * Math.PI;
  const x = cx + r * Math.cos(a);
  const y = cy + r * Math.sin(a);
  return `M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 ${frac > 0.5 ? 1 : 0} 1 ${x} ${y} Z`;
}

/** Ngắt tên món thành tối đa 2 dòng ~12 ký tự. */
function lines(name, max = 11) {
  const words = name.replace(/\s*\(.*?\)\s*/g, ' ').trim().split(/\s+/);
  const out = [''];
  for (const w of words) {
    const cur = out[out.length - 1];
    if (!cur || (cur + ' ' + w).length <= max) out[out.length - 1] = cur ? `${cur} ${w}` : w;
    else if (out.length < 2) out.push(w);
    else {
      out[1] = `${out[1]}…`;
      break;
    }
  }
  return out;
}

function Plate({ x, y, r, dish, selected, fmt }) {
  const style = ROLE[dish.role] || ROLE.PROTEIN;
  const share = selected != null ? dish.shares[selected] ?? 0 : null;
  const dim = selected != null && !share;
  const frac = share ? Math.min(1, share / dish.totalGrams) : 0;
  const name = lines(dish.name);
  return (
    <g opacity={dim ? 0.32 : 1}>
      <circle cx={x} cy={y} r={r} fill={style.fill} stroke={style.rim} strokeWidth={dish.role === 'STAPLE' ? 3.5 : 2.2} strokeDasharray={dish.role === 'EXTRA' ? '5 4' : undefined} />
      {dish.role === 'SOUP' && <circle cx={x} cy={y} r={r - 6} fill="none" stroke={style.rim} strokeOpacity="0.35" />}
      {share ? <path d={wedge(x, y, r - 3, frac)} fill={style.rim} fillOpacity="0.16" /> : null}
      {name.map((l, i) => (
        <text key={i} x={x} y={y + (i - (name.length - 1) / 2) * 13.5 - (selected != null ? 6 : 0) + 4} textAnchor="middle" fontSize="12" fontWeight="600" fill="#1c2330">
          {l}
        </text>
      ))}
      {selected != null && (
        <text x={x} y={y + name.length * 7 + 13} textAnchor="middle" fontSize="12.5" fontWeight="700" fill={share ? style.rim : '#687181'}>
          {share ? fmt(dish, share) : 'không ăn'}
        </text>
      )}
    </g>
  );
}

/**
 * @param {object} p
 * @param {Array<{id, name, role:'STAPLE'|'PROTEIN'|'VEG'|'SOUP'|'EXTRA', totalGrams:number, shares:Record<number,number>}>} p.dishes
 * @param {Array<{id, label:string, initial:string}>} p.members
 * @param {number|null} p.selected
 * @param {(id:number|null)=>void} [p.onSelect]
 * @param {(dish, grams:number)=>string} p.fmt
 */
export default function MamTray({ dishes, members, selected = null, onSelect, fmt, title = 'Mâm cơm' }) {
  const staple = dishes.find((d) => d.role === 'STAPLE');
  const ring = dishes.filter((d) => d !== staple);
  const plateR = ring.length > 5 ? 34 : 41;
  const seatStart = members.length === 4 ? -135 : -90;
  return (
    <svg viewBox="-28 -30 456 460" role="img" aria-label={title}>
      <title>{title}</title>
      {/* mâm nhôm */}
      <circle cx={C} cy={C} r="150" fill="#e6e9e3" stroke="#c9ccc6" strokeWidth="9" />
      <circle cx={C} cy={C} r="139" fill="none" stroke="#d6d9d3" />
      {staple && <Plate x={C} y={C} r={46} dish={staple} selected={selected} fmt={fmt} />}
      {ring.map((d, i) => {
        const [x, y] = polar(staple ? 98 : 72, -90 + (i * 360) / ring.length);
        return <Plate key={d.id} x={x} y={y} r={plateR} dish={d} selected={selected} fmt={fmt} />;
      })}
      {/* chỗ ngồi */}
      {members.map((m, i) => {
        const deg = seatStart + (i * 360) / members.length;
        const [x, y] = polar(186, deg);
        const on = selected === m.id;
        const below = Math.sin((deg * Math.PI) / 180) > -0.2;
        return (
          <g
            key={m.id}
            className="seat"
            role="button"
            tabIndex={onSelect ? 0 : -1}
            aria-pressed={on}
            aria-label={`Xem phần của ${m.label}`}
            onClick={() => onSelect?.(on ? null : m.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect?.(on ? null : m.id);
              }
            }}
          >
            <circle className="bowl" cx={x} cy={y} r="19" fill={on ? '#233f8c' : '#fff'} stroke="#233f8c" strokeWidth="2" />
            <text x={x} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="700" fill={on ? '#fff' : '#233f8c'}>
              {m.initial}
            </text>
            <text x={x} y={below ? y + 38 : y - 28} textAnchor="middle" fontSize="13.5" fontWeight={on ? 700 : 500} fill="#1c2330">
              {m.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
