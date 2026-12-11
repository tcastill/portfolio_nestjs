"use client"

import Image from "next/image"
import { motion, AnimatePresence } from "framer-motion"
import { useEffect, useRef, useState } from "react"

import { HANG_HAND, SUITS, spriteCanvas, type Suit } from "./spiderSprites"

/* A web-swinging game: hold to shoot a web at the anchor ahead, let go to fly.
   Catch GOAL high tops before hitting the street to "complete the collection". */

const GOAL = 10
const VH = 600 // the world is 600 units tall; width follows the screen
const GROUND = 548
const GRAVITY = 1500
const REACH = 440
const PAIR_W = 96 // a collectible high top, as drawn
const PAIR_H = 60
// the three high tops to collect, each with the colour of its "HIGH TOP!" burst
const HIGH_TOPS = [
  { src: "/shoes/spiderman/hi-spider.png", burst: "#3b82f6" },
  { src: "/shoes/spiderman/hi-carnage.png", burst: "#ef4444" },
  { src: "/shoes/spiderman/hi-venom.png", burst: "#3b82f6" },
]

type Phase = "intro" | "play" | "fell" | "won"
type Anchor = { x: number; y: number }
type Pair = { x: number; y: number; got: boolean; phase: number; kind: number }
type Pop = { x: number; y: number; age: number; text: string; color: string; burst?: string }
type Spark = { x: number; y: number; vx: number; vy: number; age: number }

type World = {
  px: number
  py: number
  vx: number
  vy: number
  rope: Anchor | null
  ropeLen: number
  anchors: Anchor[]
  pairs: Pair[]
  pops: Pop[]
  sparks: Spark[]
  cam: number
  got: number
  nextAnchorX: number
  nextPairX: number
  time: number
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)

function newWorld(): World {
  const first = { x: 260, y: 110 }
  return {
    px: 120,
    py: 330,
    vx: 380,
    vy: -60,
    rope: first,
    ropeLen: Math.hypot(260 - 120, 330 - 110),
    anchors: [first],
    pairs: [],
    pops: [],
    sparks: [],
    cam: 0,
    got: 0,
    nextAnchorX: 260 + 210,
    nextPairX: 620,
    time: 0,
  }
}

// A strip of city buildings with lit windows, drawn once and tiled sideways
function skyline(width: number, minH: number, maxH: number, body: string, lit: string, litChance: number) {
  const scale = 2
  const c = document.createElement("canvas")
  c.width = width * scale
  c.height = VH * scale
  const g = c.getContext("2d")!
  g.scale(scale, scale)
  let x = 0
  while (x < width) {
    const w = Math.min(rand(46, 120), width - x)
    const h = rand(minH, maxH)
    const top = VH - h
    g.fillStyle = body
    g.fillRect(x, top, w + 1, h)
    if (Math.random() < 0.3) g.fillRect(x + w / 2 - 1.5, top - rand(14, 34), 3, 40) // antenna
    g.fillStyle = lit
    for (let wy = top + 10; wy < VH - 8; wy += 15) {
      for (let wx = x + 7; wx < x + w - 9; wx += 12) {
        if (Math.random() < litChance) g.fillRect(wx, wy, 5, 7)
      }
    }
    x += w + rand(2, 10)
  }
  return c
}

const PX = 2.8 // world units per sprite pixel

type HeroSprites = { hang: HTMLCanvasElement; fly: HTMLCanvasElement }

// the hero's facing: head toward the anchor while swinging, tilted with the flight otherwise
function heroAngle(w: World) {
  return w.rope
    ? Math.atan2(w.rope.y - w.py, w.rope.x - w.px) + Math.PI / 2
    : Math.max(-0.9, Math.min(0.9, Math.atan2(w.vy, Math.abs(w.vx) + 1) * 0.6)) * Math.sign(w.vx || 1)
}

// the raised hand, in world coords, so the web leaves from it
function handPos(w: World, img: HTMLCanvasElement) {
  const a = heroAngle(w)
  const lx = (HANG_HAND.x + 0.5 - img.width / 2) * PX
  const ly = (HANG_HAND.y + 0.5 - img.height / 2) * PX
  return { x: w.px + lx * Math.cos(a) - ly * Math.sin(a), y: w.py + lx * Math.sin(a) + ly * Math.cos(a) }
}

function drawHero(g: CanvasRenderingContext2D, w: World, sprites: HeroSprites) {
  const img = w.rope ? sprites.hang : sprites.fly
  g.save()
  g.translate(w.px - w.cam, w.py)
  g.rotate(heroAngle(w))
  g.imageSmoothingEnabled = false
  g.drawImage(img, (-img.width / 2) * PX, (-img.height / 2) * PX, img.width * PX, img.height * PX)
  g.restore()
}

function drawWebStar(g: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) {
  g.save()
  g.globalAlpha = alpha
  g.strokeStyle = "#fff"
  g.lineWidth = 1.2
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    g.stroke()
  }
  for (const k of [0.45, 0.85]) {
    g.beginPath()
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const px = x + Math.cos(a) * r * k
      const py = y + Math.sin(a) * r * k
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.stroke()
  }
  g.restore()
}

// a suit's 8-bit portrait for the picker
function SuitIcon({ suit }: { suit: Suit }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const src = spriteCanvas("stand", suit, 4)
    c.width = src.width
    c.height = src.height
    c.getContext("2d")!.drawImage(src, 0, 0)
  }, [suit])
  return <canvas ref={ref} className="h-[52px] w-auto [image-rendering:pixelated]" />
}

export default function SpiderSwing({ poster, sprite }: { poster: string; sprite: string }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const worldRef = useRef<World>(newWorld())
  const phaseRef = useRef<Phase>("intro")
  const holdRef = useRef(false)
  const [phase, setPhaseState] = useState<Phase>("intro")
  const [got, setGot] = useState(0)
  const [suit, setSuit] = useState(0)
  const suitRef = useRef(0)

  const pickSuit = (i: number) => {
    suitRef.current = i
    setSuit(i)
  }

  const setPhase = (p: Phase) => {
    phaseRef.current = p
    setPhaseState(p)
  }

  const start = () => {
    worldRef.current = newWorld()
    holdRef.current = true // the first anchor is already caught: keep swinging until they let go
    setGot(0)
    setPhase("play")
  }

  useEffect(() => {
    const canvas = canvasRef.current!
    const wrap = wrapRef.current!
    const g = canvas.getContext("2d")!
    const tops = HIGH_TOPS.map((h) => {
      const im = new window.Image()
      im.src = h.src
      return im
    })
    const heroes = SUITS.map((s) => ({ hang: spriteCanvas("hang", s), fly: spriteCanvas("fly", s) }))
    const far = skyline(900, 160, 380, "#1b1540", "rgba(255,214,120,0.35)", 0.25)
    const near = skyline(1100, 90, 300, "#0b0a1c", "rgba(255,226,150,0.75)", 0.3)

    let cssW = 0
    let cssH = 0
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cssW = wrap.clientWidth
      cssH = wrap.clientHeight
      canvas.width = Math.round(cssW * dpr)
      canvas.height = Math.round(cssH * dpr)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    // which anchor a web would catch right now: above the hero, ahead, within reach
    const target = (w: World) => {
      let best: Anchor | null = null
      let bestScore = Infinity
      for (const a of w.anchors) {
        if (a.y > w.py - 30) continue
        const d = Math.hypot(a.x - w.px, a.y - w.py)
        if (d > REACH || a.x < w.px - 60) continue
        const s = Math.abs(a.x - w.px - 170)
        if (s < bestScore) {
          bestScore = s
          best = a
        }
      }
      return best
    }

    const step = (w: World, dt: number, viewW: number) => {
      w.time += dt
      const playing = phaseRef.current === "play"

      // keep the world stocked ahead of the camera
      while (w.nextAnchorX < w.cam + viewW + 500) {
        w.anchors.push({ x: w.nextAnchorX, y: rand(50, 170) })
        w.nextAnchorX += rand(170, 250)
      }
      while (w.nextPairX < w.cam + viewW + 500) {
        w.pairs.push({ x: w.nextPairX, y: rand(170, 430), got: false, phase: rand(0, 6), kind: Math.floor(Math.random() * HIGH_TOPS.length) })
        w.nextPairX += rand(330, 520)
      }
      w.anchors = w.anchors.filter((a) => a.x > w.cam - 400 || a === w.rope)
      w.pairs = w.pairs.filter((p) => p.x > w.cam - 200)

      if (!playing) {
        // intro / end screens: the city drifts by
        w.cam += dt * 60
        return
      }

      if (holdRef.current && !w.rope) {
        const a = target(w)
        if (a) {
          w.rope = a
          w.ropeLen = Math.max(90, Math.hypot(a.x - w.px, a.y - w.py))
          w.pops.push({ x: w.px + 10, y: w.py - 40, age: 0, text: "THWIP!", color: "#fff" })
        }
      } else if (!holdRef.current && w.rope) {
        w.rope = null
        w.vx *= 1.06 // a little kick on release
        w.vy *= 1.06
      }

      w.vy += GRAVITY * dt
      if (w.rope) {
        // pump the swing forward while hanging below the anchor
        const dx = w.px - w.rope.x
        const dy = w.py - w.rope.y
        const d = Math.hypot(dx, dy) || 1
        let tx = -dy / d
        let ty = dx / d
        if (tx < 0) {
          tx = -tx
          ty = -ty
        }
        if (dy > 0) {
          w.vx += tx * 420 * dt
          w.vy += ty * 420 * dt
        }
      }
      w.px += w.vx * dt
      w.py += w.vy * dt

      if (w.rope) {
        const dx = w.px - w.rope.x
        const dy = w.py - w.rope.y
        const d = Math.hypot(dx, dy) || 1
        if (d > w.ropeLen) {
          w.px = w.rope.x + (dx / d) * w.ropeLen
          w.py = w.rope.y + (dy / d) * w.ropeLen
          const vr = (w.vx * dx + w.vy * dy) / d
          if (vr > 0) {
            w.vx -= (vr * dx) / d
            w.vy -= (vr * dy) / d
          }
        }
      }
      const sp = Math.hypot(w.vx, w.vy)
      if (sp > 1250) {
        w.vx *= 1250 / sp
        w.vy *= 1250 / sp
      }
      if (w.py < 24) {
        w.py = 24
        w.vy = Math.max(0, w.vy)
      }

      const camTarget = w.px - viewW * 0.33
      w.cam += (camTarget - w.cam) * Math.min(1, dt * 6)

      for (const p of w.pairs) {
        if (p.got) continue
        const py = p.y + Math.sin(w.time * 2.4 + p.phase) * 8
        if (Math.abs(p.x - w.px) < PAIR_W * 0.6 && Math.abs(py - w.py) < PAIR_H * 0.7) {
          p.got = true
          w.got += 1
          setGot(w.got)
          w.pops.push({
            x: p.x,
            y: py - 30,
            age: 0,
            text: w.got === GOAL ? "GOT 'EM!!!" : "HIGH TOP!",
            color: "#fff",
            burst: w.got === GOAL ? "#facc15" : HIGH_TOPS[p.kind].burst,
          })
          for (let i = 0; i < 18; i++) {
            const a = rand(0, Math.PI * 2)
            const s = rand(120, 380)
            w.sparks.push({ x: p.x, y: py, vx: Math.cos(a) * s, vy: Math.sin(a) * s, age: 0 })
          }
          if (w.got >= GOAL) {
            holdRef.current = false
            setTimeout(() => setPhase("won"), 650)
          }
        }
      }

      if (w.py > GROUND - 26 && w.got < GOAL) {
        w.py = GROUND - 26
        w.rope = null
        w.pops.push({ x: w.px, y: w.py - 40, age: 0, text: "SPLAT!", color: "#f87171" })
        setPhase("fell")
      }
    }

    const draw = (w: World, viewW: number, scale: number, dpr: number) => {
      g.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0)
      // sky
      const sky = g.createLinearGradient(0, 0, 0, VH)
      sky.addColorStop(0, "#0a0f2e")
      sky.addColorStop(0.6, "#2a1650")
      sky.addColorStop(1, "#5b1e4a")
      g.fillStyle = sky
      g.fillRect(0, 0, viewW, VH)
      // moon
      const mx = viewW * 0.78
      const glow = g.createRadialGradient(mx, 110, 10, mx, 110, 140)
      glow.addColorStop(0, "rgba(255,240,210,0.35)")
      glow.addColorStop(1, "rgba(255,240,210,0)")
      g.fillStyle = glow
      g.fillRect(mx - 140, -30, 280, 280)
      g.fillStyle = "#fdf3d8"
      g.beginPath()
      g.arc(mx, 110, 46, 0, Math.PI * 2)
      g.fill()
      // skylines (parallax)
      for (const [tile, k, w0] of [
        [far, 0.15, 900],
        [near, 0.45, 1100],
      ] as const) {
        const off = -((w.cam * k) % w0)
        for (let x = off - (off > 0 ? w0 : 0); x < viewW; x += w0) g.drawImage(tile, x, -(VH - GROUND), w0, VH)
      }
      // street
      g.fillStyle = "#111018"
      g.fillRect(0, GROUND, viewW, VH - GROUND)
      g.fillStyle = "#2b2a36"
      g.fillRect(0, GROUND, viewW, 4)
      g.fillStyle = "rgba(250,204,21,0.7)"
      for (let x = -((w.cam % 80) + 80); x < viewW; x += 80) g.fillRect(x, GROUND + 26, 38, 4)

      // anchors, with the one a web would catch pulsing
      const next = phaseRef.current === "play" && !w.rope ? target(w) : null
      for (const a of w.anchors) {
        const sx = a.x - w.cam
        if (sx < -30 || sx > viewW + 30) continue
        drawWebStar(g, sx, a.y, 9, 0.75)
        if (a === next) {
          g.strokeStyle = `rgba(250,204,21,${0.5 + 0.4 * Math.sin(w.time * 10)})`
          g.lineWidth = 2
          g.beginPath()
          g.arc(sx, a.y, 15, 0, Math.PI * 2)
          g.stroke()
        }
      }

      // high tops to collect
      for (const p of w.pairs) {
        if (p.got) continue
        const sx = p.x - w.cam
        if (sx < -PAIR_W || sx > viewW + PAIR_W) continue
        const py = p.y + Math.sin(w.time * 2.4 + p.phase) * 8
        const halo = g.createRadialGradient(sx, py, 4, sx, py, 60)
        halo.addColorStop(0, "rgba(56,189,248,0.45)")
        halo.addColorStop(1, "rgba(56,189,248,0)")
        g.fillStyle = halo
        g.fillRect(sx - 60, py - 60, 120, 120)
        const im = tops[p.kind]
        if (im.complete && im.naturalWidth) {
          // keep each shoe's own proportions inside the PAIR_W x PAIR_H box
          const k = Math.min(PAIR_W / im.naturalWidth, PAIR_H / im.naturalHeight)
          const dw = im.naturalWidth * k
          const dh = im.naturalHeight * k
          g.drawImage(im, sx - dw / 2, py - dh / 2, dw, dh)
        }
      }

      // web line + hero
      if (phaseRef.current !== "intro") {
        if (w.rope) {
          g.strokeStyle = "rgba(255,255,255,0.9)"
          g.lineWidth = 2.2
          g.beginPath()
          const hand = handPos(w, heroes[suitRef.current].hang)
          g.moveTo(w.rope.x - w.cam, w.rope.y)
          g.lineTo(hand.x - w.cam, hand.y)
          g.stroke()
        }
        drawHero(g, w, heroes[suitRef.current])
      }

      // sparks + comic pops
      w.sparks = w.sparks.filter((s) => s.age < 0.6)
      for (const s of w.sparks) {
        g.fillStyle = `rgba(250,204,21,${1 - s.age / 0.6})`
        g.fillRect(s.x - w.cam - 2, s.y - 2, 4, 4)
      }
      w.pops = w.pops.filter((p) => p.age < 0.9)
      for (const p of w.pops) {
        const t = p.age / 0.9
        g.save()
        g.globalAlpha = 1 - t * t
        g.translate(p.x - w.cam, p.y - t * 30)
        g.rotate(-0.12)
        g.scale(0.7 + Math.min(1, t * 6) * 0.4, 0.7 + Math.min(1, t * 6) * 0.4)
        g.font = "900 28px Impact, 'Arial Black', sans-serif"
        g.textAlign = "center"
        if (p.burst) {
          // comic starburst behind the word
          const tw = g.measureText(p.text).width
          g.beginPath()
          for (let i = 0; i < 28; i++) {
            const a = (i / 28) * Math.PI * 2
            const r = i % 2 ? 0.78 : 1.12
            const bx = Math.cos(a) * (tw / 2 + 18) * r
            const by = -10 + Math.sin(a) * 34 * r
            if (i === 0) g.moveTo(bx, by)
            else g.lineTo(bx, by)
          }
          g.closePath()
          g.fillStyle = p.burst
          g.fill()
          g.lineWidth = 3
          g.strokeStyle = "#000"
          g.stroke()
        }
        g.lineWidth = 6
        g.strokeStyle = "#000"
        g.strokeText(p.text, 0, 0)
        g.fillStyle = p.color
        g.fillText(p.text, 0, 0)
        g.restore()
      }
    }

    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000)
      last = now
      const w = worldRef.current
      const scale = cssH / VH
      const viewW = cssW / scale
      for (let i = 0; i < 2; i++) step(w, dt / 2, viewW)
      for (const s of w.sparks) {
        s.age += dt
        s.x += s.vx * dt
        s.y += s.vy * dt
      }
      for (const p of w.pops) p.age += dt
      draw(w, viewW, scale, canvas.width / Math.max(1, cssW))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault()
        if (phaseRef.current === "play") holdRef.current = down
      }
    }
    const kd = key(true)
    const ku = key(false)
    window.addEventListener("keydown", kd)
    window.addEventListener("keyup", ku)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener("keydown", kd)
      window.removeEventListener("keyup", ku)
    }
  }, [sprite])

  const hold = (down: boolean) => () => {
    if (phaseRef.current === "play") holdRef.current = down
  }

  return (
    <div ref={wrapRef} className="absolute inset-0 z-10 overflow-hidden bg-[#0a0f2e]">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={hold(true)}
        onPointerUp={hold(false)}
        onPointerCancel={hold(false)}
        onPointerLeave={hold(false)}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* HUD */}
      {phase === "play" && (
        <div className="pointer-events-none absolute right-6 top-10 z-40 rounded-full bg-black/70 px-4 py-1.5 text-sm font-bold text-white backdrop-blur phone:right-3 phone:top-3">
          🕸 {got} / {GOAL} high tops
        </div>
      )}
      {phase === "play" && got === 0 && (
        <div className="pointer-events-none absolute bottom-8 left-1/2 z-40 -translate-x-1/2 rounded-full bg-black/75 px-4 py-1.5 text-center text-xs uppercase tracking-widest text-white backdrop-blur">
          Hold to web · let go to fly
        </div>
      )}

      <AnimatePresence>
        {phase === "intro" && (
          <motion.div
            key="intro"
            className="absolute inset-0 z-40 flex flex-col items-center justify-center-safe gap-3 overflow-y-auto bg-[radial-gradient(ellipse_at_center,rgba(5,8,30,0.85),rgba(5,8,30,0.35))] px-6 text-center text-white"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div className="[@media(max-height:500px)]:hidden" animate={{ y: [0, -10, 0], rotate: [-3, 3, -3] }} transition={{ repeat: Infinity, duration: 3 }}>
              <Image src={sprite} alt="The Spider-Man pair" width={360} height={299} priority className="w-[min(50vw,260px,26dvh)] drop-shadow-[0_0_40px_rgba(56,189,248,0.5)]" />
            </motion.div>
            <h2 className="text-5xl font-black italic tracking-tight text-red-500 [-webkit-text-stroke:2px_#1e3a8a] [text-shadow:4px_4px_0_#1e3a8a] phone:text-4xl">
              WEB SWING
            </h2>
            <p className="max-w-md text-sm opacity-90 [@media(max-height:500px)]:text-xs">
              Hold to shoot a web, let go to fly. Catch {GOAL} high tops before you hit the street to complete the collection.
            </p>
            {/* suit picker: 8-bit portraits in a red grid */}
            <div className="rounded-lg border-2 border-blue-300/70 bg-blue-950/70 p-2 shadow-[0_0_0_4px_rgba(30,58,138,0.6)]">
              <div className="grid grid-cols-8 gap-1.5 phone:grid-cols-4">
                {SUITS.map((s, i) => (
                  <button
                    key={s.id}
                    onClick={() => pickSuit(i)}
                    aria-label={s.name}
                    aria-pressed={suit === i}
                    className={`flex h-16 w-14 items-end justify-center rounded-sm bg-red-800 pb-1 transition ${
                      suit === i ? "outline outline-2 outline-offset-1 outline-blue-200 brightness-110" : "opacity-80 hover:opacity-100"
                    }`}
                  >
                    <SuitIcon suit={s} />
                  </button>
                ))}
              </div>
              <p className="mt-2 font-mono text-sm font-bold uppercase tracking-[0.25em] text-blue-100">▶ {SUITS[suit].name}</p>
            </div>
            <button
              onClick={start}
              className="rounded-full bg-red-600 px-8 py-3 text-lg font-black uppercase tracking-wider text-white shadow-[0_6px_0_#1e3a8a] transition active:translate-y-1 active:shadow-[0_2px_0_#1e3a8a]"
            >
              Swing!
            </button>
            <p className="text-xs opacity-60">Mouse, touch or space bar</p>
          </motion.div>
        )}

        {phase === "fell" && (
          <motion.div
            key="fell"
            className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-black/50 text-center text-white"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <h2 className="text-5xl font-black italic text-red-400 [text-shadow:3px_3px_0_#000]">SPLAT!</h2>
            <p className="text-lg">
              You caught <span className="font-bold text-yellow-300">{got}</span> of {GOAL} high tops
            </p>
            <button
              onClick={start}
              className="mt-2 rounded-full bg-red-600 px-7 py-2.5 font-black uppercase tracking-wider text-white shadow-[0_5px_0_#1e3a8a] transition active:translate-y-1 active:shadow-[0_2px_0_#1e3a8a]"
            >
              Try again
            </button>
          </motion.div>
        )}

        {phase === "won" && (
          <motion.div
            key="won"
            className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 overflow-hidden bg-[#fef3c7] p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {/* comic sunburst behind the poster */}
            <motion.div
              className="absolute left-1/2 top-1/2 h-[250vmax] w-[250vmax] -translate-x-1/2 -translate-y-1/2"
              style={{ background: "repeating-conic-gradient(#facc15 0deg 10deg, #fde68a 10deg 20deg)" }}
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 40, ease: "linear" }}
            />
            <motion.div
              className="relative"
              initial={{ scale: 0.3, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 180, damping: 12 }}
            >
              <Image
                src={poster}
                alt="GOT 'EM — maximum collection complete"
                width={2400}
                height={1792}
                className="h-auto w-[min(92vw,calc(80dvh*2400/1792))] rounded-xl border-4 border-black shadow-[10px_10px_0_#000]"
                priority
              />
            </motion.div>
            <button
              onClick={start}
              className="relative rounded-full bg-red-600 px-7 py-2.5 font-black uppercase tracking-wider text-white shadow-[0_5px_0_#1e3a8a] transition active:translate-y-1 active:shadow-[0_2px_0_#1e3a8a]"
            >
              Swing again
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
