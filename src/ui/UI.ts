import { icons } from '../game/icons'
import type { Control, Input } from '../game/Input'
import { BILLS, SHIFTS } from '../game/Shift'
import type { Item, Shift } from '../game/Shift'
import { loadBest, loadSteering, saveSteering } from '../game/Storage'
import type { Best, Steering } from '../game/Storage'
import type { Bill } from '../world/Streets'
import { LOGO } from './logo'

export const clockTime = (s: number) => { const t = Math.floor(s * 10 + 1e-6); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}` }
const pounds = (n: number) => `£${n.toLocaleString('en-GB')}`
export const billed = (b: Bill) => `${BILLS[b].why}: −${pounds(BILLS[b].cost)}`
/** ?unlock opens every shift. Never saved. */
export const unlocked = (i: number) => i === 0 || new URLSearchParams(globalThis.location?.search).has('unlock') || !!loadBest(SHIFTS[i - 1].id)
const BREAKS: Record<string, string> = { early: 'Tea break', bottles: 'Bacon roll', bear: 'Five more minutes', bank: 'Second breakfast', boxing: 'Cold turkey' }
const KINDS: Item['kind'][] = ['paper', 'glass', 'tins', 'bear']
export interface Actions { start(i: number): void; resume(): void; restart(): void; menu(): void; pause(): void; mute(): void; preview(i: number): void }

const starRow = (stars: boolean[]) => `<span class="stars" aria-label="${stars.filter(Boolean).length} of 3 stars">${stars.map(s => `<i class="${s ? 'on' : ''}">${icons.star}</i>`).join('')}</span>`
const pad = (control: Control, label: string, icon: string, text = '') => `<button class="pad ${control}" data-control="${control}" aria-label="${label}">${icon}${text && `<span>${text}</span>`}</button>`

export class UI {
  readonly root = document.createElement('div')
  private $ = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!
  private clock = ''
  private load = ''
  private dawn = 0
  private toastTimer = 0
  private steering: Steering = loadSteering()

  private actions: Actions
  constructor(parent: HTMLElement, input: Input, actions: Actions) {
    this.actions = actions
    this.root.className = 'ui'
    this.root.innerHTML = `
      <section class="title" aria-label="Title screen">
        <div class="lockup">${LOGO}</div>
        <div class="levels"></div>
        <p class="keys"><span><kbd>← → ↑ ↓</kbd> or <kbd>WASD</kbd> Drive</span><span><kbd>Space</kbd> Handbrake</span><span><kbd>H</kbd> Horn</span><span><kbd>L</kbd> Lights</span><span><kbd>R</kbd> Reset</span></p>
      </section>
      <section class="hud" aria-label="Shift">
        <div class="card load">${KINDS.map(k => `<span class="kind ${k}" aria-label="${k === 'bear' ? 'Bear on board' : `Crates of ${k}`}"><i>${icons[k]}</i>${k === 'bear' ? '' : '<b>0</b>'}</span>`).join('')}<span class="round"></span></div>
        <div class="card time"><b>0:00.0</b><span class="bill"></span></div>
        <div class="card dawn"><i>${icons.dawn}</i><div class="meter" role="meter" aria-label="How awake the street is" aria-valuemin="0" aria-valuemax="100"><span></span><i></i></div></div>
        <div class="distance"></div>
        <div class="toast" role="status" aria-live="polite"></div>
      </section>
      <nav class="tools" aria-label="Game controls"><button class="mute"></button><button class="pause" aria-label="Pause">${icons.pause}</button></nav>
      <div class="touch-controls">
        <div class="steer">${pad('left', 'Steer left', icons.left)}${pad('right', 'Steer right', icons.right)}</div>
        <div class="stick" aria-label="Thumbstick: push the way you want to go"><i></i></div>
        <div class="pedals">${pad('handbrake', 'Handbrake', icons.handbrake)}${pad('brake', 'Brake and reverse', icons.down, 'Brake')}${pad('throttle', 'Drive', icons.up, 'Drive')}</div>
        ${pad('reset', 'Reset the truck', icons.reset)}
      </div>
      <section class="sheet paused" aria-label="Paused" hidden><div>
        <h2></h2>
        <button class="big resume">${icons.play} Carry on</button>
        <button class="big plain restart">${icons.reset} Restart shift</button>
        <fieldset class="steering"><legend>Steering</legend>${(['buttons', 'stick'] as const).map(s => `<label><input type="radio" name="steering" value="${s}"><span>${s === 'stick' ? 'Thumbstick' : 'Buttons'}</span></label>`).join('')}</fieldset>
        <button class="link menu">Clock off</button>
      </div></section>
      <section class="sheet results" aria-label="Results" hidden><div>
        <h2></h2>
        <ol class="won"></ol>
        <dl></dl>
        <button class="big next"></button>
        <button class="big plain restart">${icons.reset} Work it again</button>
        <button class="link menu">Clock off</button>
      </div></section>`
    parent.append(this.root)
    this.root.querySelectorAll<HTMLElement>('[data-control]').forEach(el => input.bind(el, el.dataset.control as Control))
    input.bindStick(this.$('.stick'))
    const on = (s: string, f: () => void) => this.root.querySelectorAll(s).forEach(el => el.addEventListener('click', f))
    on('.resume', actions.resume); on('.restart', actions.restart); on('.menu', actions.menu); on('.pause', actions.pause); on('.mute', actions.mute)
    this.root.querySelectorAll<HTMLInputElement>('[name=steering]').forEach(el => { el.checked = el.value === this.steering; el.addEventListener('change', () => { this.steering = el.value as Steering; saveSteering(this.steering); this.applySteering() }) })
    this.applySteering()
    const touch = () => document.body.classList.add('touch')
    if (matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('touch') === '1') touch()
    addEventListener('touchstart', touch, { once: true, passive: true })
    this.root.addEventListener('contextmenu', e => e.preventDefault())
  }
  private applySteering() { document.body.classList.toggle('sticks', this.steering === 'stick') }

  private screen(name: 'title' | 'playing' | 'paused' | 'results') {
    document.body.dataset.screen = name
    this.$('.paused').hidden = name !== 'paused'; this.$('.results').hidden = name !== 'results'
    this.$('.title').inert = name !== 'title'
  }
  title() {
    this.screen('title')
    const list = this.$('.levels')
    list.innerHTML = SHIFTS.map((s, i) => {
      const best = loadBest(s.id), free = unlocked(i)
      return `<button class="level ${s.id}" ${free ? '' : 'disabled'}><b>${s.name}</b><small>${free ? best ? `best ${clockTime(best.time)}` : `beat ${clockTime(s.par)}` : `Finish ${SHIFTS[i - 1].name} first`}</small>${free ? starRow(best?.stars ?? [false, false, false]) : `<span class="lock">${icons.lock}</span>`}</button>`
    }).join('')
    list.querySelectorAll('button').forEach((el, i) => {
      el.addEventListener('click', () => this.actions.start(i))
      if (!el.disabled) for (const type of ['pointerenter', 'focus']) el.addEventListener(type, () => this.actions.preview(i))
    })
  }
  play(shift: Shift) { this.load = ''; this.dawn = -1; this.update(shift, shift.onboard, null); this.screen('playing'); this.toast(''); if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
  pause() { this.$('.paused h2').textContent = BREAKS[document.body.dataset.mood ?? ''] ?? 'Tea break'; this.screen('paused'); this.$('.resume').focus({ preventScroll: true }) }
  results(index: number, shift: Shift, stars: boolean[], best: Best, record: boolean, onStar: (i: number) => void) {
    this.screen('results')
    const def = shift.def, next = index + 1 < SHIFTS.length, el = this.$('.results')
    el.querySelector('h2')!.textContent = stars.every(Boolean) && !shift.owed ? 'Spotless!' : 'All gone!'
    el.querySelector('.won')!.innerHTML = ['All sorted', `Under ${clockTime(def.par)}`, 'No complaints'].map((t, i) => `<li class="${stars[i] ? 'on' : ''}" style="--i:${i}"><i>${icons.star}</i>${t}</li>`).join('')
    el.querySelector('dl')!.innerHTML = [
      ['Time', `${clockTime(shift.time)}${record ? ' <mark>New best</mark>' : ''}`], ...(record || best.time === shift.time ? [] : [['Best', clockTime(best.time)]]), ['Dropped, or woken up', shift.lost],
      ...(Object.keys(BILLS) as Bill[]).filter(b => shift.hits[b]).map(b => [BILLS[b].why, `${shift.hits[b]} hit${shift.hits[b] > 1 ? 's' : ''} · ${pounds(shift.hits[b] * BILLS[b].cost)}`]),
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
    const button = el.querySelector<HTMLButtonElement>('.next')!
    button.hidden = !next
    button.innerHTML = next ? `${icons.play} ${SHIFTS[index + 1].name}` : ''
    button.onclick = () => this.actions.start(index + 1)
    stars.forEach((s, i) => { if (s) setTimeout(() => { if (document.body.dataset.screen === 'results') onStar(i) }, 350 + i * 260) })
    el.querySelector<HTMLElement>(next ? '.next' : '.restart')!.focus({ preventScroll: true })
  }
  muted(on: boolean) { const b = this.$('.mute'); b.innerHTML = on ? icons.muted : icons.sound; b.setAttribute('aria-label', on ? 'Unmute' : 'Mute') }
  toast(text: string, warn = false) {
    const el = this.$('.toast')
    clearTimeout(this.toastTimer)
    el.className = 'toast'; void el.offsetWidth
    el.textContent = text; if (!text) return
    el.classList.add('show'); el.classList.toggle('warn', warn)
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 2600)
  }
  /** Called every frame; only touches the page when something has changed. */
  update(shift: Shift, shown: number, label: { x: number; y: number; metres: number } | null) {
    const time = clockTime(shift.time)
    if (time !== this.clock) this.$('.time b').textContent = this.clock = time
    // What is on board, of each kind.
    const { stack, job, def } = shift, load = `${job}${shown}${stack.map(i => i.kind).join()}`
    if (load !== this.load) {
      this.load = load
      for (const k of KINDS) {
        const n = stack.slice(0, shown).filter(i => i.kind === k).length, el = this.$(`.kind.${k}`), b = el.querySelector('b')
        el.classList.toggle('on', n > 0); if (b) b.textContent = String(n)
      }
      this.$('.round').textContent = def.jobs.length > 1 ? `Job ${Math.min(job + 1, def.jobs.length)}/${def.jobs.length}` : ''
    }
    this.$('.card.load').classList.toggle('wobble', Math.abs(shift.sway) > 0.6)
    if (Math.floor(shift.dawn * 200) !== Math.floor(this.dawn * 200)) {
      const card = this.$('.card.dawn'), meter = card.querySelector<HTMLElement>('.meter')!, full = Math.round(shift.dawn * 100)
      if (this.dawn >= 0 && shift.dawn - this.dawn > 0.02) { card.classList.remove('loud'); void card.offsetWidth; card.classList.add('loud') }
      card.classList.toggle('up', shift.awake)
      card.querySelector('span')!.textContent = shift.awake ? 'Awake!' : shift.dawn < 0.7 ? 'Asleep' : 'Stirring'
      meter.style.setProperty('--full', `${full}%`); meter.setAttribute('aria-valuenow', String(full))
      this.dawn = shift.dawn
    }
    const bill = [shift.lost && `${shift.lost} lost`, shift.owed && `−${pounds(shift.owed)}`].filter(Boolean).join(' · ')
    if (this.$('.bill').textContent !== bill) this.$('.bill').textContent = bill
    const d = this.$('.distance')
    d.style.opacity = label ? '1' : '0'
    if (label) { d.style.translate = `calc(${label.x}px - 50%) calc(${label.y}px - 50%)`; const m = `${label.metres} m`; if (d.textContent !== m) d.textContent = m }
  }
}
