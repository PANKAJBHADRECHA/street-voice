# Street Voice

Street Voice is a Kannada–English pothole-reporting prototype for Bengaluru. It applies the Adaptive Voice AI idea to the Build for Bharat Round 2 theme **Public infrastructure and civic services**. It asks for the missing location, reads the draft back, and saves a demo reference only after confirmation. Demo reports stay in the current browser.

## Start the app

From this folder, with Docker Desktop running:

```sh
docker compose up -d --build --wait
```

Open [http://localhost:3000](http://localhost:3000) in Chrome. Docker starts without a `.env` file or API keys. Use `docker compose down` to stop it. If another app is already using port 3000, run `PORT=3100 docker compose up -d --build --wait` and open port 3100.

Use the mic icon to start a voice session and allow microphone access. The mic reopens after each spoken reply until you stop the session, save a report, or a voice error occurs. To interrupt playback, tap the mic and speak the correction. Chrome's speech service and your device's installed voices determine which locales work. For a Kannada-first conversation, choose **ಕನ್ನಡ / Kannada** before starting the mic.

## Use Wispr Flow

1. Confirm Wispr Flow is running. In Flow's settings, check the dictation shortcut. If it keeps choosing another language, select Kannada as the only dictation language for the test.
2. Click **Dictate with Wispr Flow** below the reply field. It stops the website mic and places the cursor in the field. Hold your Flow shortcut (usually **Fn**), speak, and release it to insert the text.
3. Check the transcript and press **Enter**. The same report flow answers aloud and on screen.
4. Use Flow to dictate your own demo narration, build prompts or write-up as part of the hackathon. Describe the Flow steps your team actually used.

The **mic icon** uses browser speech recognition by default. Choose **ಕನ್ನಡ / Kannada** before tapping it for a Kannada-first browser mic turn. The **text field** accepts Kannada script and English, including dictation from Wispr Flow. Spoken replies use the device's speech synthesis. The Docker build requires neither a Wispr API key nor an LLM key. This prototype uses a focused dialogue engine for pothole reports.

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

1. Say **“My name is Asha”** or choose a name from **Profile**. The selected name identifies a profile in this browser. Use **“What is my name?”** to check which one is active.
2. Start a pothole report and say **“Please use a formal tone,”** **“Please be friendlier,”** or **“Use a firm tone.”** Tone changes the wording and carries through later turns. In **Adaptive** tone, **“I’m confused”** prompts a calmer follow-up. You can change detail, pace, and language independently.
3. Ask **“What have you recorded?”**, **“Is my report saved?”**, or **“Say that again”** at any point. Try **“Change the area”**, ask a question, then give the new area. **“Undo that”** reverses the most recent location correction.
4. Mention a different area during the report. Say **“correction”** or **“another pothole”** when asked. Try **“Tell me all the locations”** or **“Do you have the Jayanagar library?”** to recall earlier locations.
5. Refresh the page or change profiles and come back. The draft, recent 160 messages, location history, and saved reports are available in the same browser. Each named profile can remember its own preferences.

Profiles use a name you enter or say. A fresh tab starts as Guest. To open an existing profile, choose it in **Profile**. A tab remembers its selection across refreshes. Anyone using this browser can choose a local profile.

## How the conversation agent uses memory

- **Current memory** tracks the draft, mentioned locations, confirmed reports, self-declared role and name, preferences, and latest decision. Say **“I am a cyclist”** and then **“What do you remember about me?”** to test a declared role.
- **Turn journal** records timestamps, questions, replies, short decision summaries, before-and-after values, and links to relevant turns. **View memory** opens both layers. **Source turn** jumps to the evidence. The full journal is stored locally in IndexedDB, with 120 recent turns in the browser snapshot as a fallback.
- Before a turn, the agent reads the selected profile's latest snapshot. It chooses a reply or action, checks the draft against the location the user actually reviewed, then records the outcome. If another tab changes a draft, the user must review it again before saving. The confirmed report and current snapshot commit together.

### Speaker identification

The installed Whisper model provides transcription. It does not verify who's speaking. The current demo uses declared names and deliberate profile selection. For an authenticated shared deployment, bind profile access to an account with a passkey and enforce it server-side. An optional on-device speaker model such as ECAPA-TDNN could suggest an enrolled profile after opt-in. Measure false matches and misses on Kannada, English, mixed speech, short clips, noise, and playback before considering that feature. Use the profile picker when a suggestion is uncertain. See the [Whisper model card](https://github.com/openai/whisper/blob/main/model-card.md), [SpeechBrain speaker-verification model card](https://huggingface.co/speechbrain/spkrec-ecapa-voxceleb), and [NIST authentication guidance](https://pages.nist.gov/800-63-4/sp800-63b.html).

Run `npm test` for dialogue regressions, memory provenance, stale confirmations, malformed storage, and concurrent profile simulations. The browser checks use test profiles and demo reports.

## Enable automatic mic language detection on your Mac

Install the two command-line dependencies with Homebrew if needed:

```sh
brew install ffmpeg whisper.cpp
```

The offline ZIP includes the [multilingual Whisper Turbo model](https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin) at `.models/ggml-large-v3-turbo-q5_0.bin`. For a fresh Git checkout, download it to that path or use `WHISPER_MODEL` to point to an existing copy.

Stop the running server, then run `npm run dev` and open [http://127.0.0.1:3000](http://127.0.0.1:3000). Development mode reloads the server when its code changes. Check for **Local Whisper** under the mic. In **Auto**, tap the green mic, speak, and pause. Whisper detects the language and the app submits the transcript automatically. Tap the mic again while recording to finish early. The report conversation supports Kannada and English. If auto-detection struggles with a short utterance, choose its language from the dropdown.

Local Whisper runs on this Mac and removes temporary audio files after processing. Without the local setup, the green mic uses the browser recognizer, which listens in one locale at a time.

## Verify the build

```sh
npm test
curl -fsS http://localhost:3000/healthz
```

The application displays measured audio-to-reply timing when available. Current tests cover transcript handling and local prototype behaviour. Pilot targets in the deck are goals for future testing with real speakers.

See [Round 2 submission notes](submission/ROUND-2.md) for the deck, walkthrough, and checklist.
