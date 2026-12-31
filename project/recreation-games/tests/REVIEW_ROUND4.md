# Sound review round 4 — new recordings

Read the user's live Chrome checklist before editing: 42 approved and 16 pending.
Grasshopper is newly approved and is unchanged. The 16 pending items are scooter,
radio, fan, plastic bag, rice cooker, pressure cooker, camera, vibration, lock,
heels, box, umbrella, wind chime, blocks, hiccup and marbles.

Generated a new seven-second Sound recording for every pending item without
reusing earlier audio or continuation inputs. Preserved original WAV and matching
continuation files outside the repository. Only level normalization, peak limiting,
edge fades and MP3 encoding were applied to the new recordings. Wind chime needed
substantial gain because its generated source was very quiet; normalized output
was -21.38 LUFS with -3.89 dBTP before final export.

Decoding, duration and true-peak checks passed. All non-target audio file hashes
are unchanged. Core tests: 14 passed. No direct listening approval is claimed;
new files remain pending user review. The review page initializes 42 approved
items and displays only the 16 newly generated recordings by default.
