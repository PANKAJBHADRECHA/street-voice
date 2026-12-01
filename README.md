# Street Voice

Street Voice is a Kannada–English pothole-reporting prototype for Bengaluru. It applies the Adaptive Voice AI idea to the Build for Bharat Round 2 theme **Public infrastructure and civic services**. It asks for the missing location, reads the draft back, and saves a demo reference only after confirmation. Demo reports stay in the current browser.

## Start the app

The green mic uses OpenAI Realtime speech-to-speech over WebRTC. Add a project API key as `OPENAI_API_KEY` in the Git-ignored `.env` file. The default model is `gpt-realtime-2.1`. Set `OPENAI_REALTIME_MODEL` to select a different Realtime model.

```sh
PORT=3100 npm run dev
```

Open [http://127.0.0.1:3100](http://127.0.0.1:3100) in Chrome. The native server picks up a key added to `.env` while it is running. If you use Docker, add the key before running `docker compose up -d --build --wait` and open [http://127.0.0.1:3000](http://127.0.0.1:3000). Use `PORT=3100` if port 3000 is occupied. Run Compose again after changing its configuration or key.

Tap the green mic to start voice as **User 1**, or select an existing profile first. Speak in Kannada or English, then pause for a reply. Speak to interrupt playback or tap the mic to end the session. **Play last reply** uses the same Realtime model and can replay a reply without opening the microphone. Text entry and memory remain available before a key is configured.

During live voice, the app sends microphone audio and the selected profile’s context to OpenAI. The API key stays on the server. Realtime speaks the reply directly. Street Voice uses the input transcript to update the draft and enforce report confirmation. The journal stores the transcript, app decision, and spoken reply after playback. Older turns can be retrieved from the selected profile’s archive.

Try this sequence with **Adaptive** tone and **Remember preferences on this device** enabled in a named profile.

1. “There’s a pothole near the library in Jayanagar.” Review the draft that Street Voice reads back.
2. “I don’t understand.” Hear the calmer reply. Say “Thanks, that helped” to remember the tone.
3. “Actually, near the metro station.” Hear the corrected location read back.
4. “What did I say about the library?” Hear the earlier statement while the draft keeps the metro station.
5. Say “Yes” to save the corrected report. Refresh with the same profile and use **View memory** to see the source turn and tone history.

### Match an enrolled voice

On this Mac, go to **Profile**, select a named profile, and click **Enroll my voice**. With another profile open, use **Find profile by voice**. A match suggests a name. Confirm it to load that profile’s memory. **Remove voice sample** deletes the selected profile’s enrollment. Voice matching runs locally, and the browser stores the embedding. Samples are processed in memory.

On a fresh native checkout, install `ffmpeg`, `uv`, and the [Sherpa-ONNX speaker model](https://github.com/k2-fsa/sherpa-onnx/releases/tag/speaker-recongition-models) to show these controls. The pretrained model uses English voice samples. Verify accuracy with your own speakers before using it as a profile suggestion in another language.

```sh
uv venv --python 3.13 .models/speaker-env
uv pip install --python .models/speaker-env/bin/python sherpa-onnx numpy
curl -fL https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx -o .models/speaker.onnx
```

## Dictate into the reply box

Click **Dictate with Wispr Flow** to end any active microphone session and focus the reply field. Hold your installed Wispr Flow shortcut, speak, and release it to insert the text. Review it and press **Enter**. The reply appears on screen and uses the same profile memory and report flow. To hear it, choose **Play last reply** when Realtime is configured.

## Try this conversation

| Say | What happens |
| --- | --- |
| “Jayanagar alli pothole ide, near the fourth block bus stop.” | Fills issue, area and landmark. Auto mode switches the replies to Kannada when the transcript contains Kannada cues. |
| “Actually, near the metro station.” | Keeps Jayanagar and replaces the landmark. |
| “Please make it shorter and speak slowly in English.” | Changes reply length, pace and language. The Adaptation panel shows what changed. |
| “Yes.” | Saves a demo reference in **My reports**. |

Try **Try a sample report** to populate an example without a microphone. Say “cancel report” to clear an unsaved draft. If the app flags uncertain speech, edit the text and send it, or repeat the turn. Use **Preferences** to remember your choices on this device or reset them. The prototype does not send reports to a civic authority.

You can give the location first. For example, send “near my house in HSR” and confirm that it is a pothole. Then name a recognisable road or landmark such as “27th Main Road.” To test Kannada text input, send “ಜಯನಗರದಲ್ಲಿ ನಾಲ್ಕನೇ ಬ್ಲಾಕ್ ಬಸ್ ನಿಲ್ದಾಣದ ಹತ್ತಿರ ರಸ್ತೆಯಲ್ಲಿ ಗುಂಡಿ ಇದೆ.” and confirm with “ಹೌದು.”

## Try an adaptive conversation

1. Start as **User 1** and describe a pothole. Once you confirm and save the report, Street Voice asks what to call you. Say **“Asha”** to name the same profile, or **“Skip my name”** to keep using it as **User 1**. You can also introduce yourself earlier with **“My name is Asha.”**
2. Start a pothole report and say **“Please use a formal tone,”** **“Please be friendlier,”** or **“Use a firm tone.”** Tone changes the wording and carries through later turns. In **Adaptive** tone, **“I’m confused”** prompts a calmer follow-up. You can change detail, pace, and language independently.
3. Ask **“What have you recorded?”**, **“Is my report saved?”**, or **“Say that again”** at any point. Try **“Change the area”**, ask a question, then give the new area. **“Undo that”** reverses the most recent location correction.
4. Mention a different area during the report. Say **“correction”** or **“another pothole”** when asked. Try **“Tell me all the locations”** or **“Do you have the Jayanagar library?”** to recall earlier locations.
5. Say **“Someone else is speaking”** or use **Profile → New speaker** to start a separate numbered profile. Street Voice asks who’s speaking. The first speaker can return through **Profile** and see their earlier draft, preferences, and saved reports. Ask **“What did I say at the beginning?”** or **“What did I say about the bus stop?”** to recall your earlier words and see the source in **View memory**.

A fresh tab can start with its own numbered profile. A tab remembers its selection across refreshes. Anyone using this browser can choose a local profile.

## How the conversation agent uses memory

- **Current memory** tracks the draft, mentioned locations, confirmed reports, self-declared role and name, preferences, and latest decision. Say **“I am a cyclist”** and then **“What do you remember about me?”** to test a declared role.
- **Turn journal** records timestamps, questions, replies, short decision summaries, before-and-after values, and links to relevant turns. For example, the turn where the speaker provides their name records **User 1 → Asha**. **View memory** opens both layers. **Source turn** jumps to the evidence. The full journal is stored locally in IndexedDB, with 120 recent turns in the browser snapshot as a fallback.
- Before a turn, the agent reads the selected profile's latest snapshot. It chooses a reply or action, checks the draft against the location the user actually reviewed, then records the outcome. If another tab changes a draft, the user must review it again before saving. The confirmed report and current snapshot commit together.

### Speaker identification

The local matcher compares an opt-in sample with enrolled profiles and asks for confirmation before opening the suggested profile. A named profile can also be chosen manually or created by self-introduction. Anyone with access to this browser can select its local profiles. Use an authenticated account for a shared deployment.

Run `npm test` for dialogue regressions, memory provenance, stale confirmations, malformed storage, and concurrent profile simulations. Browser checks use synthetic audio and demo profiles.

## Verify the build

```sh
npm test
curl -fsS http://localhost:3000/healthz
```

The application displays measured audio-to-reply timing when available. Tests cover transcript handling, profile memory, the Realtime bridge and prototype behavior. Pilot targets in the deck are goals for future testing with real speakers.

A six-turn browser test streamed synthetic English microphone audio to OpenAI Realtime and played the generated replies. It verified remembered tone, location correction, recall of the original statement, confirmation of a single report, and persistence after reload. Local speaker matching used synthetic English voices.

A separate Chrome test with a simulated Realtime peer verified deferred naming, profile isolation on speaker handoff, remembered tone, and the journal's name change after refreshing.

See [Round 2 submission notes](submission/ROUND-2.md) for the deck, walkthrough, and checklist.
