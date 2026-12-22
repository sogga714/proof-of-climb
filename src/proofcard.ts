import { computeStreak, shortAddress, timeAgo, type ClimbEntry } from './solana'

const W = 1200
const H = 630
const LIME = '#b8ff4a'
const PAPER = '#f3f8ef'
const INK = '#0b120f'
const MUTED = 'rgba(243, 248, 239, 0.56)'
const HAIRLINE = 'rgba(243, 248, 239, 0.10)'
const SANS = '"Inter", "Segoe UI", system-ui, sans-serif'
const MONO = '"JetBrains Mono", ui-monospace, "SFMono-Regular", monospace'
const SITE = 'sogga714.github.io/proof-of-climb'

const TAG_COLORS: Record<string, string> = {
  Setup: '#8cc8ff',
  Wallet: '#b8ff4a',
  Transaction: '#ffd479',
  'First program': '#ff9db5',
  Content: '#c9a7ff',
  Demo: '#ffb37a',
  Other: '#cbd5d0',
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let out = text
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1)
  }
  return `${out.trimEnd()}…`
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= maxWidth) {
      line = next
      continue
    }
    if (line) lines.push(line)
    line = word
    if (lines.length === maxLines) break
  }
  if (lines.length < maxLines && line) lines.push(line)
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = fitText(ctx, `${lines[maxLines - 1]} …`, maxWidth)
  }
  return lines
}

function spacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: CanvasTextAlign = 'left',
) {
  ctx.letterSpacing = `${spacing}px`
  ctx.textAlign = align
  ctx.fillText(text, x, y)
  ctx.letterSpacing = '0px'
  ctx.textAlign = 'left'
}

export function renderProofCard(address: string, rawEntries: ClimbEntry[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  const entries = rawEntries.filter((entry) => !entry.signature.startsWith('demo-'))
  const stats = computeStreak(entries)
  const recent = [...entries]
    .sort((a, b) => (b.blockTime ? b.blockTime * 1000 : b.ts) - (a.blockTime ? a.blockTime * 1000 : a.ts))
    .slice(0, 3)
  const latest = recent[0] ? (recent[0].blockTime ? recent[0].blockTime * 1000 : recent[0].ts) : null

  // Background
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#101a15')
  bg.addColorStop(1, INK)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Lime glow, top right
  const glow = ctx.createRadialGradient(W * 0.9, -120, 20, W * 0.9, -120, 640)
  glow.addColorStop(0, 'rgba(184, 255, 74, 0.20)')
  glow.addColorStop(1, 'rgba(184, 255, 74, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  // Faint ascending steps motif behind the left column
  ctx.fillStyle = 'rgba(184, 255, 74, 0.045)'
  for (let i = 0; i < 7; i += 1) {
    const barW = 46
    const barH = 56 + i * 38
    ctx.fillRect(W - 560 - i * 54, H - 56 - barH, barW + 54, barH)
  }

  // Frame
  ctx.strokeStyle = 'rgba(184, 255, 74, 0.24)'
  ctx.lineWidth = 2
  roundRect(ctx, 26, 26, W - 52, H - 52, 28)
  ctx.stroke()

  // Brand mark: three rising bars
  ctx.fillStyle = LIME
  roundRect(ctx, 68, 80, 8, 14, 3)
  ctx.fill()
  roundRect(ctx, 80, 70, 8, 24, 3)
  ctx.fill()
  roundRect(ctx, 92, 58, 8, 36, 3)
  ctx.fill()

  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = PAPER
  ctx.font = `800 27px ${SANS}`
  spacedText(ctx, 'PROOF OF CLIMB', 116, 89, 2.2)

  ctx.font = `600 13px ${SANS}`
  ctx.fillStyle = MUTED
  spacedText(ctx, 'BUILD STATION · WINTER CHALLENGE', W - 68, 86, 1.8, 'right')

  ctx.strokeStyle = HAIRLINE
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(68, 124)
  ctx.lineTo(W - 68, 124)
  ctx.stroke()

  // Left column
  ctx.font = `700 13px ${SANS}`
  ctx.fillStyle = LIME
  spacedText(ctx, 'ON-CHAIN BUILD JOURNAL', 68, 176, 2.4)

  ctx.fillStyle = PAPER
  ctx.font = `800 68px ${SANS}`
  ctx.fillText('The climb,', 64, 254)
  ctx.fillStyle = LIME
  ctx.fillText('on the record.', 64, 328)

  ctx.fillStyle = MUTED
  ctx.font = `500 19px ${SANS}`
  ctx.fillText('Every update signed and stored as a Solana memo.', 68, 368)

  // Stats
  const statY = 438
  const statCols = [
    { value: String(entries.length), label: 'UPDATES' },
    { value: `${stats.streak}d`, label: 'CURRENT STREAK' },
    { value: String(stats.days), label: 'CLIMB DAYS' },
  ]
  statCols.forEach((stat, index) => {
    const x = 68 + index * 172
    ctx.fillStyle = PAPER
    ctx.font = `800 54px ${SANS}`
    ctx.fillText(stat.value, x, statY)
    ctx.fillStyle = MUTED
    ctx.font = `700 12px ${SANS}`
    spacedText(ctx, stat.label, x + 2, statY + 26, 1.4)
    if (index > 0) {
      ctx.strokeStyle = HAIRLINE
      ctx.beginPath()
      ctx.moveTo(x - 28, statY - 44)
      ctx.lineTo(x - 28, statY + 28)
      ctx.stroke()
    }
  })

  // Address pill
  const addrText = shortAddress(address, 6)
  ctx.font = `600 15px ${MONO}`
  const pillW = 250
  ctx.fillStyle = 'rgba(243, 248, 239, 0.06)'
  roundRect(ctx, 68, 504, pillW, 44, 22)
  ctx.fill()
  ctx.strokeStyle = HAIRLINE
  roundRect(ctx, 68, 504, pillW, 44, 22)
  ctx.stroke()
  ctx.fillStyle = LIME
  ctx.beginPath()
  ctx.arc(92, 526, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = PAPER
  ctx.textAlign = 'left'
  ctx.fillText(addrText, 106, 531)

  ctx.font = `500 14px ${SANS}`
  ctx.fillStyle = MUTED
  ctx.fillText(latest ? `Updated ${timeAgo(latest)}` : 'No entries yet', 334, 531)

  // Right column: latest proofs panel
  const px = 636
  const py = 152
  const pw = W - 68 - px
  const ph = 402
  ctx.fillStyle = 'rgba(243, 248, 239, 0.045)'
  roundRect(ctx, px, py, pw, ph, 22)
  ctx.fill()
  ctx.strokeStyle = HAIRLINE
  ctx.lineWidth = 1.5
  roundRect(ctx, px, py, pw, ph, 22)
  ctx.stroke()

  ctx.fillStyle = MUTED
  ctx.font = `700 12px ${SANS}`
  spacedText(ctx, 'LATEST PROOFS', px + 28, py + 40, 2)

  if (recent.length === 0) {
    ctx.fillStyle = PAPER
    ctx.font = `700 24px ${SANS}`
    ctx.fillText('The trail starts with one update.', px + 28, py + 190)
    ctx.fillStyle = MUTED
    ctx.font = `500 17px ${SANS}`
    ctx.fillText('Connect a wallet and log the first climb.', px + 28, py + 222)
  }

  recent.forEach((entry, index) => {
    const top = py + 62 + index * 110
    const color = TAG_COLORS[entry.tag] ?? TAG_COLORS.Other

    // Tag chip
    ctx.font = `700 12px ${SANS}`
    ctx.letterSpacing = '1px'
    const label = entry.tag.toUpperCase()
    const chipW = ctx.measureText(label).width + 24
    ctx.fillStyle = `${color}22`
    roundRect(ctx, px + 28, top, chipW, 26, 13)
    ctx.fill()
    ctx.fillStyle = color
    ctx.fillText(label, px + 40, top + 17.5)
    ctx.letterSpacing = '0px'

    // Time
    ctx.font = `500 13px ${SANS}`
    ctx.fillStyle = MUTED
    ctx.textAlign = 'right'
    ctx.fillText(timeAgo(entry.blockTime ? entry.blockTime * 1000 : entry.ts), px + pw - 28, top + 17)
    ctx.textAlign = 'left'

    // Entry text
    ctx.font = `600 18px ${SANS}`
    ctx.fillStyle = PAPER
    const lines = wrapText(ctx, entry.text, pw - 56, 2)
    lines.forEach((line, lineIndex) => {
      ctx.fillText(line, px + 28, top + 58 + lineIndex * 25)
    })

    if (index < recent.length - 1) {
      ctx.strokeStyle = HAIRLINE
      ctx.beginPath()
      ctx.moveTo(px + 28, top + 96)
      ctx.lineTo(px + pw - 28, top + 96)
      ctx.stroke()
    }
  })

  // Footer
  ctx.fillStyle = MUTED
  ctx.font = `600 14px ${MONO}`
  ctx.fillText(SITE, 68, 594)
  ctx.font = `500 14px ${SANS}`
  ctx.textAlign = 'right'
  ctx.fillText('Every proof is a signed Solana devnet memo', W - 68, 594)
  ctx.textAlign = 'left'

  return canvas
}

export async function downloadProofCard(address: string, entries: ClimbEntry[]): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready
    } catch {
      // Draw with fallback fonts if the font set fails to resolve.
    }
  }
  const canvas = renderProofCard(address, entries)
  const url = canvas.toDataURL('image/png')
  const link = document.createElement('a')
  link.href = url
  link.download = `proof-of-climb-${shortAddress(address, 4).replace('…', '-')}.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
}
