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

1. Confirm Wispr Flow is running. Open its settings to confirm your configured dictation shortcut and language selection.
2. Click **Type or dictate a reply**. Hold your Flow shortcut, speak, then release it to insert the text.
3. Check the transcript and press **Enter**. The same report flow answers aloud and on screen.
4. Use Flow to dictate your own demo narration, build prompts or write-up as part of the hackathon. Describe the Flow steps your team actually used.

The **mic icon** uses browser speech recognition by default. The **text field** accepts dictation from the installed Wispr Flow desktop app. Spoken replies use the device's speech synthesis. The Docker build requires neither a Wispr API key nor an LLM key. This prototype uses a focused dialogue engine for pothole reports.

## Try this conversation

| Say | What happens |
| --- | --- |
| “Jayanagar alli pothole ide, near the fourth block bus stop.” | Fills issue, area and landmark. Auto mode switches the replies to Kannada when the transcript contains Kannada cues. |
| “Actually, near the metro station.” | Keeps Jayanagar and replaces the landmark. |
| “Please make it shorter and speak slowly in English.” | Changes reply length, pace and language. The Adaptation panel shows what changed. |
| “Yes.” | Saves a demo reference in **My reports**. |

Try **Try a sample report** to populate an example without a microphone. Say “cancel report” to clear an unsaved draft. If the app flags uncertain speech, edit the text and send it, or repeat the turn. Use **Preferences** to remember your choices on this device or reset them. The prototype does not send reports to a civic authority.

## Optional local speech recognition on this Mac

The local setup uses the existing `ffmpeg` and `whisper-cli` commands. The multilingual model is downloaded into `.models/` on this Mac. It is excluded from Git. In the repo folder:

```sh
WHISPER_MODEL="$PWD/.models/ggml-large-v3-turbo-q5_0.bin" PORT=3002 npm start
```

Open [http://localhost:3002](http://localhost:3002). The footer under the mic will show local Whisper recognition. This path uses a short silence to finish each recorded turn and enables the browser's microphone noise suppression. Whisper runs on this Mac and temporary audio files are removed after transcription. For a fresh checkout, download the [multilingual Whisper Turbo model](https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin) into `.models/ggml-large-v3-turbo-q5_0.bin` and install `ffmpeg` and `whisper-cpp` if needed. `npm start` also works without the model for the normal browser voice path. The [whisper.cpp project](https://github.com/ggml-org/whisper.cpp) documents supported platforms and model sizes.

## Verify the build

```sh
npm test
curl -fsS http://localhost:3000/healthz
```

The application displays measured audio-to-reply timing when available. Current tests cover transcript handling and local prototype behaviour. Pilot targets in the deck are goals for future testing with real speakers.

See [Round 2 submission notes](submission/ROUND-2.md) for the deck, walkthrough, and checklist.
