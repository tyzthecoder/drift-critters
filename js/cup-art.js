// The pictures of the Grand Prix, drawn in code: an emblem for every cup and the trophies. All SVG, so they are sharp at any size.
let count = 0;
const wave = (y, h, w = 25) => { let d = `M0 ${y}`; for (let x = 0; x < 200; x += w * 2) d += ` q${w / 2} ${-h} ${w} 0 t${w} 0`; return `${d} V200 H0 Z`; };
const pine = (x, y, s, c) => `<path fill="${c}" d="M${x} ${y - 46 * s} l${15 * s} ${20 * s} h${-7 * s} l${13 * s} ${18 * s} h${-42 * s} l${13 * s} ${-18 * s} h${-7 * s} Z"/><rect x="${x - 3 * s}" y="${y - 9 * s}" width="${6 * s}" height="${10 * s}" fill="#6b4a38"/>`;
const SCENES = {
  // four quarters, one for every season, with a road winding through all of them
  seasons: () => `<path fill="#8fd0e8" d="M0 0H100V100H0Z"/><path fill="#f0a552" d="M100 0H200V100H100Z"/><path fill="#3f4680" d="M100 100H200V200H100Z"/><path fill="#ffc4d4" d="M0 100H100V200H0Z"/>
    <circle cx="38" cy="36" r="17" fill="#ffe066"/><path fill="#6db4c4" d="M0 74q25-10 50 0t50 0V100H0Z"/><path fill="#fff8e8" d="M58 72V44l20 26Z"/><path fill="#d66a60" d="M54 74h28l-6 9H60Z"/>
    <path fill="#c4583f" d="M150 18c5 12 18 8 18 20 9 3 5 15-4 14-3 9-11 9-14 4-3 5-11 5-14-4-9 1-13-11-4-14 0-12 13-8 18-20Z"/><path stroke="#7d3f2c" stroke-width="4" stroke-linecap="round" d="M150 40V78"/><path fill="#e8bd66" d="M116 74l7-7 7 7-7 7ZM176 66l6-6 6 6-6 6Z"/>
    <circle cx="168" cy="126" r="13" fill="#f7efd2"/><circle cx="173" cy="122" r="12" fill="#3f4680"/><path fill="#c9c6e6" d="M124 176v-22a11 11 0 0 1 22 0v22ZM152 182v-14a8 8 0 0 1 16 0v14Z"/><path fill="#57608f" d="M100 176q50-10 100 2v22H100Z"/>
    <path fill="none" stroke="#7a4a44" stroke-width="6" stroke-linecap="round" d="M8 186q30-6 40-34 6-16 34-22"/><g fill="#f27fa4"><circle cx="46" cy="150" r="9"/><circle cx="58" cy="138" r="10"/><circle cx="74" cy="130" r="11"/><circle cx="30" cy="172" r="8"/></g><g fill="#fff0f4"><circle cx="58" cy="138" r="3.5"/><circle cx="74" cy="130" r="4"/><circle cx="46" cy="150" r="3"/></g>
    <path fill="none" stroke="#2f2836" stroke-width="25" d="M100-5c-30 34 34 62 0 105s34 70 0 105"/><path fill="none" stroke="#8d8279" stroke-width="18" d="M100-5c-30 34 34 62 0 105s34 70 0 105"/><path fill="none" stroke="#fff3d6" stroke-width="3" stroke-dasharray="11 9" d="M100-5c-30 34 34 62 0 105s34 70 0 105"/>`,
  grass: () => `<path fill="#a9dcee" d="M0 0H200V200H0Z"/><g fill="#fff" opacity=".85"><circle cx="38" cy="44" r="13"/><circle cx="54" cy="38" r="17"/><circle cx="72" cy="46" r="12"/><circle cx="168" cy="66" r="11"/><circle cx="182" cy="62" r="13"/></g>
    <path fill="#8cc46f" d="M0 132q50-34 104-14t96-10V200H0Z"/><path fill="#6fae5a" d="M0 158q60-22 110-6t90-6V200H0Z"/>
    <path fill="#f6ead2" d="M92 138l6-58h24l6 58Z"/><path fill="#ded0b4" d="M112 80h10l6 58h-14Z"/><path fill="#d66a60" d="M94 82q16-26 32 0Z"/><rect x="104" y="116" width="12" height="22" rx="6" fill="#7d5a43"/>
    <g transform="translate(110 76)"><g id="sails">${[20, 110, 200, 290].map((a) => `<g transform="rotate(${a})"><rect x="-2" y="-52" width="4" height="52" fill="#7d5a43"/><path fill="#fff8ee" stroke="#a67b58" stroke-width="2" d="M3-50h13V-14H3Z"/></g>`).join('')}</g><circle r="6" fill="#5f4433"/></g>
    <path fill="#e2435a" d="M22 158q0-28 26-28t26 28Z"/><path fill="#f7efdf" d="M40 157h16l3 24H37Z"/><g fill="#fff"><circle cx="38" cy="147" r="5"/><circle cx="54" cy="141" r="4"/><circle cx="62" cy="152" r="4"/></g>
    <path fill="none" stroke="#2f5a3c" stroke-width="25" d="M200 176q-60-20-90 6t-70 26"/><path fill="none" stroke="#8b8791" stroke-width="18" d="M200 176q-60-20-90 6t-70 26"/><path fill="none" stroke="#fff3d6" stroke-width="3" stroke-dasharray="11 9" d="M200 176q-60-20-90 6t-70 26"/>`,
  city: () => `<path fill="#3a2f6c" d="M0 0H200V200H0Z"/><path fill="#e0709a" opacity=".75" d="M0 88H200V200H0Z"/><path fill="#ffb08a" opacity=".7" d="M0 122H200V200H0Z"/><circle cx="142" cy="92" r="31" fill="#ffe0a0"/>
    <path fill="#2c2552" d="M0 96h22V70h24v34h12V48h30v58h10V80h26v30h16V60h28v44h12V84h20V200H0Z"/>
    <g fill="#ffd97a">${[[28, 78], [38, 78], [28, 92], [64, 58], [76, 58], [64, 72], [76, 86], [104, 90], [116, 90], [104, 104], [148, 70], [160, 70], [148, 84], [160, 98], [186, 94], [8, 108]].map(([x, y]) => `<rect x="${x}" y="${y}" width="6" height="8"/>`).join('')}</g>
    <path fill="none" stroke="#5ce1e6" stroke-width="4" d="M56 46v-14h34v14"/><path fill="none" stroke="#ff6fa8" stroke-width="4" d="M138 58V42h32v16"/>
    <path fill="#1f1a3d" d="M0 200V150l200-18v68Z"/><path fill="#57536a" d="M0 200v-42l200-18v60Z"/><path stroke="#ffd97a" stroke-width="4" stroke-dasharray="16 12" d="M0 180l200-18"/>
    <g transform="translate(52 128)"><rect width="86" height="38" rx="7" fill="#f2b530"/><path fill="#f2b530" d="M84 14h16q7 0 7 8v16H84Z"/><rect x="5" y="6" width="74" height="13" rx="3" fill="#5f7f96"/><path stroke="#f2b530" stroke-width="3" d="M20 5v15M35 5v15M50 5v15M65 5v15"/><rect y="24" width="107" height="3" fill="#2b2733"/><circle cx="21" cy="39" r="9" fill="#2b2733"/><circle cx="21" cy="39" r="4" fill="#b9c0c8"/><circle cx="82" cy="39" r="9" fill="#2b2733"/><circle cx="82" cy="39" r="4" fill="#b9c0c8"/></g>`,
  desert: () => `<path fill="#a98bb8" d="M0 0H200V200H0Z"/><path fill="#ffb07a" opacity=".8" d="M0 44H200V200H0Z"/><path fill="#ffd39a" opacity=".8" d="M0 92H200V200H0Z"/><circle cx="60" cy="64" r="26" fill="#fff0c4"/>
    <path fill="#c49a63" d="M118 40l66 92H52Z"/><path fill="#e2be82" d="M118 40L52 132h66Z"/><g stroke="#a67f4c" stroke-width="2" opacity=".6"><path d="M97 70h43M83 90h72M68 110h101"/></g><path fill="#5a3b26" d="M106 132v-15q12-13 24 0v15Z"/>
    <path fill="#f0cf90" d="M0 128q54-18 104 4t96-8V200H0Z"/><path fill="#e0b56e" d="M0 156q64-20 116-2t84-8V200H0Z"/>
    <path fill="#6f9a58" d="M28 168v-46a9 9 0 0 1 18 0v18h7v-11a6 6 0 0 1 12 0v15a8 8 0 0 1-8 8H46v16ZM28 152h-6a8 8 0 0 1-8-8v-9a5 5 0 0 1 10 0v6h4Z"/>
    <path fill="none" stroke="#7a4524" stroke-width="25" d="M210 170q-54-18-84 4t-78 34"/><path fill="none" stroke="#c98d55" stroke-width="18" d="M210 170q-54-18-84 4t-78 34"/><path fill="none" stroke="#fff1d4" stroke-width="3" stroke-dasharray="11 9" d="M210 170q-54-18-84 4t-78 34"/>`,
  ocean: () => `<path fill="#0f4f7c" d="M0 0H200V200H0Z"/><path fill="#1f86b0" d="M0 0H200V104H0Z"/><path fill="#5fd0e0" opacity=".55" d="M0 0H200V44H0Z"/><g fill="#d8fbff" opacity=".25"><path d="M30 0h24L18 150H-8ZM92 0h18L96 170H60ZM150 0h26l-6 150h-34Z"/></g>
    <g fill="#d6e4dc"><path d="M118 92h62v8h-62ZM114 148h70v9h-70ZM112 92l37-22 37 22Z"/><path d="M122 102h9v46h-9ZM138 102h9v46h-9ZM153 102h9v46h-9ZM169 102h9v46h-9Z"/></g><path fill="#e6c25a" d="M112 92h74v4h-74Z"/>
    <path fill="#f0dcae" d="M0 158q50-16 100-2t100-6V200H0Z"/>
    <path fill="none" stroke="#ff7f8e" stroke-width="9" stroke-linecap="round" d="M30 168V124M30 146l-16-17M30 138l17-18M47 120v-14M14 129v-12"/><path fill="none" stroke="#3f9a6a" stroke-width="7" stroke-linecap="round" d="M72 170q-10-18 0-34t0-34M88 170q9-14 0-27t0-24"/>
    <g transform="translate(66 62)"><ellipse rx="31" ry="21" fill="#64783c"/><path fill="#7a8f4a" d="M-18-9l18-8 18 8v15l-18 10-18-10Z"/><circle cx="37" cy="-7" r="11" fill="#9fbe78"/><circle cx="41" cy="-10" r="2.4" fill="#20242f"/><path fill="#8fae6a" d="M16 12l22 21q-19 5-32-14ZM-18 14l-10 18q-11-3-6-22ZM12-17l13-17q-19-2-27 14Z"/></g>
    <g fill="#ffb03c"><path d="M124 48q12-11 25 0-13 11-25 0l-9-8v16Z"/><path d="M152 30q9-8 18 0-9 8-18 0l-7-6v12Z"/></g><g fill="none" stroke="#e9ffff" stroke-width="2.5"><circle cx="108" cy="32" r="6"/><circle cx="99" cy="16" r="4"/><circle cx="182" cy="58" r="5"/></g>
    <path fill="none" stroke="#123f66" stroke-width="25" d="M-8 194q58-26 100-8t116-10"/><path fill="none" stroke="#d0ae7e" stroke-width="18" d="M-8 194q58-26 100-8t116-10"/><path fill="none" stroke="#fff8e6" stroke-width="3" stroke-dasharray="11 9" d="M-8 194q58-26 100-8t116-10"/>`,
  custom: () => `<path fill="#2f6f70" d="M0 0H200V200H0Z"/><g stroke="#ffffff" stroke-opacity=".13" stroke-width="2">${[20, 40, 60, 80, 100, 120, 140, 160, 180].map((p) => `<path d="M${p} 0V200M0 ${p}H200"/>`).join('')}</g>
    <path fill="none" stroke="#163a3c" stroke-width="30" stroke-linejoin="round" d="M46 150C10 110 40 44 82 58s28 44 58 22 46 30 22 58-74 52-116 12Z"/><path fill="none" stroke="#f7efdf" stroke-width="20" stroke-linejoin="round" d="M46 150C10 110 40 44 82 58s28 44 58 22 46 30 22 58-74 52-116 12Z"/><path fill="none" stroke="#58aea6" stroke-width="3" stroke-dasharray="11 9" d="M46 150C10 110 40 44 82 58s28 44 58 22 46 30 22 58-74 52-116 12Z"/>
    <g transform="translate(150 146) rotate(45)"><rect x="-8" y="-74" width="16" height="66" fill="#e8bd66"/><path fill="#d9a951" d="M0-74h8v66H0Z"/><rect x="-8" y="-84" width="16" height="11" rx="3" fill="#d66a60"/><path fill="#f3dfb8" d="M-8-8H8L0 12Z"/><path fill="#2f2836" d="M-3 5h6l-3 7Z"/></g>
    ${[[46, 150, '#d66a60'], [82, 58, '#e8bd66'], [162, 82, '#8573a8']].map(([x, y, c]) => `<path fill="${c}" stroke="#163a3c" stroke-width="3" d="M${x} ${y}c-22-22-14-40 0-40s22 18 0 40Z"/><circle cx="${x}" cy="${y - 25}" r="5" fill="#fff"/>`).join('')}`,
};
// a round badge with a ring in the cup's own colours
export function cupEmblem(cup) {
  const id = `cup${++count}`;
  return `<svg class="emblem" viewBox="0 0 200 200" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="100" cy="100" r="86"/></clipPath></defs><circle cx="100" cy="100" r="98" fill="${cup.deep}"/><circle cx="100" cy="100" r="93" fill="${cup.light}"/><g clip-path="url(#${id})">${(SCENES[cup.id] ?? SCENES.custom)()}</g><circle cx="100" cy="100" r="86" fill="none" stroke="${cup.deep}" stroke-width="4"/></svg>`;
}
// the same scene, wide, behind the chosen cup
export function cupBanner(cup) {
  return `<svg class="cup-scene" viewBox="0 34 200 126" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${(SCENES[cup.id] ?? SCENES.custom)()}</svg>`;
}
// gold is the tallest, with wings; silver a chalice with handles; bronze a shield on a foot. null = an empty place in the cabinet
const SHAPES = {
  gold: (c, d) => `<path fill="none" stroke="${c}" stroke-width="7" d="M31 24C8 20 8 54 36 56M89 24c23-4 23 30-5 32"/><path fill="${c}" d="M30 14H90q2 48-24 58v14H54V72Q28 62 30 14Z"/><path fill="${d}" opacity=".55" d="M60 14H90q2 48-24 58v14h-6Z"/><path fill="${d}" d="M42 86h36v9H42Z"/><path fill="${c}" d="M36 95h48v13H36Z"/><path fill="#fff" opacity=".85" d="m60 27 4.600 9.700 10.700 1.300-7.900 7.300 2.100 10.500L60 50.600l-9.500 5.200 2.100-10.500-7.900-7.300 10.700-1.300Z"/>`,
  silver: (c, d) => `<path fill="none" stroke="${c}" stroke-width="6" d="M34 34c-20 0-16 24 6 24M86 34c20 0 16 24-6 24"/><path fill="${c}" d="M32 26H88q0 44-22 50v14H54V76Q32 70 32 26Z"/><path fill="${d}" opacity=".5" d="M60 26H88q0 44-22 50v14h-6Z"/><path fill="${d}" d="M40 90h40v8H40Z"/><path fill="${c}" d="M35 98h50v10H35Z"/><path fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".9" d="M53 42q8-7 13 0t-13 17h15"/>`,
  bronze: (c, d) => `<path fill="${c}" d="M36 34H84v26q0 18-24 28-24-10-24-28Z"/><path fill="${d}" opacity=".5" d="M60 34H84v26q0 18-24 28Z"/><path fill="${d}" d="M55 86h10v10H55Z"/><path fill="${c}" d="M40 96h40v12H40Z"/><path fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".9" d="M53 47h13l-7 9q9 0 7 9t-13 5"/>`,
};
export function trophyArt(trophy) {
  if (!trophy) return '<svg class="trophy none" viewBox="0 0 120 120" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="7 7" d="M32 22H88q2 46-22 54v14H54V76Q30 68 32 22ZM38 94h44v12H38Z"/></svg>';
  return `<svg class="trophy ${trophy.id}" viewBox="0 0 120 120" aria-hidden="true">${SHAPES[trophy.id](trophy.color, trophy.deep)}</svg>`;
}
