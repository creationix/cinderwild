import { held } from '../libs/launchers.js'

// Shared silhouettes for the pack and hotbar.
const shaft = '<path stroke="#63351d" stroke-width="5" d="M4 28L23 9"/><path stroke="#dd9453" stroke-width="2" d="M3 27L22 8"/>'
const shapes = {
  cord:'<path d="M25 26C5 29 1 16 9 8S29 9 24 17S10 20 14 14" fill="none" stroke="#ffce76" stroke-width="5"/>',
  handle:shaft+'<path fill="#83cdb8" d="M6 19L13 26L9 30L2 23Z"/>',
  coil:'<path fill="#64eaff" d="M16 1L25 10V22L16 31L7 22V10Z"/><path stroke="#fd9e55" stroke-width="4" d="M3 12L29 7M3 19L29 14M3 26L29 21"/>',
  shield: '<path d="M3 3H29V19L16 31L3 19Z"/><path fill="#3d6cac" d="M7 7H25V17L16 26L7 17Z"/><path fill="#70fff2" d="M16 8L22 15L16 22L10 15Z"/>',
  magnet: '<path fill="#ff6254" d="M3 4H12V19H20V4H29V24L23 30H9L3 24Z"/><path d="M3 4H12V12H3ZM20 4H29V12H20Z"/>',
  bucket: '<path d="M3 8H29L26 29H6Z"/><path fill="#4d7898" d="M5 10H27L23 16H9Z"/><path fill="none" stroke="#fff" stroke-width="2" d="M5 10L10 3H22L27 10"/>',
  tnt: '<path fill="#f65331" d="M2 6H30V30H2Z"/><path fill="#fff1cc" d="M2 13H30V23H2Z"/><path fill="#212333" d="M5 15H11V17H9V21H7V17H5ZM13 15H19V21H17V17H15V21H13ZM21 15H27V17H25V21H23V17H21Z"/>',
  pick: shaft + '<path d="M5 4H18V7H23V11H27V16H30V28H26V21H23V16H19V12H14V9H5Z"/>',
  axe: shaft + '<path d="M9 3H23V7H27V12H30V22H24V19H19V14H14V9H9Z"/>',
  shovel: shaft + '<path d="M15 11L23 3H30V11L22 19H17L15 17Z"/><path fill="none" stroke-width="3" d="M2 25L7 30L12 25L7 20Z"/>',
  sword: shaft + '<path d="M9 18L25 2H30V7L14 23Z"/><path fill="#ffc359" d="M5 16L8 13L19 24L16 27Z"/>',
  shears: '<path d="M10 21L17 8L28 2L20 15L14 23ZM11 3L18 12L22 23L17 24L10 12Z"/><path stroke="#f04e39" stroke-width="4" fill="none" d="M3 21H11V29H3ZM17 21H25V29H17Z"/>',
  bow: '<path fill="none" stroke="#b16936" stroke-width="4" d="M9 3C25 5 27 15 27 27"/><path fill="none" stroke="#fff3d4" stroke-width="1.5" d="M9 3L27 27"/><path stroke="#e8d6ae" stroke-width="2.5" d="M5 28L25 8"/><path d="M29 3L21 6L26 11Z"/>',
  crossbow: '<path stroke="#63351d" stroke-width="5" d="M4 29L22 11"/><path fill="none" stroke="#304861" stroke-width="4" d="M9 6C19 5 27 13 27 23"/><path fill="#ff8a1e" stroke="#8a2e0c" d="M31 1L20 6L26 12Z"/><path fill="#ffe36b" stroke="none" d="M28 4L23 7L26 9Z"/>',
  cannon: '<path fill="#3b4350" d="M7 25L2 20L20 3L29 12L12 29Z"/><path fill="#9aa4b0" d="M18 5L27 14L30 11L21 2Z"/><path fill="#b16936" d="M6 20L12 26L7 31L1 25Z"/>',
  rocket: '<path fill="#e7473c" d="M8 28L4 24L20 7L25 12Z"/><path fill="#ffd75a" d="M29 3L19 7L25 13Z"/><path fill="#35414f" d="M4 19L12 20L12 28L4 29Z"/><path fill="#ffb12e" stroke="none" d="M1 31L8 27L5 24Z"/>',
  mortar: '<path fill="#6b4a31" d="M8 28L4 14L22 6L28 21Z"/><path fill="#15202b" d="M21 6L29 21L31 17L25 4Z"/><circle cx="27" cy="7" r="4" fill="#5f9140"/>',
  drill: '<path fill="#ffbc4b" d="M3 22L15 10L22 17L10 29Z"/><path d="M15 9L31 1L23 17Z"/><path fill="none" stroke="#78b0c9" stroke-width="2" d="M18 8L24 14M22 6L26 10"/><path fill="#b16936" d="M4 22L9 27L6 31L1 26Z"/>',
  hand: '<path fill="#995733" d="M3 13L15 3L28 11V22L16 30L3 23Z"/><path fill="#ffc684" d="M3 13L15 3L28 11L16 20Z"/><path fill="#dd8c57" d="M3 13L16 20V30L3 23Z"/><path fill="#3193ab" d="M3 20L16 27L28 19V25L16 32L3 25Z"/>'
}
// Every wand and staff shares one drawing in its own colors.
const tint = n => '#'+n.toString(16).padStart(6,'0')
function wand ({color,core}) {
  return shaft+'<path fill="#ffbc4b" d="M17 10L22 15L19 18L14 13Z"/><path fill="'+tint(color)+'" d="M23 1L31 9L25 16L16 7Z"/><path stroke="none" fill="'+tint(core)+'" d="M23 5L27 9L24 12L20 8Z"/><path stroke="'+tint(core)+'" stroke-width="2" d="M7 6V12M4 9H10"/>'
}
export function toolArt (id = 'hand') {
  return '<svg aria-hidden="true" viewBox="0 0 32 32" stroke="#253748" fill="#b0e3ed" stroke-linejoin="round">' + (shapes[id] || wand(held(id))) + '</svg>'
}
