import React from 'react';
import type { TechniqueDiagramId } from '../../data/practice_module';

/**
 * SVG-схемы приёмов.
 *
 * Часть техники невозможно передать звуком движка: угол медиатора, точка
 * удара, прижим струны, бенд, вибрато, слайд, пулл-офф, palm-mute, свип,
 * таппинг. Здесь они нарисованы — так ученик видит, куда именно ставить
 * руку и куда направлено движение.
 *
 * Схемы нарисованы по общепринятым правилам постановки рук: прижим струны
 * сразу за ладом, точка удара вдоль струны, угол медиатора, опора пальцев
 * на ладах.
 */

const STRING = 'rgba(255,255,255,0.35)';
const FRET = 'rgba(255,255,255,0.22)';
const ACCENT = 'var(--accent)';
const BLUE = 'var(--accent-blue)';
const AMBER = '#ffb800';
const TEXT = 'var(--text-primary)';
const MUTED = 'var(--text-muted)';

const W = 440;
const H = 210;

const ArrowDefs = ({ uid }: { uid: string }) => (
  <defs>
    <marker id={`arr-accent-${uid}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill={ACCENT} />
    </marker>
    <marker id={`arr-blue-${uid}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill={BLUE} />
    </marker>
    <marker id={`arr-amber-${uid}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill={AMBER} />
    </marker>
  </defs>
);

interface Props {
  uid: string;
}

const Lbl = ({
  x,
  y,
  children,
  color = MUTED,
  size = 10,
  anchor = 'start',
}: {
  x: number;
  y: number;
  children: React.ReactNode;
  color?: string;
  size?: number;
  anchor?: 'start' | 'middle' | 'end';
}) => (
  <text x={x} y={y} fill={color} fontSize={size} fontFamily="system-ui, sans-serif" textAnchor={anchor} fontWeight="600">
    {children}
  </text>
);

/** Медиатор: остриё смотрит влево-вниз. */
const Pick = ({ x, y, rotate = 0, color = BLUE }: { x: number; y: number; rotate?: number; color?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
    <path d="M 0 0 L 30 -11 L 34 9 Z" fill={color} opacity="0.9" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
  </g>
);

/** Палец: кружок подушечки с коротким «телом». */
const Finger = ({
  x,
  y,
  color = ACCENT,
  r = 9,
  label,
  labelDy = -16,
}: {
  x: number;
  y: number;
  color?: string;
  r?: number;
  label?: string;
  labelDy?: number;
}) => (
  <g>
    <circle cx={x} cy={y} r={r} fill={color} opacity="0.85" />
    <circle cx={x} cy={y} r={r + 4} fill="none" stroke={color} strokeWidth="1" opacity="0.35" />
    {label ? (
      <Lbl x={x} y={y + labelDy} anchor="middle" color={TEXT} size={10}>
        {label}
      </Lbl>
    ) : null}
  </g>
);

/** Планка грифа (вид сбоку) с ладами. */
const NeckSide = ({ x = 30, y = 150, width = 380 }: { x?: number; y?: number; width?: number }) => (
  <g>
    <rect x={x} y={y} width={width} height="30" rx="6" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.18)" />
    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
      <rect key={i} x={x + 30 + i * 50} y={y} width="7" height="30" rx="2" fill="rgba(255,255,255,0.28)" />
    ))}
  </g>
);

// ─────────────────────────── Схемы ───────────────────────────

const PickAngle = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Медиатор под углом к струне
    </Lbl>

    {/* струна */}
    <line x1={30} y1={120} x2={410} y2={120} stroke={STRING} strokeWidth="2.5" />
    <Lbl x={30} y={138} size={9}>
      струна
    </Lbl>

    {/* медиатор под 45° */}
    <Pick x={190} y={120} rotate={-45} />
    <line x1={190} y1={120} x2={190 + 52} y2={120} stroke="rgba(255,255,255,0.3)" strokeWidth="1" strokeDasharray="4 4" />
    <line x1={190} y1={120} x2={190 + 37} y2={83} stroke="rgba(255,255,255,0.3)" strokeWidth="1" strokeDasharray="4 4" />
    <path d="M 242 120 A 52 52 0 0 0 226.8 83.2" fill="none" stroke={AMBER} strokeWidth="1.5" />
    <Lbl x={250} y={108} color={AMBER} size={11}>
      ≈45°
    </Lbl>

    <Lbl x={292} y={92} size={10} color={TEXT}>
      остриё уходит за струну
    </Lbl>
    <Lbl x={292} y={106} size={9}>
      медиатор «зацепит» струну —
    </Lbl>
    <Lbl x={292} y={114} size={9}>
      нота выйдет вялой
    </Lbl>
    <Lbl x={292} y={136} size={9}>
      при этом угол даёт ровную атаку
    </Lbl>
    <Lbl x={292} y={148} size={9}>
      без «заедания»
    </Lbl>

    <Lbl x={22} y={186} size={9}>
      Угол задаёт характер атаки: полностью параллельно струне — атака собранная и короткая,
    </Lbl>
    <Lbl x={22} y={199} size={9}>
      под большим углом — атака «размазывается», но звук богаче верхами.
    </Lbl>
  </>
);

const AttackPoint = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Где медиатор встречает струну
    </Lbl>

    {/* гриф */}
    <rect x={30} y={62} width={150} height={96} rx={10} fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.18)" />
    {/* корпус */}
    <path
      d="M 180 56 Q 300 34 392 74 Q 412 100 392 126 Q 300 166 180 144 Z"
      fill="rgba(255,255,255,0.06)"
      stroke="rgba(255,255,255,0.18)"
    />
    {/* лады */}
    {[0, 1, 2, 3].map((i) => (
      <line key={i} x1={48 + i * 34} y1={62} x2={48 + i * 34} y2={158} stroke={FRET} strokeWidth="2" />
    ))}
    {/* струны */}
    {[78, 96, 114, 132].map((y) => (
      <line key={y} x1={40} y1={y} x2={396} y2={y} stroke={STRING} strokeWidth="1.6" />
    ))}
    {/* бридж */}
    <rect x={344} y={62} width="9" height="96" rx="2" fill="rgba(255,255,255,0.45)" />
    {/* звукосниматели */}
    <rect x={268} y={74} width="16" height="72" rx="3" fill="rgba(255,255,255,0.14)" />
    <rect x={296} y={74} width="16" height="72" rx="3" fill="rgba(255,255,255,0.14)" />

    {/* точки удара */}
    <Pick x={132} y={132} rotate={-90} color={BLUE} />
    <path d="M 132 140 L 132 176" stroke={BLUE} strokeWidth="1.5" strokeDasharray="3 3" />
    <Lbl x={132} y={190} anchor="middle" color={TEXT} size={10}>
      у грифа
    </Lbl>
    <Lbl x={132} y={203} anchor="middle" size={9}>
      мягко, округло
    </Lbl>

    <Pick x={318} y={132} rotate={-90} color={ACCENT} />
    <path d="M 318 140 L 318 176" stroke={ACCENT} strokeWidth="1.5" strokeDasharray="3 3" />
    <Lbl x={318} y={190} anchor="middle" color={TEXT} size={10}>
      у бриджа
    </Lbl>
    <Lbl x={318} y={203} anchor="middle" size={9}>
      ярко, звонко, слышно в миксе
    </Lbl>
  </>
);

const FretPosition = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Где палец прижимает струну
    </Lbl>

    {/* ладовый порожек и лад, к которому прижимается струна */}
    <rect x={78} y={54} width="8" height="110" rx="2" fill="rgba(255,255,255,0.4)" />
    <rect x={342} y={54} width="6" height="110" rx="2" fill={FRET} />
    {/* струны */}
    {[82, 108, 134].map((y) => (
      <line key={y} x1={26} y1={y} x2={424} y2={y} stroke={STRING} strokeWidth="2" />
    ))}
    {/* место, где струна ложится на лад */}
    <rect x={342} y={92} width="6" height="32" rx="2" fill={ACCENT} opacity="0.6" />
    <Lbl x={26} y={70} size={8} color={MUTED}>
      к колкам
    </Lbl>
    <Lbl x={424} y={70} anchor="end" size={8} color={MUTED}>
      к подставке
    </Lbl>

    {/* палец у лада — струна прижата к металлу */}
    <Finger x={326} y={108} color={ACCENT} label="у лада" labelDy={-18} />
    <Lbl x={326} y={150} anchor="middle" size={9} color={ACCENT}>
      чисто, без звона
    </Lbl>

    {/* палец в середине лада */}
    <Finger x={214} y={108} color={AMBER} label="в середине лада" labelDy={-18} />
    <Lbl x={214} y={150} anchor="middle" size={9} color={AMBER}>
      мягче, может звенеть
    </Lbl>

    {/* рабочая зона */}
    <line x1={214} y1={186} x2={342} y2={186} stroke={BLUE} strokeWidth="1.5" />
    <line x1={214} y1={181} x2={214} y2={191} stroke={BLUE} strokeWidth="1.5" />
    <line x1={342} y1={181} x2={342} y2={191} stroke={BLUE} strokeWidth="1.5" />
    <Lbl x={278} y={178} anchor="middle" size={9} color={BLUE}>
      рабочая зона: между серединой лада и ладом
    </Lbl>
    <Lbl x={82} y={202} anchor="middle" size={8} color={MUTED}>
      ладовый порожек
    </Lbl>
    <Lbl x={345} y={202} size={8} color={MUTED}>
      лад
    </Lbl>
  </>
);

const Barre = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Барр: палец ложится на все струны
    </Lbl>

    <rect x={80} y={54} width="8" height="112" rx="2" fill="rgba(255,255,255,0.4)" />
    <rect x={300} y={54} width="6" height="112" rx="2" fill={FRET} />
    {[72, 88, 104, 120, 136, 152].map((y) => (
      <line key={y} x1={40} y1={y} x2={400} y2={y} stroke={STRING} strokeWidth="2" />
    ))}

    {/* палец поперёк струн, сразу за ладом */}
    <rect x={272} y={62} width="28" height="100" rx="12" fill={ACCENT} opacity="0.32" />
    <rect x={278} y={62} width="14" height="100" rx="7" fill={ACCENT} opacity="0.85" />
    <Lbl x={316} y={96} size={10} color={TEXT}>
      указательный
    </Lbl>
    <Lbl x={316} y={110} size={10} color={TEXT}>
      на всех струнах
    </Lbl>

    <Lbl x={22} y={186} size={9}>
      Прижим не «в струну», а на лад: палец стоит сразу за ладом
    </Lbl>
    <Lbl x={22} y={198} size={9}>
      и давит ровно настолько, чтобы струны звучали чисто.
    </Lbl>
  </>
);

const Bend = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Бенд: тянем струну в сторону бриджа
    </Lbl>

    <NeckSide y={158} />
    {/* струна до бенда */}
    <path d="M 40 118 L 200 118" stroke={STRING} strokeWidth="2.5" />
    {/* загнутая струна */}
    <path d="M 200 118 Q 250 118 268 84 L 330 84" stroke={ACCENT} strokeWidth="2.5" fill="none" />
    <circle cx={200} cy={118} r="4" fill={ACCENT} />

    {/* рабочий палец */}
    <rect x={214} y={118} width="26" height="34" rx="12" fill={ACCENT} opacity="0.85" />
    <Lbl x={227} y={176} anchor="middle" size={10} color={TEXT}>
      рабочий
    </Lbl>
    {/* опорный палец */}
    <rect x={172} y={118} width="22" height="34" rx="11" fill={BLUE} opacity="0.8" />
    <Lbl x={160} y={176} anchor="middle" size={10} color={TEXT}>
      опорный
    </Lbl>

    {/* стрелка бенда */}
    <path d="M 250 112 Q 288 96 296 62" fill="none" stroke={AMBER} strokeWidth="2" markerEnd={`url(#arr-amber-${uid})`} />
    <Lbl x={306} y={70} size={10} color={AMBER}>
      тянем к бриджу
    </Lbl>
    <Lbl x={306} y={84} size={9}>
      до целой ноты: 7 → 9 (D → E)
    </Lbl>

    <Lbl x={22} y={194} size={9}>
      Опорный палец упирается в лад и не сдвигается. Тянут на 2-й и 3-й
    </Lbl>
    <Lbl x={22} y={206} size={9}>
      струнах — на толстой 6-й бенд не тянут.
    </Lbl>
  </>
);

const Vibrato = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Вибрато: палец качает струну
    </Lbl>

    <NeckSide y={158} />
    <path d="M 40 118 L 400 118" stroke={STRING} strokeWidth="2.5" />
    <path d="M 210 118 Q 230 104 250 118 Q 270 132 290 118" stroke={ACCENT} strokeWidth="2.5" fill="none" />

    <rect x={222} y={118} width="26" height="34" rx="12" fill={ACCENT} opacity="0.85" />
    <path d="M 235 100 Q 250 78 265 100" fill="none" stroke={AMBER} strokeWidth="2" markerEnd={`url(#arr-amber-${uid})`} />
    <path d="M 265 100 Q 250 78 235 100" fill="none" stroke={AMBER} strokeWidth="2" markerEnd={`url(#arr-amber-${uid})`} />
    <Lbl x={288} y={96} size={10} color={AMBER}>
      качаем
    </Lbl>
    <Lbl x={288} y={110} size={9}>
      амплитуда 1–2 мм
    </Lbl>
    <Lbl x={288} y={124} size={9}>
      5–7 колебаний в секунду
    </Lbl>

    <Lbl x={22} y={199} size={9}>
      Вибрато делает палец правой руки у края грифа: он отпускает и снова касается струны.
    </Lbl>
  </>
);

const Hammer = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Hammer-on: палец падает на лад
    </Lbl>

    <rect x={170} y={54} width="8" height="110" rx="2" fill="rgba(255,255,255,0.4)" />
    <rect x={280} y={54} width="6" height="110" rx="2" fill={FRET} />
    {[88, 118].map((y) => (
      <line key={y} x1={40} y1={y} x2={400} y2={y} stroke={STRING} strokeWidth="2.5" />
    ))}

    <circle cx={262} cy={60} r="10" fill={ACCENT} opacity="0.9" />
    <path d="M 262 74 L 262 100" stroke={ACCENT} strokeWidth="2" markerEnd={`url(#arr-accent-${uid})`} />
    <circle cx={262} cy={118} r="11" fill={ACCENT} opacity="0.3" />
    <Lbl x={262} y={150} anchor="middle" size={10} color={TEXT}>
      палец падает сам
    </Lbl>
    <Lbl x={262} y={164} anchor="middle" size={9}>
      медиатор в этот момент не трогает струну
    </Lbl>

    <Lbl x={22} y={196} size={9}>
      Удар короткий и точный: звук рождается в момент, когда палец прижал струну.
    </Lbl>
  </>
);

const Pull = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Pull-off: палец срывается со струны
    </Lbl>

    <rect x={90} y={54} width="8" height="110" rx="2" fill="rgba(255,255,255,0.4)" />
    <rect x={210} y={54} width="6" height="110" rx="2" fill={FRET} />
    <rect x={330} y={54} width="6" height="110" rx="2" fill={FRET} />
    {[88, 118].map((y) => (
      <line key={y} x1={40} y1={y} x2={400} y2={y} stroke={STRING} strokeWidth="2.5" />
    ))}

    <circle cx={312} cy={118} r="11" fill={ACCENT} opacity="0.9" />
    <path d="M 306 104 Q 270 82 212 96" fill="none" stroke={AMBER} strokeWidth="2" markerEnd={`url(#arr-amber-${uid})`} />
    <circle cx={192} cy={118} r="9" fill="none" stroke={ACCENT} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
    <Lbl x={300} y={150} anchor="middle" size={10} color={TEXT}>
      срываем вверх
    </Lbl>
    <Lbl x={300} y={164} anchor="middle" size={9}>
      к следующему ладу, а не в сторону
    </Lbl>

    <Lbl x={22} y={196} size={9}>
      Сначала зажимают обе ноты, играют нижнюю — и только потом срывают палец с верхней.
    </Lbl>
  </>
);

const Slide = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Слайд: палец ведёт струну
    </Lbl>

    <rect x={130} y={54} width="8" height="110" rx="2" fill="rgba(255,255,255,0.4)" />
    <rect x={230} y={54} width="6" height="110" rx="2" fill={FRET} />
    <rect x={330} y={54} width="6" height="110" rx="2" fill={FRET} />
    <line x1={40} y1={108} x2={400} y2={108} stroke={STRING} strokeWidth="2.5" />

    <circle cx={212} cy={108} r="11" fill={ACCENT} opacity="0.9" />
    <path d="M 228 100 L 302 100" stroke={AMBER} strokeWidth="2" markerEnd={`url(#arr-amber-${uid})`} />
    <path d="M 306 100 l 10 8 l -10 8 z" fill={AMBER} />
    <Lbl x={212} y={140} anchor="middle" size={10} color={TEXT}>
      палец прижат
    </Lbl>
    <Lbl x={240} y={92} anchor="middle" size={10} color={AMBER}>
      скользит, не отпуская
    </Lbl>
    <Lbl x={300} y={140} anchor="middle" size={9}>
      целевая нота
    </Lbl>

    <Lbl x={22} y={182} size={9}>
      Палец не отрывается от струны до конца движения — иначе это две отдельные ноты, а не слайд.
    </Lbl>
  </>
);

const PalmMute = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Palm-mute: ребро ладони на струнах
    </Lbl>

    <path d="M 120 50 Q 300 30 400 80 Q 418 110 398 140 Q 300 180 120 160 Z" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.18)" />
    {[76, 92, 108, 124, 140].map((y) => (
      <line key={y} x1={130} y1={y} x2={396} y2={y} stroke={STRING} strokeWidth="2" />
    ))}
    <rect x={348} y={60} width="10" height="100" rx="2" fill="rgba(255,255,255,0.45)" />

    {/* ребро ладони */}
    <rect x={286} y={64} width="22" height="92" rx="11" fill={ACCENT} opacity="0.8" />
    <Lbl x={272} y={54} anchor="end" size={10} color={TEXT}>
      ребро ладони
    </Lbl>
    <path d="M 300 70 L 300 40" stroke={ACCENT} strokeWidth="1.5" strokeDasharray="3 3" />

    <Lbl x={200} y={186} anchor="middle" size={9}>
      Ладонь касается струн у самого бриджа: звук укорачивается, но не исчезает.
    </Lbl>
    <Lbl x={200} y={200} anchor="middle" size={9}>
      Сильнее прижимать нельзя — нота пропадёт совсем.
    </Lbl>
  </>
);

const Sweep = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Свип: одно движение через струны
    </Lbl>

    {[70, 90, 110, 130, 150].map((y) => (
      <line key={y} x1={60} y1={y} x2={390} y2={y} stroke={STRING} strokeWidth="2.2" />
    ))}

    {/* медиатор по дуге */}
    <path d="M 150 66 Q 210 110 150 154" fill="none" stroke={BLUE} strokeWidth="2" markerEnd={`url(#arr-blue-${uid})`} />
    <Pick x={150} y={70} rotate={-70} color={BLUE} />

    {/* придерживающие пальцы */}
    <circle cx={250} cy={110} r="7" fill={ACCENT} opacity="0.8" />
    <circle cx={250} cy={130} r="7" fill={ACCENT} opacity="0.8" />
    <circle cx={250} cy={150} r="7" fill={ACCENT} opacity="0.8" />
    <Lbl x={262} y={180} size={9} color={ACCENT}>
      пальцы придерживают соседние струны
    </Lbl>

    <Lbl x={22} y={196} size={9}>
      Медиатор не переставляется, а скользит: звучит одна линия, а не набор отдельных нот.
    </Lbl>
  </>
);

const Alternate = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Переменный штрих: амплитуда симметрична
    </Lbl>

    <line x1={40} y1={110} x2={400} y2={110} stroke={STRING} strokeWidth="2.5" />
    <Pick x={200} y={110} rotate={-90} />

    <line x1={200} y1={62} x2={200} y2={158} stroke="rgba(255,255,255,0.22)" strokeWidth="1" strokeDasharray="4 4" />
    <path d="M 200 110 Q 214 84 200 62" fill="none" stroke={ACCENT} strokeWidth="2" markerEnd={`url(#arr-accent-${uid})`} />
    <path d="M 200 110 Q 186 136 200 158" fill="none" stroke={BLUE} strokeWidth="2" markerEnd={`url(#arr-blue-${uid})`} />

    <Lbl x={228} y={78} size={10} color={ACCENT}>
      вверх
    </Lbl>
    <Lbl x={228} y={146} size={10} color={BLUE}>
      вниз
    </Lbl>
    <Lbl x={120} y={76} size={9}>
      одинаковый ход в обе стороны
    </Lbl>

    <Lbl x={22} y={186} size={9}>
      Рука не останавливается в крайних точках: движение идёт по инерции, как маятник.
    </Lbl>
    <Lbl x={22} y={200} size={9}>
      Равные удары вверх и вниз — условие ровного темпа.
    </Lbl>
  </>
);

const Harmonic = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Гармоника: узел струны
    </Lbl>

    <rect x={90} y={54} width="8" height="110" rx="2" fill="rgba(255,255,255,0.4)" />
    <rect x={300} y={54} width="6" height="110" rx="2" fill={FRET} />
    <line x1={40} y1={108} x2={400} y2={108} stroke={STRING} strokeWidth="2.5" />

    {/* узел — ровно на ладу */}
    <path d="M 300 100 L 308 108 L 300 116 L 292 108 Z" fill={ACCENT} />
    <circle cx={300} cy={108} r="22" fill="none" stroke={ACCENT} strokeWidth="1" opacity="0.4" strokeDasharray="3 3" />

    {/* палец сверху */}
    <circle cx={300} cy={62} r="10" fill={ACCENT} opacity="0.85" />
    <path d="M 300 76 L 300 90" stroke={ACCENT} strokeWidth="2" markerEnd={`url(#arr-accent-${uid})`} />
    <Lbl x={300} y={150} anchor="middle" size={10} color={TEXT}>
      касаемся, не прижимая
    </Lbl>
    <Lbl x={300} y={164} anchor="middle" size={9} color={MUTED}>
      узел стоит ровно на ладу
    </Lbl>

    <Lbl x={118} y={74} size={10} color={BLUE}>
      12-й лад — октава
    </Lbl>
    <Lbl x={118} y={88} size={10} color={BLUE}>
      5-й — две октавы
    </Lbl>
    <Lbl x={118} y={102} size={10} color={BLUE}>
      7-й — квинта над октавой
    </Lbl>

    <Lbl x={22} y={190} size={9}>
      Струна делится на две части: если палец прижать — зазвучит обычная нота.
    </Lbl>
  </>
);

const Tapping = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Таппинг: обе руки на грифе
    </Lbl>

    <rect x={120} y={54} width="8" height="112" rx="2" fill="rgba(255,255,255,0.4)" />
    <rect x={230} y={54} width="6" height="112" rx="2" fill={FRET} />
    <rect x={330} y={54} width="6" height="112" rx="2" fill={FRET} />
    {[76, 94, 112, 130, 148].map((y) => (
      <line key={y} x1={40} y1={y} x2={400} y2={y} stroke={STRING} strokeWidth="2" />
    ))}

    {/* таппирующая рука */}
    <circle cx={240} cy={76} r="10" fill={ACCENT} opacity="0.9" />
    <circle cx={240} cy={94} r="10" fill={ACCENT} opacity="0.9" />
    <path d="M 240 56 L 240 40" stroke={ACCENT} strokeWidth="2" markerEnd={`url(#arr-accent-${uid})`} />
    <Lbl x={240} y={34} anchor="middle" size={10} color={TEXT}>
      левая рука бьёт
    </Lbl>

    {/* правая рука */}
    <Pick x={150} y={130} rotate={-90} color={BLUE} />
    <Lbl x={150} y={162} anchor="middle" size={10} color={BLUE}>
      правая держит пульс
    </Lbl>

    <Lbl x={22} y={196} size={9}>
      Удар пальцем вертикальный, струна звонит коротко — и звук не гаснет.
    </Lbl>
  </>
);

const StringSkip = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Скип струн: рука переносится целиком
    </Lbl>

    {[78, 100, 122, 144].map((y) => (
      <line key={y} x1={40} y1={y} x2={400} y2={y} stroke={STRING} strokeWidth="2.2" />
    ))}

    <circle cx={140} cy={100} r="11" fill={ACCENT} opacity="0.9" />
    <path d="M 156 92 Q 220 60 270 78" fill="none" stroke={AMBER} strokeWidth="2" markerEnd={`url(#arr-amber-${uid})`} />
    <circle cx={272} cy={78} r="11" fill={ACCENT} opacity="0.9" />
    <path d="M 140 116 L 272 94" stroke="rgba(255,255,255,0.2)" strokeWidth="1" strokeDasharray="4 4" />

    <Lbl x={140} y={132} anchor="middle" size={10} color={TEXT}>
      было
    </Lbl>
    <Lbl x={272} y={60} anchor="middle" size={10} color={TEXT}>
      стало
    </Lbl>
    <Lbl x={206} y={172} anchor="middle" size={9} color={AMBER}>
      через струну, а не «дотягиваясь» до неё
    </Lbl>

    <Lbl x={22} y={196} size={9}>
      Промежуточная струна не звучит: её глушит палец или медиатор.
    </Lbl>
  </>
);

const Fingerstyle = ({ uid }: Props) => (
  <>
    <ArrowDefs uid={uid} />
    <Lbl x={22} y={28} size={11} color={TEXT}>
      Fingerstyle: у пальца своя струна
    </Lbl>

    {[
      { y: 148, l: 'p — бас', c: '#00ff9d' },
      { y: 122, l: 'i', c: '#00b8ff' },
      { y: 96, l: 'm', c: '#ffb800' },
      { y: 70, l: 'a', c: '#ff8a5c' },
    ].map((s) => (
      <g key={s.y}>
        <line x1={40} y1={s.y} x2={400} y2={s.y} stroke={STRING} strokeWidth="2.2" />
        <circle cx={150} cy={s.y} r="9" fill={s.c} opacity="0.85" />
        <Lbl x={168} y={s.y + 4} size={10} color={s.c}>
          {s.l}
        </Lbl>
      </g>
    ))}

    <Lbl x={22} y={188} size={9}>
      Бас тянется ровно и отдельно, верхние ноты — мягко и сразу после него.
    </Lbl>
    <Lbl x={22} y={202} size={9}>
      Пальцы подходят к струнам под углом к ладу, удар короткий.
    </Lbl>
  </>
);

// ─────────────────────────── Реестр ───────────────────────────

export interface TechniqueDiagramDef {
  id: TechniqueDiagramId;
  title: string;
  caption: string;
  diagram: (props: Props) => React.ReactElement;
}

export const TECHNIQUE_DIAGRAMS: Record<TechniqueDiagramId, TechniqueDiagramDef> = {
  'pick-angle': {
    id: 'pick-angle',
    title: 'Угол медиатора к струне',
    caption:
      'Медиатор идёт по струне под углом около 45°: так атака получается ровной, а медиатор не «зацепляет» струну и не гасит её.',
    diagram: PickAngle,
  },
  'attack-point': {
    id: 'attack-point',
    title: 'Точка удара: у бриджа или у грифа',
    caption:
      'Чем ближе к бриджу и звукоснимателям — тем ярче и звонче нота и тем слышнее она в миксе. У грифа звук мягче и округлее.',
    diagram: AttackPoint,
  },
  'fret-position': {
    id: 'fret-position',
    title: 'Прижим струны левой рукой',
    caption:
      'Палец прижимает струну к металлическому ладу — звук чистый. Если палец уходит к середине лада, нота звучит мягче и может звенеть.',
    diagram: FretPosition,
  },
  barre: {
    id: 'barre',
    title: 'Барр: палец на всех струнах',
    caption:
      'Указательный прижимает все струны сразу за ладом — так берётся аккорд в любой тональности.',
    diagram: Barre,
  },
  bend: {
    id: 'bend',
    title: 'Бенд',
    caption:
      'Опорный палец упирается в лад, рабочий тянет струну в сторону бриджа — до целой ноты, а не до следующего лада.',
    diagram: Bend,
  },
  vibrato: {
    id: 'vibrato',
    title: 'Вибрато',
    caption:
      'Палец правой руки у края грифа качает струну вверх-вниз: амплитуда 1–2 мм, 5–7 колебаний в секунду.',
    diagram: Vibrato,
  },
  hammer: {
    id: 'hammer',
    title: 'Hammer-on',
    caption:
      'Палец падает на лад сам, без удара медиатором: звук рождается в момент, когда палец прижал струну.',
    diagram: Hammer,
  },
  pull: {
    id: 'pull',
    title: 'Pull-off',
    caption:
      'Обе ноты зажаты, звучит нижняя — палец срывается со струны вверх, к следующему ладу, и звучит верхняя.',
    diagram: Pull,
  },
  slide: {
    id: 'slide',
    title: 'Слайд',
    caption:
      'Палец не отпускает струну и ведёт её к целевому ладу — слышно непрерывное движение, а не две отдельные ноты.',
    diagram: Slide,
  },
  'palm-mute': {
    id: 'palm-mute',
    title: 'Palm-mute',
    caption:
      'Ребро ладони правой руки касается струн у самого бриджа: звук становится коротким и плотным, но не пропадает.',
    diagram: PalmMute,
  },
  sweep: {
    id: 'sweep',
    title: 'Свип-пикинг',
    caption:
      'Медиатор скользит по нескольким струнам одним движением, свободные пальцы придерживают соседние струны.',
    diagram: Sweep,
  },
  alternate: {
    id: 'alternate',
    title: 'Переменный штрих',
    caption:
      'Вверх и вниз — одинаковый ход: рука не останавливается в крайних точках, темп держится инерцией.',
    diagram: Alternate,
  },
  harmonic: {
    id: 'harmonic',
    title: 'Гармоника',
    caption:
      'Палец касается узла струны, не прижимая её: так на 6-й струне 12-й лад даёт октаву, 5-й — две октавы, 7-й — квинту.',
    diagram: Harmonic,
  },
  tapping: {
    id: 'tapping',
    title: 'Таппинг',
    caption:
      'Левая рука бьёт по ладам, правая в это время держит пульс на нижних струнах: удар пальцем строго вертикальный.',
    diagram: Tapping,
  },
  'string-skip': {
    id: 'string-skip',
    title: 'Скип струн',
    caption:
      'Рука переносится целиком через струну, а не «дотягивается» до неё — промежуточная струна не звучит.',
    diagram: StringSkip,
  },
  fingerstyle: {
    id: 'fingerstyle',
    title: 'Fingerstyle: роли пальцев',
    caption:
      'У каждого пальца своя струна: бас тянется ровно и отдельно, верхние ноты ложатся мягко и сразу после него.',
    diagram: Fingerstyle,
  },
};

export const TECHNIQUE_DIAGRAM_IDS = Object.keys(TECHNIQUE_DIAGRAMS) as TechniqueDiagramId[];

/** Рисует схему приёма: картинка + подпись. */
export const TechniqueDiagramView = ({ id }: { id: TechniqueDiagramId }) => {
  const def = TECHNIQUE_DIAGRAMS[id];
  if (!def) return null;
  const uid = `td-${id}`;
  return (
    <div
      style={{
        background: 'var(--bg-primary)',
        border: '1px solid var(--border-color)',
        borderRadius: '8px',
        padding: '12px 14px 10px',
        marginBottom: '12px',
      }}
    >
      <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>
        🎨 {def.title}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', minWidth: '320px', height: 'auto', display: 'block' }}
        role="img"
        aria-label={def.title}
      >
        {def.diagram({ uid })}
      </svg>
      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5', marginTop: '6px' }}>
        {def.caption}
      </div>
    </div>
  );
};

export default TechniqueDiagramView;
