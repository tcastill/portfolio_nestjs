/* Original 8-bit spider-hero sprites, drawn as pixel maps and coloured per suit.
   Letters: O outline · H head · E eyes · B body · S legs/sides · A chest emblem · G gloves/boots */

export type Pose = "stand" | "hang" | "fly"
type Slot = "O" | "H" | "E" | "B" | "S" | "A" | "G"
export type Suit = { id: string; name: string; pal: Record<Slot, string> }

const HEAD = [
  "....OOOOOOOO....",
  "...OHHHHHHHHO...",
  "..OHHHHHHHHHHO..",
  "..OHEEHHHHEEHO..",
  "..OEEEEHHEEEEO..",
  "..OHEEEHHEEEHO..",
  "..OHHHHHHHHHHO..",
  "...OHHHHHHHHO...",
]

export const POSES: Record<Pose, string[]> = {
  stand: [
    ...HEAD,
    "....OOHHHHOO....",
    "..OOBBBBBBBBOO..",
    ".OBBSBBAABBSBBO.",
    "OBBOSBAAAABSOBBO",
    "OBO.OSBAABSO.OBO",
    "OGO.OSSBBSSO.OGO",
    ".O..OSSSSSSO..O.",
    "....OSSOOSSO....",
    "...OSSO..OSSO...",
    "...OSSO..OSSO...",
    "..OSSO....OSSO..",
    "..OGGO....OGGO..",
    ".OGGGO....OGGGO.",
    ".OOOOO....OOOOO.",
  ],
  // right arm up holding the web, legs dangling
  hang: [
    "..............OO.",
    "...OOOOOOOO..OGGO",
    "..OHHHHHHHHO.OGGO",
    ".OHHHHHHHHHHOOBO.",
    ".OHEEHHHHEEHO.OBO",
    ".OEEEEHHEEEEO.OBO",
    ".OHEEEHHEEEHO.OBO",
    ".OHHHHHHHHHHO.OBO",
    "..OHHHHHHHHO.OBBO",
    "...OOHHHHOOOOBBO.",
    "..OOBBBBBBBBBBO..",
    ".OBBSBBAABBSOO...",
    "OBBOSBAAAABSO....",
    "OBO.OSBAABSO.....",
    "OGO.OSSBBSSO.....",
    ".O..OSSSSSSO.....",
    "....OSSOOSSO.....",
    "....OSSOOSSO.....",
    "...OSSO.OSSO.....",
    "..OSSO..OSSO.....",
    "..OGGO..OGGO.....",
    ".OGGGO..OGGGO....",
    ".OOOOO..OOOOO....",
  ],
  // arms and legs flung wide in mid-air
  fly: [
    ...HEAD,
    "OO..OOHHHHOO..OO",
    "OGOOOBBBBBBOOOGO",
    ".OBBBSBAABSBBBO.",
    "..OOOSAAAASOOO..",
    "....OSBAABSO....",
    "....OSSBBSSO....",
    "....OSSSSSSO....",
    "...OSSSOOSSSO...",
    "..OSSSO..OSSSO..",
    ".OSSO......OSSO.",
    "OGGO........OGGO",
    "OOO..........OOO",
  ],
}

// where the web leaves the raised hand in the hang pose (pixel coords)
export const HANG_HAND = { x: 15, y: 1 }

const p = (H: string, E: string, B: string, S: string, A: string, G: string, O = "#12081a") => ({ O, H, E, B, S, A, G })

export const SUITS: Suit[] = [
  { id: "classic", name: "Classic Suit", pal: p("#d42a2a", "#f5f5f5", "#d42a2a", "#2a4fd4", "#12081a", "#d42a2a") },
  { id: "sneaker", name: "Sneakerhead Suit", pal: p("#e0262b", "#ffffff", "#e0262b", "#1fb5c9", "#12081a", "#e0262b") },
  { id: "midnight", name: "Midnight Suit", pal: p("#23232f", "#ffffff", "#23232f", "#23232f", "#f1f5f9", "#23232f", "#000000") },
  { id: "golden", name: "Golden Suit", pal: p("#eaa10e", "#fff3b0", "#eaa10e", "#c2410c", "#b91c1c", "#c2410c") },
  { id: "shadow", name: "Shadow Suit", pal: p("#d42a2a", "#ffffff", "#23232f", "#23232f", "#d42a2a", "#d42a2a", "#000000") },
  { id: "frost", name: "Frost Suit", pal: p("#f1f5f9", "#38bdf8", "#f1f5f9", "#94a3b8", "#d42a2a", "#d42a2a") },
  { id: "hornet", name: "Hornet Suit", pal: p("#1c1c22", "#facc15", "#1c1c22", "#1c1c22", "#facc15", "#facc15", "#000000") },
  { id: "rust", name: "Rust Suit", pal: p("#a3401a", "#fde68a", "#a3401a", "#1e293b", "#1e293b", "#1e293b") },
]

// one canvas pixel per sprite pixel (times `scale`); draw it scaled up with smoothing off
export function spriteCanvas(pose: Pose, suit: Suit, scale = 1) {
  const map = POSES[pose]
  const w = Math.max(...map.map((r) => r.length))
  const c = document.createElement("canvas")
  c.width = w * scale
  c.height = map.length * scale
  const g = c.getContext("2d")!
  map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x] as Slot | "."
      if (ch === ".") continue
      g.fillStyle = suit.pal[ch]
      g.fillRect(x * scale, y * scale, scale, scale)
    }
  })
  return c
}
