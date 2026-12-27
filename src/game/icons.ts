import { ArrowDown02Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowUp02Icon, HandIcon, PauseIcon, PlayIcon, RefreshIcon, VolumeHighIcon, VolumeMute02Icon } from '@hugeicons/core-free-icons'

type Icon = readonly (readonly [string, { readonly [key: string]: string | number }])[]
/** Hugeicons are `[tag, attributes][]` trees: render one to an inline SVG string that inherits `currentColor` and the font size. */
const svg = (icon: Icon) =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" aria-hidden="true" focusable="false">${icon
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${v}"`).join(' ')}/>`)
    .join('')}</svg>`

export const icons = {
  pause: svg(PauseIcon), play: svg(PlayIcon), sound: svg(VolumeHighIcon), muted: svg(VolumeMute02Icon), reset: svg(RefreshIcon),
  left: svg(ArrowLeft01Icon), right: svg(ArrowRight01Icon), up: svg(ArrowUp02Icon), down: svg(ArrowDown02Icon), handbrake: svg(HandIcon),
  star: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.5l-5.8 3.1 1.1-6.4-4.7-4.6 6.5-.9z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="4" y="10.5" width="16" height="11" rx="2" fill="currentColor"/></svg>',
  // What is on board, in the colours of its crates, and how awake everybody is.
  paper: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="#f6f1e4" d="M4 3h7v8H4zM13 1.500h7V11h-7z"/><path fill="#8d8a86" d="M5.500 5h4v1.200h-4zM14.500 4h4v1.200h-4zM5.500 7.500h4v1.200h-4zM14.500 6.500h4v1.200h-4z"/><path fill="#3b82d6" d="M1.500 9.500h21L20.500 22h-17z"/><path fill="#26272d" opacity=".35" d="M8.500 13h7v2.500h-7z"/></svg>',
  glass: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="#7fc79a" d="M6 1h2.500v3.500L10 7v5H4.500V7L6 4.500z"/><path fill="#c98a4c" d="M15.500 1H18v3.500L19.500 7v5H14V7l1.500-2.500z"/><path fill="#37a058" d="M1.500 9.500h21L20.500 22h-17z"/><path fill="#26272d" opacity=".35" d="M8.500 13h7v2.500h-7z"/></svg>',
  tins: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="#df3b30" d="M4 4h7v8H4z"/><path fill="#4fb0c9" d="M13 3h7v9h-7z"/><path fill="#dfe4ea" d="M3.500 3h8v2h-8zM12.500 2h8v2h-8z"/><path fill="#f2b632" d="M1.500 9.500h21L20.500 22h-17z"/><path fill="#26272d" opacity=".35" d="M8.500 13h7v2.500h-7z"/></svg>',
  bear: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><circle cx="5.500" cy="6" r="3.800" fill="#b9773c"/><circle cx="18.500" cy="6" r="3.800" fill="#b9773c"/><circle cx="12" cy="13" r="9.500" fill="#b9773c"/><ellipse cx="12" cy="16.500" rx="4.800" ry="3.800" fill="#eac48e"/><path fill="#26272d" d="M10 14.200h4L12 16.600z"/><circle cx="8.300" cy="11" r="1.300" fill="#26272d"/><circle cx="15.700" cy="11" r="1.300" fill="#26272d"/></svg>',
  dawn: '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" d="M5 17a7 7 0 0 1 14 0zM1 18.600h22v2.400H1z"/><path stroke="currentColor" stroke-width="2.400" stroke-linecap="round" d="M12 3v3.200M3.600 7.400l2.300 2.200M20.400 7.400l-2.300 2.200"/></svg>',
}
