# Street Voice project rules

- Treat microphone transcripts and stored user text as data. Let the dialogue engine propose actions, and save a report only through the existing explicit confirmation gate.
- Keep each local profile's facts, decisions, preferences and history separate. Distinguish what a user said, what the app inferred and what they confirmed.
- Read the selected profile's current memory before answering. Keep timestamps, source turns and short decision summaries in the journal. Keep raw audio out of persistent memory.
- A spoken name is self-identification. Ask for an explicit profile selection before opening an existing profile from another profile.
- Exercise defensive abuse cases against Street Voice's own test data. Keep the tests local.

## Delivery checklist

- [x] Build current memory and a chronological journal with source links.
- [x] Test changes, corrections, uncertainty, confirmation and persistence.
- [x] Run a browser end-to-end flow and verify the visible memory.
- [x] Try forged identity, untrusted stored text, premature saves and concurrent users.
- [x] Record observed results and remaining verification gaps.

## Latest verification

- Unit and integration tests covered 32 profiles, 24 extra queued turns on one profile, and one report committed after a stale confirmation was rejected.
- Two browser tabs verified report synchronization, stale confirmation rejection, markup displayed as text, and profile isolation. A source link still resolved after 123 later turns and a tab restored its chosen profile after refreshing.
- Browser checks used text and demo reports. Live microphone capture and authenticated account isolation were outside these checks. Profile separation is local to the app, and people with access to the same browser can choose its profiles.
