// Keep saved question selections usable after replacing rejected sound subjects.
export const SOUND_REPLACEMENTS = Object.freeze({
  'audio-plasticbag': 'audio-walkietalkie',
  'audio-ricecooker': 'audio-fax',
  'audio-pressurecooker': 'audio-cashregister',
  'audio-camera': 'audio-firealarm',
  'audio-vibration': 'audio-telegraph',
  'audio-lock': 'audio-barcode',
  'audio-heels': 'audio-handdryer',
  'audio-box': 'audio-bugzapper',
  'audio-windchime': 'audio-chalk',
  'audio-blocks': 'audio-playingcards',
  'audio-hiccup': 'audio-iceshaver',
  'audio-umbrella': null,
  'audio-marbles': null,
  'audio-velcro': 'audio-walkietalkie',
  'audio-popcorn': 'audio-fax',
  'audio-chips': 'audio-cashregister',
  'audio-noodles': 'audio-firealarm',
  'audio-noseblow': 'audio-telegraph',
  'audio-cheetah': 'audio-chalk',
  'audio-watergun': 'audio-playingcards',
  'audio-suitcase': 'audio-iceshaver',
});

export const isRetiredSound = id => Object.hasOwn(SOUND_REPLACEMENTS, id);

export function migrateSoundSelection(ids) {
  if (ids === null) return null;
  return [...new Set(ids.map(id => isRetiredSound(id) ? SOUND_REPLACEMENTS[id] : id).filter(id => id !== null))];
}
