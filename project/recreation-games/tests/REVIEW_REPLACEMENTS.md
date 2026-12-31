# Sound question replacement

The user's live Chrome checklist contained 45 approved and 13 rejected sounds.
Removed all 13 rejected questions and their MP3s from the built-in library:
plasticbag, ricecooker, pressurecooker, camera, vibration, lock, heels, box,
umbrella, windchime, blocks, hiccup and marbles.

Added 11 different subjects generated with Sound: velcro, popcorn, chips,
noodles, noseblow, barcode, handdryer, bugzapper, cheetah, watergun and suitcase.
Shredder and billcounter requests lost their Sound connections; no completed
recording was found in history. Those requests were not repeated or substituted.
The review page explicitly reports the two incomplete recordings.

The initial cheetah recording was effectively inaudible (7 seconds of quiet
tail, RMS -82.2 dBFS). One corrected completed take replaced it. All originals
and matching continuation files are saved outside the repository. Exports use
level adjustment, normalization, short edge fades and MP3 encoding.

Validation:

- All 11 exports decode and are exactly 7 seconds; peaks are below -1.8 dBTP.
- All non-target audio file hashes are unchanged.
- Local semantic screening ranked each final recording's intended description
  first among the candidates. This does not constitute direct listening approval.
- Core tests: 14 passed; 297 unique one-word sound questions have local assets.
- Browser: all 11 play buttons reach the playing state; switching/stop work.
- Browser: one check persists across reload; bulk check/uncheck affect only the
  displayed 11; approved filter contains 45; new filter contains 11; no errors.
- Review migration starts at 45 approved / 56 available, with all 11 new sounds
  pending user review. Subsequent checklist edits remain saved.
