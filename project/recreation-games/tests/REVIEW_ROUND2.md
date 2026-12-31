# Sound review round 2 and live play check

## Audio

Replaced exactly the 26 sounds marked unapproved by the user: scooter, radio,
fan, sandpaper, plasticbag, parrot, grasshopper, ricecooker, pressurecooker,
fryingpan, pot, gasstove, camera, vibration, lock, heels, pencil, box,
bubblewrap, umbrella, windchime, pen, blocks, rattle, hiccup, marbles.

Original sound effects generated with Sound. Preserved source WAVs and matching
continuation files outside the repository. MP3 exports are seven seconds,
normalized with additional peak limiting on quiet clips. Decoding, duration,
integrated levels and true peaks checked. All other audio files retain their
previous hashes. Direct listening was unavailable in this environment; these
26 replacements remain pending user review rather than marked approved.

The review page migrates the submitted results once: 32 approved, 26 pending.
It opens on the revised-sounds filter, distinguishes revisions, and exports
the revised status alongside approval. Existing bulk controls remain available.

## Live play

Used an isolated localhost host with a new Firebase room, a separate remote
controller page, a participant page and an audience window opened mid-game.
Verified pairing, registration, overlap start, first buzzer across screens,
image hide, reveal, scoring, undo, next round, piece reveal, timer start/pause,
game mode changes and host/controller reload recovery.

Found and corrected:

- Localhost share URLs retained port 8765 when switching to the public host;
  both participant and remote links now clear the port, including IPv6 loopback.
- The participant's previous successful buzz notice remained after advancing
  the round; each new round now resets that message.
- The paired remote retained its large introductory block; connected layout
  now hides the introduction and reduces redundant spacing above the controls.

Core and remote recovery tests passed. This is browser-based integration
testing, not a physical multi-phone or mobile-network latency test.
