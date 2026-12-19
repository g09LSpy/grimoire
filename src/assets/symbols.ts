// Centred on the cartographer's mark. Use a single cell as the unit in the atlas.
const engraving = {
  mountain: '<path fill="#f3e7c9" d="M-16 11-8-4-5-1 1-13 8 0 11-3 16 11"/><path fill="#937254" d="M1-13 1-4-2 0 1-1 4 5 5 2 10 11 8 0ZM-8-4-8 3-10 9-5-1Z"/><path d="M-11 12-5-1M-6 7-3 2M0 5 2 9M12 5 14 10"/>',
  forest: '<path fill="#537255" d="M-11 12V8H-16L-13 2H-15L-10-8-5 1-7 2-4 8H-9V12ZM9 12V8H5L8 3H6L11-7 16 3H14L16 8H11V12Z"/><path fill="#31533d" d="M-1 15V10H-9L-4 2H-7L-3-5H-5L0-15 5-5H3L7 2H4L9 10H1V15Z"/><path stroke="#e2cd8f" d="M-2-4 0-8M-3 1 0-2M-4 7 0 3"/>',
  hill: '<path fill="#c6b372" d="M-15 5Q-4-16 4 1 10-7 15 6M-7 10Q1-6 9 10"/><path d="M-6-2-9 2M-3-1-5 2M-1 5-3 8M2 5 0 8"/>',
  city: '<path fill="#8f3828" d="M0-15V-6M0-15 9-13 0-10M-14-2-10-10-6-2M6-2 10-10 14-2"/><path fill="#fae5b3" d="M-14 12V-2H-6V3H-5V-6H5V3H6V-2H14V12Z"/><path fill="#563728" d="M-3 12V8A3 3 0 0 1 3 8V12ZM-10 1V5M10 1V5M0-3V0"/>',
  house: '<path fill="#b46541" d="M-11-8H11V8H-11Z"/><path fill="#783c28" d="M-11 8-7 0H7L11 8Z"/><path d="M-11-8-7 0M11-8 7 0M-4 0V5M0 0V5M4 0V5"/>',
  door: '<path fill="#dca562" d="M-13-4H13V4H-13ZM-16-6H-13V6H-16ZM13-6H16V6H13Z"/><path d="M-9 0H5M9-1V1"/>',
  secret: '<path fill="#fae5b3" d="M-16 0H-9A9 9 0 1 1 9 0H16M9 0A9 9 0 0 1-9 0"/><path stroke="#982f1e" stroke-width="2.4" d="M3-4C-4-9-6-1 0 0S4 8-3 4"/>',
  stairs: '<path fill="#f3e7c9" d="M-13-13H13V13H-13Z"/><path d="M-13-8H13M-11-3H11M-9 2H9M-7 7H7"/>',
  trap: '<path fill="#a63726" d="M0-14 15 11H-15Z"/><path stroke="#fff1cd" stroke-width="3" d="M0-5V2M0 6V7"/>',
  light: '<circle r="7" fill="#ffca4b"/><path d="M0-15V-11M0 11V15M-15 0H-11M11 0H15M8 8 11 11M-8-8-11-11M8-8 11-11M-8 8-11 11"/>',
  pin: '<path fill="#922e23" d="M0 15C-1 9-10 3-10-5A10 10 0 1 1 10-5C10 3 1 9 0 15Z"/><circle cy="-5" r="4.3" fill="#ffe2a1"/>',
  token: '<circle r="14" fill="#214f53"/><circle r="11" stroke="#deb976"/><path fill="#f8dfa7" d="M0-9 2-2 8 0 2 2 0 9-2 2-8 0-2-2Z"/>',
  party: '<path fill="#a43123" d="M-8-13Q-3-16 4-13T15-13L12-7 15 0Q11 3 4 0T-8 0Z"/><path stroke="#fbe39a" d="M-1-10 3-6-1-3-4-7Z"/><path stroke-width="3" d="M-9-14V14M-14 14H-4"/>'
}
export function symbol(kind:string):string {
  return Object.hasOwn(engraving,kind)
    ? `<g transform="scale(.03125)" stroke="#38291e" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${engraving[kind as keyof typeof engraving]}</g>`
    : ''
}
