/**
 * Mayon and Oro Site at one hour of the day. Decorative: the words next to it carry the meaning.
 * `onHour` makes the sun draggable along the 7 AM to 6 PM line. `door`: the taller view of the sign-in screens.
 * `open`: the public page, where the words stand beside Mayon on a wide screen and above it on a phone.
 */
import { memo, useId, useLayoutEffect, useRef, useState } from 'react'
import { dayShare, shareToHour, skyAt } from './sky.js'

const FRONDS = 'M12-86c-22-16-42-10-52 8 18-8 34-8 52-8M12-86c-10-24-32-32-48-22 20 0 34 8 48 22M12-86c4-24 24-36 42-28-18 4-30 12-42 28M12-86c20-14 42-8 52 12-18-12-34-14-52-12M12-86c14 0 28 14 28 34-8-16-16-26-28-34M12-86c-14 4-26 18-24 38 6-18 14-28 24-38'

const Palm = ({ x, y, size }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M0 0c4-30 2-58 12-86" stroke="#2c3d3a" strokeWidth="6" fill="none" />
    <path d={FRONDS} fill="var(--pl)" />
  </g>
)

const House = ({ x, y, wall, roof }) => (
  <>
    <path d={`M${x} ${y}h54v-30h-54z`} fill={wall} />
    <path d={`M${x + 30} ${y}h24v-30h-24z`} fill="#0000001f" />
    <path d={`M${x - 7} ${y - 29}l12-22h44l12 22z`} fill={roof} />
    <path d={`M${x + 9} ${y - 22}h12v12h-12z`} fill="var(--wn)" />
    <path d={`M${x + 34} ${y - 22}h11v22h-11z`} fill="#0004" />
  </>
)

const Stars = memo(function Stars({ top }) {
  return Array.from({ length: 70 }, (_, i) => (
    <circle key={i} cx={-600 + ((i * 397) % 2700)} cy={top + ((i * 73) % (230 - top))} r={0.7 + (i % 3) * 0.5} />
  ))
})

const Land = memo(function Land({ id }) {
  return (
    <>
      <use href={`#${id}-peak`} fill="var(--mt)" />
      <g clipPath={`url(#${id}-cone)`}>
        <path d="M806 60c10 60-14 90 6 150 16 60 90 110 60 180h460V60z" fill="#0b10381f" />
        <path d="M806 60c26 70 20 110 60 170 40 70 120 90 160 150h300V60z" fill="#0b103824" />
        <path d="M784 78l-34 74 16-12-8 40 20-38 4 52 14-60 10 44 6-58 18 46-4-52 24 34-28-74z" fill="#ffffff2e" />
        <path d="M660 250l40-60M600 300l60-60M720 300l24-80M880 250l-26-70M960 310l-70-90" stroke="#ffffff1c" strokeWidth="6" strokeLinecap="round" />
      </g>
      <g className="adm-puff" fill="#fff" opacity=".85"><path d="M800 78q-12-14 4-22 2-18 22-16 12-14 28-2 20-2 18 14 14 4 4 14-18 8-38 4-20 12-38 8z" /></g>
      <path className="adm-puff" d="M640 252q20-14 44-8 26-16 56-2 30-10 50 6 30-8 48 8 26-6 40 8 22 0 30 10H612q2-20 28-22z" fill="#fff" opacity=".5" />
      <path d="M-1200 372q300-46 640-22t620-10 560 8 560-14 620 20 640-14v80h-3640z" fill="var(--g1)" />
      <path d="M-1200 396q420-30 900-12t800-10 760 6 760-10 900 14v50h-4120z" fill="var(--g2)" />
      <House x={880} y={398} wall="#f4e3c0" roof="#b9443a" />
      <House x={946} y={402} wall="#dfe9ee" roof="#3f6a92" />
      <House x={700} y={400} wall="#f0d2b8" roof="#7b5a4a" />
      <g transform="translate(1030 402)">
        <path d="M0 0h112v-40H0z" fill="#fbf6ea" />
        <path d="M-8-39 56-68l64 29z" fill="#1f3fb4" />
        <path d="M8 0v-32h8V0zM32 0v-32h8V0zM72 0v-32h8V0zM96 0v-32h8V0z" fill="#d9cfb8" />
        <path d="M48 0v-24h16V0z" fill="#5a4636" />
        <path d="M56-68v-34" stroke="#444" strokeWidth="2" />
        <path d="M57-101h24v7H57z" fill="#2145c4" />
        <path d="M57-94h24v7H57z" fill="#cf2f24" />
        <path d="M57-101l11 7-11 7z" fill="#fff" />
      </g>
      <Palm x={660} y={402} size={0.9} />
      <Palm x={1180} y={406} size={1.15} />
      <Palm x={1215} y={410} size={0.8} />
      <Palm x={860} y={404} size={0.62} />
      <Palm x={1330} y={408} size={1} />
      <Palm x={480} y={408} size={0.8} />
      <path d="M-1200 412q1800-16 4200 0v12h-4200z" fill="var(--g3)" />
    </>
  )
})

/** Turns the drawn size into the part of the drawing that is visible, so nothing is stretched. */
function frame(width, height, door, open) {
  if (open) {
    const phone = width < 700
    const tall = phone ? (860 * height) / width : Math.max(560, (1250 * height) / width)
    const wide = (tall * width) / height
    return { left: 800 - wide * (phone ? 0.52 : 0.71), top: 420 - tall, wide, tall, moonY: 420 - tall * (phone ? 0.92 : 0.84) }
  }
  const narrow = width < 700
  const low = height < 400
  const tall = Math.max(420, door ? ((low ? 700 : 860) * height) / width : narrow ? (760 * height) / width : 0)
  const wide = (tall * width) / height
  const top = 420 - tall
  if (door) return { left: 800 - wide * (low ? 0.7 : 0.52), top, wide, tall, moonY: low ? top + tall * 0.42 : 74 + top * 0.75 }
  // On a narrow screen the moon stays below the greeting.
  return { left: 800 - wide * (narrow ? 0.56 : 0.67), top, wide, tall, moonY: narrow ? top + tall * 0.54 : 74 + top * 0.75 }
}

const edge = () => Math.min(36, Math.max(16, window.innerWidth * 0.03))

export default function MayonScene({ hour, onHour, door = false, open = false }) {
  const id = `adm${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const svg = useRef(null)
  const [size, setSize] = useState({ width: 1120, height: 390, inset: 36 })

  useLayoutEffect(() => {
    const element = svg.current
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element
      if (width && height) setSize((old) => (old.width === width && old.height === height ? old : { width, height, inset: edge() }))
    }
    measure()
    if (!window.ResizeObserver) return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const { left, top, wide, tall, moonY } = frame(size.width, size.height, door, open)
  const { moon, dusk, disc, colours } = skyAt(hour)
  const share = dayShare(hour)
  // On the public page the sun keeps to Mayon's side, clear of the words.
  const wideOpen = open && size.width >= 700
  const x = open ? left + (wideOpen ? 0.57 + share * 0.36 : 0.08 + share * 0.84) * wide : left + ((size.inset + share * (size.width - 2 * size.inset)) / size.width) * wide
  const y = 300 - (open && !wideOpen ? 290 : 245 - top * 0.8) * Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, share)))

  const drag = (event) => {
    const box = svg.current.getBoundingClientRect()
    onHour(shareToHour((event.clientX - box.left - size.inset) / (box.width - 2 * size.inset)))
  }

  return (
    <svg ref={svg} className="adm-scene" aria-hidden="true" viewBox={`${left} ${top} ${wide} ${tall}`} style={colours} data-drag={onHour ? '' : undefined}
      onPointerDown={onHour ? (event) => { svg.current.setPointerCapture?.(event.pointerId); drag(event) } : undefined}
      onPointerMove={onHour ? (event) => { if (event.buttons & 1) drag(event) } : undefined}>
      <defs>
        <linearGradient id={`${id}-sky`} x2="0" y2="1">
          <stop style={{ stopColor: 'var(--sky-1)' }} />
          <stop offset=".85" style={{ stopColor: 'var(--sky-2)' }} />
        </linearGradient>
        <clipPath id={`${id}-cone`}><path id={`${id}-peak`} d="M300 372C520 340 690 222 772 84q8-10 18-7l10 3 13-4q9 0 14 9C908 226 1090 342 1310 372z" /></clipPath>
      </defs>
      <rect x="-1200" y={top} width="4200" height={tall} fill={`url(#${id}-sky)`} />
      <g fill="#fff" opacity={dusk}><Stars top={top} /></g>
      <g className="adm-sun" transform={moon ? `translate(${left + wide * 0.86} ${moonY}) scale(.72)` : `translate(${x} ${y})`}>
        <circle r="62" fill="#fff" opacity=".18" />
        <circle r="38" fill={disc} />
        {moon ? <circle r="9" cx="-11" cy="-8" fill="#e8d9ab" /> : null}
      </g>
      <g opacity={0.75 - 0.55 * dusk}>
        <g className="adm-cloud" fill="#fff">
          <path d="M520 208q4-22 28-20 12-24 40-16 22-14 38 8 24-4 26 18 22 2 20 14H506q0-6 14-4z" transform="translate(410 -72)" />
          <path d="M200 150q4-16 22-14 10-16 30-10 18-8 28 6 18-2 20 12 14 2 12 10H190q0-6 10-4z" transform="translate(890 90)" />
        </g>
      </g>
      <Land id={id} />
    </svg>
  )
}
