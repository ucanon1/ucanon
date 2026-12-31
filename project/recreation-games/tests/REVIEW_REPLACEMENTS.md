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

## Next replacement: eight rejected sounds

The next live checklist had 48 approved and 8 rejected. Barcode, handdryer and
bugzapper are now approved and unchanged. Removed velcro, popcorn, chips, noodles,
noseblow, cheetah, watergun and suitcase from the catalog and deleted their MP3s.

Generated eight new Sound recordings: walkietalkie, fax, cashregister, firealarm,
telegraph, chalk, playingcards and iceshaver. Every generation completed; original
WAV and continuation files were saved outside the repository. All final MP3s
decode to 7 seconds; true peaks range from -12.75 to -2.60 dBTP. All other 289
audio files retain their previous hashes. The catalog still has 297 questions.

Semantic screening ranked six intended descriptions first and fax/telegraph
second to walkietalkie. This is a limited automated check, not direct listening
approval. All eight new sounds remain pending user review.

Core tests: 14 passed. Browser checks: all eight reach the playing state; stop
and switching work; a checkbox survives reload; bulk checking reaches 56/56,
and unchecking just the eight restores 48/56. Approved and new filters contain
48 and 8 cards respectively, with no browser errors. The new review-round
marker preserves subsequent edits after the initial checklist migration.

## Refresh: walkie-talkie and telegraph

Read the live user checklist: 54 approved and only walkietalkie/telegraph pending.
Kept their question IDs/answers and regenerated both recordings with Sound.
Walkie-talkie now mixes separately generated squelch effects with dry Korean
check-in speech using the previously approved saved fictional voice. The speech
was band-limited to 400–2800 Hz and the effects ducked during the spoken lines.
Telegraph uses separated short and long keyed tones without the previous radio
noise brief. Original WAVs and their continuation files are saved privately.

Final exports: walkietalkie 8 seconds, -20.28 LUFS / -4.60 dBTP; telegraph 7
seconds, -21.44 LUFS / -17.43 dBTP. Both decode successfully; envelope checks
confirm separated telegraph pulses and speech/activity with gaps in the mix.
No direct listening or transcript-verification approval is claimed. The other
295 MP3 hashes are unchanged. Both assets have a new cache version.

Core tests: 14 passed. Browser playback works for both, an individual check
persists after reload, bulk check reaches 56/56, and bulk uncheck of only the
displayed two returns 54/56. Filters show 54 approved and 2 revised; no errors.
