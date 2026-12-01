# Round 2 submission

- **Project** Street Voice, an Adaptive Voice AI prototype
- **Theme** Public infrastructure and civic services
- **Use case** Report a pothole in Bengaluru by speaking Kannada, English, or a mix of both.

The [Round 2 dashboard](https://hackos.scaler.com/wispr/dashboard.html) lists a 30 Nov 2026, 11:59 pm deadline. The event runs on IST. Check the signed-in dashboard for the team's current status and the submission form. The detailed Round 2 brief lists these items:

- A public GitHub repository. The entry point is `docker compose up`. `.env.example` documents the OpenAI Realtime key required for speech-to-speech. Text entry and local memory are available without a key. Publish under the team account selected for this entry.
- A public or unlisted YouTube walkthrough showing the working app, at most three minutes. Upload the walkthrough file under the team account and confirm that the link plays while signed out.
- [Pitch deck PDF](street-voice-pitch.pdf), covering the problem, solution, users and reachable market, dependencies and risks, and launch plan. The dashboard accepts PDFs up to 30 pages and 10 MB.
- An optional public live link serving the same prototype, reachable through evaluation. An owner-only preview does not qualify as a public link.

One team member submits for the team. A verified submission is final. Follow the team's arrangement for who submits. Use the actual Wispr Flow activity from your team in any build-process field.

## Walkthrough script

**0:00–0:18**. “Street Voice is a voice-first pothole reporting tool for Bengaluru. People can describe a location in Kannada, English, or a mix of both.”

**0:18–0:55**. Open the app, click the microphone, and allow access. Say “Jayanagar alli pothole ide, near the fourth block bus stop.” Point to the conversation and draft. If you use Wispr Flow, focus the text field, hold your configured Flow shortcut, dictate the same line, and send it.

**0:55–1:30**. Speak over the reply to interrupt it. Say “Actually, near the metro station. Please keep the reply short and speak slowly.” Show the changed landmark. If needed, give the preference as its own turn. Say “Reply in English” to show the language control.

**1:30–1:55**. Say “Yes” and give your name when asked. Open **View memory** and show **User 1 → Asha** in the turn journal. The prototype keeps the saved report and earlier conversation in that profile.

**1:55–2:15**. Close **View memory**, restart the mic, and say “Someone else is speaking.” Show **User 2** and the question “Who’s speaking now?” The mic streams to OpenAI Realtime. Street Voice handles profile memory, the report draft, and confirmation.
