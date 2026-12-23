import { Buffer } from 'buffer'
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  TransactionInstruction,
  clusterApiUrl,
  type ParsedTransactionWithMeta,
} from '@solana/web3.js'

export const MEMO_PROGRAM_ID = new PublicKey(
  'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
)

export const connection = new Connection(clusterApiUrl('devnet'), 'confirmed')

export type PhantomProvider = {
  isPhantom?: boolean
  publicKey: PublicKey | null
  isConnected: boolean
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: PublicKey }>
  disconnect: () => Promise<void>
  signTransaction: (tx: Transaction) => Promise<Transaction>
  on?: (event: string, handler: (...args: unknown[]) => void) => void
}

export function isValidAddress(value: string): boolean {
  try {
    new PublicKey(value)
    return true
  } catch {
    return false
  }
}

export function getPhantom(): PhantomProvider | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    phantom?: { solana?: PhantomProvider }
    solana?: PhantomProvider
  }
  const provider = w.phantom?.solana ?? w.solana
  return provider?.isPhantom ? provider : null
}

export const TAGS = [
  'Setup',
  'Wallet',
  'Transaction',
  'First program',
  'Demo',
  'Other',
] as const

export type ClimbTag = (typeof TAGS)[number]

export type ClimbEntry = {
  signature: string
  text: string
  tag: string
  ts: number
  blockTime: number | null
}

export type ClimbGoal = {
  signature: string
  target: number
  label: string
  ts: number
  blockTime: number | null
}

export type Trail = {
  entries: ClimbEntry[]
  goal: ClimbGoal | null
}

type ParsedMemo = { tag: string; text: string; ts: number }
type ParsedGoalMemo = { target: number; label: string; ts: number }

export function parseMemo(raw: string): ParsedMemo | null {
  if (!raw.startsWith('POC1|')) return null
  const rest = raw.slice(5)
  const first = rest.indexOf('|')
  if (first === -1) return null
  const rawTag = rest.slice(0, first)
  const remainder = rest.slice(first + 1)
  const second = remainder.indexOf('|')
  if (second === -1) return null
  const parsedTs = Number(remainder.slice(0, second))
  const text = remainder.slice(second + 1).trim()
  if (!text) return null
  const tag = (TAGS as readonly string[]).includes(rawTag) ? rawTag : 'Other'
  return {
    tag,
    text,
    ts: Number.isFinite(parsedTs) ? parsedTs : Date.now(),
  }
}

export function buildMemo(tag: string, text: string): string {
  return `POC1|${tag}|${Date.now()}|${text.trim()}`
}

export function parseGoalMemo(raw: string): ParsedGoalMemo | null {
  if (!raw.startsWith('POCG1|')) return null
  const rest = raw.slice(6)
  const first = rest.indexOf('|')
  if (first === -1) return null
  const target = Number(rest.slice(0, first))
  if (!Number.isInteger(target) || target < 1 || target > 100) return null
  const remainder = rest.slice(first + 1)
  const second = remainder.indexOf('|')
  if (second === -1) return null
  const parsedTs = Number(remainder.slice(0, second))
  const label = remainder.slice(second + 1).trim().slice(0, 40)
  return {
    target,
    label,
    ts: Number.isFinite(parsedTs) ? parsedTs : Date.now(),
  }
}

export function buildGoalMemo(target: number, label: string): string {
  return `POCG1|${target}|${Date.now()}|${label.trim().slice(0, 40)}`
}

function extractMemos(tx: ParsedTransactionWithMeta | null): string[] {
  if (!tx || tx.meta?.err) return []

  const instructions = [
    ...tx.transaction.message.instructions,
    ...(tx.meta?.innerInstructions ?? []).flatMap((group) => group.instructions),
  ]
  const memos: string[] = []

  for (const ix of instructions) {
    if (ix.programId.toBase58() !== MEMO_PROGRAM_ID.toBase58()) continue
    if (!('parsed' in ix)) continue

    const parsed = ix.parsed as unknown
    if (typeof parsed === 'string') {
      memos.push(parsed)
    } else if (parsed && typeof parsed === 'object' && 'info' in parsed) {
      const info = (parsed as { info?: unknown }).info
      if (typeof info === 'string') memos.push(info)
    }
  }

  return memos
}

export async function fetchTrail(address: string): Promise<Trail> {
  const pubkey = new PublicKey(address)
  const signatures = await connection.getSignaturesForAddress(
    pubkey,
    { limit: 30 },
    'confirmed',
  )

  const results = await Promise.all(
    signatures.map(async (item) => {
      try {
        const tx = await connection.getParsedTransaction(item.signature, {
          maxSupportedTransactionVersion: 0,
          commitment: 'confirmed',
        })
        const memos = extractMemos(tx)
        const climbMemo = memos.map(parseMemo).find((memo) => memo !== null)
        const goalMemo = memos.map(parseGoalMemo).find((memo) => memo !== null)
        if (!climbMemo && !goalMemo) return null
        const blockTime = tx?.blockTime ?? null
        return {
          entry: climbMemo
            ? ({ signature: item.signature, ...climbMemo, blockTime } satisfies ClimbEntry)
            : null,
          goal: goalMemo
            ? ({ signature: item.signature, ...goalMemo, blockTime } satisfies ClimbGoal)
            : null,
        }
      } catch {
        return null
      }
    }),
  )

  const time = (item: { blockTime: number | null; ts: number }) =>
    item.blockTime ?? Math.floor(item.ts / 1000)

  const entries = results
    .flatMap((result) => (result?.entry ? [result.entry] : []))
    .sort((a, b) => time(b) - time(a))

  const goal = results
    .flatMap((result) => (result?.goal ? [result.goal] : []))
    .sort((a, b) => time(b) - time(a))[0] ?? null

  return { entries, goal }
}

export async function fetchClimbs(address: string): Promise<ClimbEntry[]> {
  return (await fetchTrail(address)).entries
}

export async function getBalance(address: string): Promise<number> {
  const lamports = await connection.getBalance(new PublicKey(address))
  return lamports / LAMPORTS_PER_SOL
}

async function sendMemo(
  provider: PhantomProvider,
  address: string,
  payload: string,
): Promise<string> {
  const pubkey = new PublicKey(address)

  const instruction = new TransactionInstruction({
    programId: MEMO_PROGRAM_ID,
    keys: [{ pubkey, isSigner: true, isWritable: false }],
    data: Buffer.from(payload, 'utf8'),
  })

  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash('confirmed')

  const tx = new Transaction().add(instruction)
  tx.feePayer = pubkey
  tx.recentBlockhash = blockhash

  const signed = await provider.signTransaction(tx)
  const signature = await connection.sendRawTransaction(signed.serialize(), {
    maxRetries: 2,
  })

  await connection.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    'confirmed',
  )
  return signature
}

export async function logClimb(
  provider: PhantomProvider,
  address: string,
  tag: string,
  text: string,
): Promise<string> {
  return sendMemo(provider, address, buildMemo(tag, text))
}

export async function logGoal(
  provider: PhantomProvider,
  address: string,
  target: number,
  label: string,
): Promise<string> {
  return sendMemo(provider, address, buildGoalMemo(target, label))
}

export async function requestDevnetSol(address: string): Promise<string> {
  const pubkey = new PublicKey(address)
  const signature = await connection.requestAirdrop(pubkey, LAMPORTS_PER_SOL / 2)
  const latest = await connection.getLatestBlockhash('confirmed')
  await connection.confirmTransaction(
    {
      signature,
      blockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    },
    'confirmed',
  )
  return signature
}

export function explorerTx(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`
}

export function explorerAddress(address: string): string {
  return `https://explorer.solana.com/address/${address}?cluster=devnet`
}

export function shortAddress(address: string, chars = 4): string {
  if (address.length <= chars * 2 + 1) return address
  return `${address.slice(0, chars)}…${address.slice(-chars)}`
}

export function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

export function computeStreak(entries: ClimbEntry[]): { streak: number; days: number } {
  const days = new Set(
    entries.map((entry) => dayKey(entry.blockTime ? entry.blockTime * 1000 : entry.ts)),
  )
  if (days.size === 0) return { streak: 0, days: 0 }

  const cursor = new Date()
  cursor.setUTCHours(0, 0, 0, 0)
  if (!days.has(dayKey(cursor.getTime()))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }

  let streak = 0
  while (days.has(dayKey(cursor.getTime()))) {
    streak += 1
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  return { streak, days: days.size }
}

export function timeAgo(ms: number): string {
  const seconds = Math.max(1, Math.floor((Date.now() - ms) / 1000))
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(ms).toLocaleDateString()
}

export function friendlyError(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && (err as { code?: number }).code === 4001) {
    return 'Request cancelled in your wallet.'
  }
  if (err instanceof Error) return err.message
  return 'Something went wrong. Please try again.'
}
