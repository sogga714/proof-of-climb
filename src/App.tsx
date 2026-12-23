import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  TAGS,
  computeStreak,
  explorerAddress,
  explorerTx,
  fetchTrail,
  friendlyError,
  getBalance,
  getPhantom,
  isValidAddress,
  logClimb,
  logGoal,
  requestDevnetSol,
  shortAddress,
  timeAgo,
  type ClimbEntry,
  type ClimbGoal,
  type ClimbTag,
  type PhantomProvider,
} from './solana'
import { downloadProofCard } from './proofcard'
import './App.css'

const DEMO_ENTRIES: ClimbEntry[] = [
  {
    signature: 'demo-3',
    tag: 'Demo',
    text: 'Recorded a 2-minute walkthrough of my climb and posted it for the Build Station challenge.',
    ts: Date.now() - 1000 * 60 * 60 * 3,
    blockTime: null,
  },
  {
    signature: 'demo-2',
    tag: 'Transaction',
    text: 'Sent my first devnet memo transaction and verified it in Solana Explorer.',
    ts: Date.now() - 1000 * 60 * 60 * 27,
    blockTime: null,
  },
  {
    signature: 'demo-1',
    tag: 'Setup',
    text: 'Scaffolded the app, connected Phantom, and claimed free devnet SOL.',
    ts: Date.now() - 1000 * 60 * 60 * 52,
    blockTime: null,
  },
]

const FAUCET_URL = 'https://faucet.solana.com/'
const PHANTOM_URL = 'https://phantom.app/download'
const CHALLENGE_URL = 'https://vn.superteam.fun/winter-challenge/'

const DEMO_GOAL: ClimbGoal = {
  signature: 'demo-goal',
  target: 10,
  label: 'Ship 10 updates',
  ts: Date.now() - 1000 * 60 * 60 * 72,
  blockTime: null,
}

function App() {
  const [provider, setProvider] = useState<PhantomProvider | null>(null)
  const [address, setAddress] = useState<string | null>(null)
  const [isOwner, setIsOwner] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)
  const [entries, setEntries] = useState<ClimbEntry[]>([])
  const [goal, setGoal] = useState<ClimbGoal | null>(null)
  const [goalEditing, setGoalEditing] = useState(false)
  const [goalTarget, setGoalTarget] = useState('10')
  const [goalLabel, setGoalLabel] = useState('')
  const [savingGoal, setSavingGoal] = useState(false)
  const [loadingTrail, setLoadingTrail] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [text, setText] = useState('')
  const [tag, setTag] = useState<ClimbTag>('Setup')
  const [posting, setPosting] = useState(false)
  const [airdropping, setAirdropping] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const refreshTrail = useCallback(
    async (addr: string, opts?: { silent?: boolean; keepSignature?: string }) => {
      const silent = opts?.silent ?? false
      if (!silent) setLoadingTrail(true)
      try {
        const trail = await fetchTrail(addr)
        setEntries((prev) => {
          if (
            opts?.keepSignature &&
            !trail.entries.some((entry) => entry.signature === opts.keepSignature)
          ) {
            const kept = prev.find((entry) => entry.signature === opts.keepSignature)
            if (kept) return [kept, ...trail.entries]
          }
          return trail.entries
        })
        setGoal(trail.goal)
        if (trail.goal) {
          setGoalTarget(String(trail.goal.target))
          setGoalLabel(trail.goal.label)
        }
      } catch (err) {
        if (!silent) setError(`Could not read the trail: ${friendlyError(err)}`)
      } finally {
        if (!silent) setLoadingTrail(false)
      }
    },
    [],
  )

  useEffect(() => {
    const phantom = getPhantom()
    setProvider(phantom)

    const params = new URLSearchParams(window.location.search)
    const walletParam = params.get('wallet')
    if (walletParam && isValidAddress(walletParam)) {
      setAddress(walletParam)
    }

    if (phantom) {
      phantom
        .connect({ onlyIfTrusted: true })
        .then((result) => {
          const key = result.publicKey ?? phantom.publicKey
          if (key) {
            const addr = key.toBase58()
            setProvider(phantom)
            setAddress(addr)
            setIsOwner(true)
            window.history.replaceState(null, '', `?wallet=${addr}`)
          }
        })
        .catch(() => {
          // No prior approval — the user can connect with the button.
        })
    }
  }, [])

  useEffect(() => {
    if (!address) {
      setEntries([])
      setGoal(null)
      setBalance(null)
      return
    }
    void refreshTrail(address)
    void getBalance(address)
      .then(setBalance)
      .catch(() => setBalance(null))
  }, [address, refreshTrail])

  const connect = async () => {
    const phantom = provider ?? getPhantom()
    if (!phantom) {
      setError(
        `Phantom is not installed. Install it from ${PHANTOM_URL}, switch to Devnet, then refresh this page.`,
      )
      return
    }
    setConnecting(true)
    setError(null)
    setNotice(null)
    try {
      const result = await phantom.connect()
      const key = result.publicKey ?? phantom.publicKey
      if (!key) throw new Error('Phantom did not return a public key.')
      const addr = key.toBase58()
      setProvider(phantom)
      setAddress(addr)
      setIsOwner(true)
      window.history.replaceState(null, '', `?wallet=${addr}`)
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setConnecting(false)
    }
  }

  const disconnect = async () => {
    if (provider) {
      try {
        await provider.disconnect()
      } catch {
        // Ignore disconnect errors; clear local state regardless.
      }
    }
    setAddress(null)
    setIsOwner(false)
    setEntries([])
    setGoal(null)
    setGoalEditing(false)
    setBalance(null)
    setNotice(null)
    window.history.replaceState(null, '', window.location.pathname)
  }

  const requestSol = async () => {
    if (!address) return
    setAirdropping(true)
    setError(null)
    setNotice(null)
    try {
      const signature = await requestDevnetSol(address)
      setNotice(`Received 0.5 devnet SOL — ${signature.slice(0, 10)}…`)
      setBalance(await getBalance(address))
    } catch (err) {
      setError(
        `Devnet faucet is busy (${friendlyError(err)}). Try the web faucet at ${FAUCET_URL}?address=${address}`,
      )
    } finally {
      setAirdropping(false)
    }
  }

  const saveGoal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!provider || !address) return
    const target = Number(goalTarget)
    if (!Number.isInteger(target) || target < 1 || target > 100) {
      setError('Pick a goal between 1 and 100 updates.')
      return
    }
    const label = goalLabel.trim().slice(0, 40)
    setSavingGoal(true)
    setError(null)
    setNotice(null)
    try {
      const signature = await logGoal(provider, address, target, label)
      setNotice(`Next summit saved on-chain — ${signature.slice(0, 10)}…`)
      setGoalEditing(false)
      await refreshTrail(address)
      setBalance(await getBalance(address))
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setSavingGoal(false)
    }
  }

  const startEditingGoal = () => {
    setGoalTarget(String(goal?.target ?? 10))
    setGoalLabel(goal?.label ?? '')
    setGoalEditing(true)
    setError(null)
    setNotice(null)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!provider || !address) return
    const trimmed = text.trim()
    if (!trimmed) {
      setError('Write what you climbed before logging.')
      return
    }
    const bytes = new TextEncoder().encode(trimmed).length
    if (bytes > 480) {
      setError(
        `That update is ${bytes} bytes — keep it under 480 bytes so it fits in one Solana memo. Shorten it a little.`,
      )
      return
    }
    setPosting(true)
    setError(null)
    setNotice(null)
    try {
      const signature = await logClimb(provider, address, tag, trimmed)
      const now = Date.now()
      const optimistic: ClimbEntry = {
        signature,
        tag,
        text: trimmed,
        ts: now,
        blockTime: Math.floor(now / 1000),
      }
      setEntries((prev) => [optimistic, ...prev.filter((entry) => entry.signature !== signature)])
      setText('')
      setNotice(`Logged on-chain — ${signature.slice(0, 10)}…`)
      // Refresh in the background so the trail and goal bar update immediately.
      void refreshTrail(address, { silent: true, keepSignature: signature })
      void getBalance(address)
        .then(setBalance)
        .catch(() => setBalance(null))
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setPosting(false)
    }
  }

  const copyShareLink = async () => {
    if (!address) return
    const url = `${window.location.origin}${window.location.pathname}?wallet=${address}`
    try {
      await navigator.clipboard.writeText(url)
      setNotice('Share link copied. Anyone can view this trail without connecting.')
    } catch {
      setError('Could not copy the link. Copy it from the address bar instead.')
    }
  }

  const downloadCard = async () => {
    if (!address) return
    setError(null)
    try {
      await downloadProofCard(address, entries)
      setNotice('Proof card downloaded — post it anywhere.')
    } catch {
      setError('Could not render the proof card in this browser.')
    }
  }

  const displayEntries = address ? entries : DEMO_ENTRIES
  const stats = useMemo(() => computeStreak(displayEntries), [displayEntries])
  const isSample = !address
  const displayGoal = address ? goal : DEMO_GOAL
  const goalProgress = displayGoal
    ? displayEntries.filter((entry) => entry.ts >= displayGoal.ts).length
    : 0

  const shareUrl = address
    ? `${window.location.origin}${window.location.pathname}?wallet=${address}`
    : ''
  const tweetUrl = address
    ? `https://twitter.com/intent/tweet?text=${encodeURIComponent(
        'I am building in public with Proof of Climb — on-chain proof of every step. Follow my trail:',
      )}&url=${encodeURIComponent(shareUrl)}`
    : ''

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href={window.location.pathname}>
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="22" height="22" fill="none">
              <path
                d="M3 25 12.5 8l5.2 9.2 2.9-5.1L29 25H3Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>
            Proof of <strong>Climb</strong>
          </span>
        </a>

        <div className="topbar-right">
          <a
            className="top-link"
            href={CHALLENGE_URL}
            target="_blank"
            rel="noreferrer"
          >
            Build Station Winter Challenge ↗
          </a>
          {isOwner && address ? (
            <button
              type="button"
              className="wallet-chip"
              onClick={disconnect}
              title="Click to disconnect"
            >
              <span className="status-dot" />
              {shortAddress(address)}
              <span className="wallet-chip-action">Disconnect</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-small"
              onClick={connect}
              disabled={connecting}
            >
              {connecting ? 'Connecting…' : 'Connect Phantom'}
            </button>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow">Solana devnet · build in public</span>
            <h1>
              Prove the climb,
              <br />
              <em>not the hype.</em>
            </h1>
            <p className="lede">
              A build journal written straight to Solana. Every update is signed
              by your wallet and stored as an on-chain memo — durable proof of
              what you shipped, day after day.
            </p>
            <div className="hero-actions">
              {isOwner ? (
                <a className="btn btn-primary" href="#log">
                  Log an update
                </a>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={connect}
                  disabled={connecting}
                >
                  {connecting ? 'Connecting…' : 'Start your climb'}
                </button>
              )}
              {address && (
                <button type="button" className="btn btn-ghost" onClick={copyShareLink}>
                  Copy share link
                </button>
              )}
            </div>
            {!provider && (
              <p className="hero-hint">
                No wallet yet?{' '}
                <a href={PHANTOM_URL} target="_blank" rel="noreferrer">
                  Install Phantom
                </a>{' '}
                and switch to Devnet — devnet SOL is free.
              </p>
            )}
          </div>

          <aside className="wallet-card">
            <div className="wallet-top">
              <span className="wallet-label">
                {isOwner ? 'Connected wallet' : address ? 'Viewing wallet' : 'Wallet'}
              </span>
              <span className="network-badge">
                <span className="status-dot" />
                Devnet
              </span>
            </div>

            {address ? (
              <>
                <code className="wallet-address">{shortAddress(address, 6)}</code>
                <div className="wallet-balance">
                  <span>{balance === null ? '—' : balance.toFixed(3)}</span>
                  <small>SOL</small>
                </div>
                <div className="wallet-actions">
                  {isOwner && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={requestSol}
                      disabled={airdropping}
                    >
                      {airdropping ? 'Requesting…' : 'Get 0.5 devnet SOL'}
                    </button>
                  )}
                  <a
                    className="text-link"
                    href={explorerAddress(address)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Explorer ↗
                  </a>
                </div>
                {isOwner && balance !== null && balance < 0.01 && (
                  <p className="wallet-note">
                    Low on devnet SOL? Use the button above or the{' '}
                    <a href={`${FAUCET_URL}?address=${address}`} target="_blank" rel="noreferrer">
                      web faucet
                    </a>
                    .
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="wallet-empty">
                  Connect Phantom to sign updates and start your on-chain trail.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={connect}
                  disabled={connecting}
                >
                  {connecting ? 'Connecting…' : 'Connect Phantom'}
                </button>
                <p className="wallet-foot">
                  No account, no email, no backend. Just a wallet.
                </p>
              </>
            )}
          </aside>
        </section>

        {error && (
          <div className="banner banner-error" role="alert">
            {error}
          </div>
        )}
        {notice && <div className="banner banner-ok">{notice}</div>}

        <section className="stats" aria-label="Trail stats">
          <div className="stat">
            <span className="stat-value">{displayEntries.length}</span>
            <span className="stat-label">Updates logged</span>
          </div>
          <div className="stat">
            <span className="stat-value">{stats.streak}</span>
            <span className="stat-label">Day streak</span>
          </div>
          <div className="stat">
            <span className="stat-value">{stats.days}</span>
            <span className="stat-label">Climb days</span>
          </div>
          <div className="stat stat-note">
            <span className="stat-label">Sample preview</span>
            <span className="stat-sub">Connect a wallet to start your real trail</span>
          </div>
        </section>

        {(isSample || isOwner) && (
          <section className="goal-card" aria-label="Climb goal">
            <div className="goal-copy">
              <span className="goal-eyebrow">
                {isSample ? 'Sample goal' : 'Next summit'}
              </span>
              <h2>
                {displayGoal
                  ? displayGoal.label || `${displayGoal.target} updates`
                  : 'Set your next summit'}
              </h2>
              <p>
                {displayGoal
                  ? `Log ${displayGoal.target} updates after setting the goal. It is saved on-chain as a signed memo — no backend.`
                  : 'Pick a number of updates. I will write the commitment on-chain as a signed memo so you can prove it.'}
              </p>
            </div>

            {isOwner && goalEditing ? (
              <form className="goal-form" onSubmit={saveGoal}>
                <label>
                  Target updates
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={goalTarget}
                    onChange={(event) => setGoalTarget(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Label <span>(optional)</span>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="e.g. Ship 10 updates"
                    value={goalLabel}
                    onChange={(event) => setGoalLabel(event.target.value)}
                  />
                </label>
                <div className="goal-form-actions">
                  <button
                    type="submit"
                    className="btn btn-primary btn-small"
                    disabled={savingGoal}
                  >
                    {savingGoal ? 'Saving…' : 'Save goal on-chain'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => setGoalEditing(false)}
                    disabled={savingGoal}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : displayGoal ? (
              <div className="goal-progress-wrap">
                <div className="goal-numbers">
                  <strong>{goalProgress}</strong>
                  <span>/ {displayGoal.target} updates</span>
                </div>
                <div
                  className="goal-bar"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={displayGoal.target}
                  aria-valuenow={Math.min(goalProgress, displayGoal.target)}
                >
                  <span
                    style={{
                      width: `${Math.min(100, (goalProgress / displayGoal.target) * 100)}%`,
                    }}
                  />
                </div>
                <div className="goal-foot">
                  <span>
                    {goalProgress >= displayGoal.target
                      ? 'Summit reached — set a bigger one.'
                      : `${displayGoal.target - goalProgress} to go`}
                  </span>
                  {isOwner && (
                    <button
                      type="button"
                      className="goal-edit"
                      onClick={startEditingGoal}
                    >
                      Edit goal
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="goal-empty">
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  onClick={startEditingGoal}
                >
                  Set a goal
                </button>
                <span>One memo tx · ~0.000005 SOL</span>
              </div>
            )}
          </section>
        )}

        <section className="workspace">
          <div className="panel log-panel" id="log">
            <div className="panel-head">
              <h2>Log today&apos;s climb</h2>
              <span className="step-badge">1 tx · 1 memo</span>
            </div>

            {isOwner ? (
              <form onSubmit={submit}>
                <label htmlFor="climb-text">What did you climb today?</label>
                <textarea
                  id="climb-text"
                  rows={4}
                  maxLength={280}
                  placeholder="e.g. Sent my first devnet transaction and verified the memo on-chain."
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  disabled={posting}
                />
                <div className="counter">{text.length}/280 chars</div>

                <fieldset className="tags" disabled={posting}>
                  <legend>Milestone</legend>
                  <div className="tag-row">
                    {TAGS.map((item) => (
                      <button
                        type="button"
                        key={item}
                        className={`tag-chip ${tag === item ? 'selected' : ''}`}
                        onClick={() => setTag(item)}
                        aria-pressed={tag === item}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <button
                  type="submit"
                  className="btn btn-primary btn-block"
                  disabled={posting || !text.trim()}
                >
                  {posting ? 'Signing & sending…' : 'Log on-chain'}
                </button>
                <p className="form-hint">
                  Phantom asks you to sign. On devnet this costs 0 real money.
                </p>
              </form>
            ) : (
              <div className="log-locked">
                <p>
                  Connect your Phantom wallet to write an on-chain update. Every
                  entry is a signed Solana memo — there is no database behind it.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={connect}
                  disabled={connecting}
                >
                  {connecting ? 'Connecting…' : 'Connect Phantom to log'}
                </button>
              </div>
            )}
          </div>

          <div className="panel trail-panel">
            <div className="panel-head">
              <h2>Climb trail</h2>
              <div className="panel-head-actions">
                <span className="step-badge">
                  {address
                    ? isOwner
                      ? 'your wallet'
                      : `viewing ${shortAddress(address)}`
                    : 'sample preview'}
                </span>
                {address && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={downloadCard}
                    disabled={loadingTrail}
                  >
                    Download proof card
                  </button>
                )}
              </div>
            </div>

            {loadingTrail && address ? (
              <div className="empty">Reading the chain…</div>
            ) : displayEntries.length === 0 ? (
              <div className="empty">
                No climbs logged yet. Your first update starts the trail.
              </div>
            ) : (
              <ol className="timeline">
                {displayEntries.map((entry) => (
                  <li key={entry.signature} className={`climb ${isSample ? 'sample' : ''}`}>
                    <span className="climb-dot" aria-hidden="true" />
                    <div className="climb-body">
                      <div className="climb-meta">
                        <span className="climb-tag">{entry.tag}</span>
                        <span className="climb-time">
                          {timeAgo(entry.blockTime ? entry.blockTime * 1000 : entry.ts)}
                        </span>
                      </div>
                      <p className="climb-text">{entry.text}</p>
                      {isSample ? (
                        <span className="climb-proof sample-label">sample entry</span>
                      ) : (
                        <a
                          className="climb-proof"
                          href={explorerTx(entry.signature)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          proof: {entry.signature.slice(0, 10)}… ↗
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        <section className="how">
          <div className="how-item">
            <span className="how-num">01</span>
            <h3>Connect</h3>
            <p>Link Phantom on Solana devnet. No signup, no email, no password.</p>
          </div>
          <div className="how-item">
            <span className="how-num">02</span>
            <h3>Log the climb</h3>
            <p>Write one honest line about what you shipped. Sign it with your wallet.</p>
          </div>
          <div className="how-item">
            <span className="how-num">03</span>
            <h3>Own the proof</h3>
            <p>The update lives on-chain as a memo. Share your trail with a link or a proof card.</p>
          </div>
        </section>
      </main>

      <footer className="footer">
        <span>
          Built for the{' '}
          <a href={CHALLENGE_URL} target="_blank" rel="noreferrer">
            Build Station Winter Challenge
          </a>
        </span>
        <span className="footer-dot">·</span>
        <span>Solana devnet · Memo program v1</span>
        {address && (
          <>
            <span className="footer-dot">·</span>
            <a href={tweetUrl} target="_blank" rel="noreferrer">
              Share on X ↗
            </a>
          </>
        )}
      </footer>
    </div>
  )
}

export default App
