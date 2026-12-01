export const defaults = { language: 'auto', tone: 'auto', style: 'guided', pace: 'normal', sound: true, remember: false };

const places = new Map([
  ['Jayanagar', /jaya\s*nag(?:ar|ara)|jai[ao]\s*naga(?:r)?\b|ಜಯನಗರ/i],
  ['Indiranagar', /indira\s*nag(?:ar|ara)|ಇಂದಿರಾನಗರ/i],
  ['Koramangala', /kora\s*mangala|ಕೋರಮಂಗಲ|ಕೊರಮಂಗಲ/i],
  ['Whitefield', /white\s*field|ವೈಟ್‌?ಫೀಲ್ಡ್/i],
  ['Malleshwaram', /mall?e(?:sh|s)waram|ಮಲ್ಲೇಶ್ವರಂ/i],
  ['HSR Layout', /\bh[.\s]*s[.\s]*r(?:\s+layout)?\b|ಎಚ್[\s‌‍.-]*ಎಸ್[\s‌‍.-]*ಆರ್(?:[\s‌‍]*ಲೇಔಟ್)?/i],
  ['BTM Layout', /\bbtm(?:\s+layout)?\b|ಬಿಟಿಎಂ/i],
  ['Banashankari', /bana\s*shankari|ಬನಶಂಕರಿ/i],
  ['JP Nagar', /\b(?:jp|j p)\s*nagar|ಜೆ\s*ಪಿ\s*ನಗರ/i],
  ['Yelahanka', /yelahanka|ಯಲಹಂಕ/i],
  ['Hebbal', /hebba[lr]|ಹೆಬ್ಬಾಳ/i],
  ['Electronic City', /electronic\s*city|ಎಲೆಕ್ಟ್ರಾನಿಕ್\s*ಸಿಟಿ/i],
]);

export const transcriptionTerms = ['Bengaluru', 'pothole', ...places.keys()];

const kannada = /[\u0c80-\u0cff]|\b(?:alli|hattira|hatra|ide|illa|beda|beku|raste|gundi|maadi|maḍi|kodi|haudu|sari|hel[ui]|kannu|kannadadalli|hesaru|namma|nanna)\b/i;
const pothole = /\b(?:p[ao]t\s*h{1,2}ole?s?|gundi(?:galu)?|hole(?:s)? (?:in|on) the road)\b|\b(?:road|raste)(?:[ -]?alli)?\s+(?:hole|gundi)|ಗುಂಡಿ|ಕುಳಿ|ಪ[ಾೋ]ಟ್‌?ಹೋಲ್|ಪಾಥೋಲ್/i;
const confirmation = /^(?:(?:yes|yeah|yep|correct|confirm|that's right|that's correct|go ahead|submit|send|okay|ok|sure|haudu|sari|(?:submit|save) maadi|ಹೌದು|ಸರಿ|ಸಲ್ಲಿಸಿ|ಸಲ್ಲಿಕೆ ಮಾಡಿ|ಉಳಿಸಿ|ವರದಿ ಉಳಿಸಿ|ಸೇವ್ ಮಾಡಿ)[\s.!?,।]*)+$/iu;
const correction = /\b(?:actually|instead|i meant|make (?:it|that)|change (?:it |that )?to|correction|no[, ]|illa|alla)\b|ಅಲ್ಲ|ಬದಲಿಸಿ/i;
const negative = /^(?:no|nope|cancel|don['’]t send|illa|beda|ಬೇಡ|ಇಲ್ಲ|ರದ್ದು)\s*[.!?]*$/iu;
const locationDeclined = /^(?:(?:no[, ]+)?i (?:don['’]t want to|do not want to|would rather not|prefer not to|can['’]t|cannot|won['’]t) (?:say|share|provide|give)(?: (?:you|any|more|further|the|my|location|details?|information|address|landmark|road)){0,8}|(?:that(?:['’]s| is) )?all i (?:know|can share)|no (?:more|other|further) (?:details?|information)|ಹೆಚ್ಚಿನ ಮಾಹಿತಿ ನೀಡಲು ಸಾಧ್ಯವಿಲ್ಲ)[\s.!?,]*$/iu;
const cancel = /^(?:cancel(?: (?:the |my |this )?(?:report|draft))?|discard(?: (?:the |my |this )?(?:report|draft))?|start over|ರದ್ದು|ರದ್ದು ಮಾಡಿ|ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಿ|cancel maadi)\s*[.!?]*$/iu;
const noise = /^(?:\[noise\]|\[inaudible\]|\[unclear\]|\.{2,}|um+|uh+|hmm+)$/i;
const wait = /^(?:wait|hold on|one second|give me a (?:second|moment)|let me think|pause(?: listening)?|ondu nimisha|ಒಂದು ನಿಮಿಷ)\s*[.!?]*$/i;
const vagueLocation = /^(?:there|here|home|(?:my|our) (?:house|home|street|place)|the road|on (?:the|my) road|somewhere|nearby|bengaluru|bangalore|bangaluru|i (?:don['’]t|do not) know|not sure|what|pardon|yes|no|okay|ok|haudu|sari|illa|beku|ide|ಗೊತ್ತಿಲ್ಲ|ಅಲ್ಲಿ|ಇಲ್ಲಿ|ರಸ್ತೆ|ಬೆಂಗಳೂರು|ಹೌದು|ಸರಿ|ಇಲ್ಲ|ಬೇಡ|(?:ನನ್ನ|ನಮ್ಮ)\s+ಮನೆ(?:ಯ|ಗೆ|ಯಿಂದ)?|(?:nanna|namma) mane(?:ya)?)$/iu;
const greeting = /^(?:hi|hey|hello|good morning|good evening|namaste|namaskara|ನಮಸ್ಕಾರ|ಹಲೋ|ಹಾಯ್)[\s.!?,]*$/iu;
const thanks = /^(?:thanks|thank you|ಧನ್ಯವಾದ(?:ಗಳು)?)[\s.!?,]*$/iu;
const helpfulFeedback = /^(?:(?:thanks|thank you)[,.! ]+)?(?:that helped|i understand now|(?:that|this)(?:['’]s| is| was) (?:helpful|(?:much )?clearer)|ಈಗ ಅರ್ಥವಾಯಿತು|ಅದು ಸಹಾಯವಾಯಿತು)[\s.!?,]*$/iu;
const question = /^(?:(?:please\s+)?(?:can|could|do|does|did|have|has|is|was|will|should) (?:you|i|it|this|that|the|my)\b|(?:what|which|where|how|when|who|why)\b)|(?:ಎಲ್ಲಿ|ಹೇಗೆ|ಯಾಕೆ|ಏನು|ಎಂದರೇನು|ಯಾರು|ಏಕೆ|ಯಾವಾಗ)\s*[?.!]*$/iu;
const unsupportedIssue = /\b(?:garbage|rubbish|street\s*lights?|sewage|flooding|water leak)\b|ಕಸ|ಬೀದಿ ದೀಪ/iu;
const concern = /\b(?:i(?:['’]m| am) (?:worried|scared|frustrated|confused|upset|not sure)|i (?:don['’]t|do not) understand|this is (?:frustrating|confusing)|please be patient)\b|ನನಗೆ (?:ಭಯ|ಗೊಂದಲ)|ಚಿಂತೆ ಆಗುತ್ತಿದೆ|ಬೇಸರವಾಗಿದೆ/iu;
const recapRequest = /^(?:recap|summary|read (?:it|the draft) back|repeat (?:the |my )?draft|what (?:have you (?:noted|recorded|got)|did (?:i |you )(?:say|record|write down)|(?:do you|have we) (?:have|got) so far)|do you remember (?:the|my) (?:location|landmark|area))\b|(?:ಕರಡನ್ನು ಓದಿ|ಸಾರಾಂಶ ಹೇಳಿ|ಏನು ದಾಖಲಿಸಿದ್ದೀರಿ)/iu;
const statusRequest = /^(?:(?:is|was) (?:it|my report|the report|this report) saved|(?:did|have) (?:i|you) saved? (?:it|(?:the |my )?report)|(?:what(?:['’]s| is) (?:the )?)?report status)\b|ವರದಿ ಉಳಿದಿದೆಯೇ|ವರದಿ ಉಳಿಸಿದ್ದೀರಾ/iu;
const identityQuestion = /^(?:who am i|what(?:['’]s| ise?) my (?:name|profile)|do you remember my name|which profile (?:is active|am i using))[\s.!?]*$|^ನನ್ನ ಹೆಸರು ಏನು[\s.!?]*$/iu;
const allLocationsQuestion = /^(?:(?:please\s+)?(?:tell|show|give)\s+me\s+|(?:what (?:are|were)\s+)?)(?:all (?:of )?)?(?:the |my )?locations(?: (?:i (?:mentioned|told you)|you (?:have|recorded|saved)))?[\s.!?]*$|ಎಲ್ಲಾ ಸ್ಥಳಗಳನ್ನು ತಿಳಿಸಿ/iu;
const earlierLocationQuestion = /\b(?:earlier|previous|first|original)\b.*\b(?:location|area|landmark)\b|\b(?:location|area|landmark)\b.*\b(?:earlier|previous)\b|ಹಿಂದಿನ ಸ್ಥಳ/iu;
const locationLookupQuestion = /^(?:do you (?:still )?(?:have|remember)|did i (?:mention|tell you about)|did you (?:record|note|save))\s+/iu;
const anotherLocation = /\b(?:another|a new|second|different)\s+(?:pothole|location|report)\b|\b(?:and )?i (?:also )?told you another location\b|ಇನ್ನೊಂದು (?:ಗುಂಡಿ|ಸ್ಥಳ|ವರದಿ)/iu;
const anotherLocationAnswer = /^(?:another|new|separate)(?: (?:pothole|location|report))?[\s.!?]*$|^ಇನ್ನೊಂದು[\s.!?]*$/iu;
const correctionAnswer = /^(?:a )?(?:correction|same pothole|same report|correct the area)[\s.!?]*$|^ತಿದ್ದುಪಡಿ[\s.!?]*$/iu;
const issueYes = /^(?:yes|yeah|yep|haudu|ಹೌದು)(?=$|[\s,.!?])(?:[\s,.!?]+(?:it is|it['’]s|that['’]s|there is)\b[^!?]*)?[\s.!?]*$/iu;
const missingQuestion = /^(?:what(?:['’]s| is) (?:still )?missing|what (?:details )?(?:are|is) (?:still )?(?:missing|needed)|what (?:else )?do you (?:still )?need)[\s.!?]*$|ಇನ್ನೂ ಏನು ಬೇಕು/iu;
const previousReportQuestion = /^(?:(?:what|where) (?:was|is) my (?:last|previous|latest|most recent) report|(?:read|recap|show) (?:me )?my (?:last|previous|latest|most recent) (?:saved )?report)[\s.!?]*$|ನನ್ನ ಕೊನೆಯ ವರದಿ (?:ಏನು|ಎಲ್ಲಿ)/iu;
const reportsCountQuestion = /^how many (?:demo )?reports (?:have i (?:saved|made)|did i save|do i have)[\s.!?]*$|ನನ್ನ ಎಷ್ಟು ವರದಿಗಳು/iu;
const undo = /^(?:undo(?: (?:that|the last (?:change|correction)))?|go back to the previous (?:location|landmark|area)|ಕೊನೆಯ ಬದಲಾವಣೆಯನ್ನು ರದ್ದು ಮಾಡಿ)[\s.!?,]*$/iu;
const changeField = /^(?:(?:can|could) you\s+)?(?:please\s+)?(?:change|correct|update|edit)\s+(?:the |my )?(area|neighbou?rhood|landmark|road|street)(?:\s+(?:to|as)\s+(.+))?[\s.!?]*$|^(ಪ್ರದೇಶ|ಗುರುತಿನ ಸ್ಥಳ|ರಸ್ತೆ)(?:ವನ್ನು|ಯನ್ನು)?\s+ಬದಲಿಸಿ[\s.!?]*$/iu;
const repeatRequest = /^(?:please\s+)?(?:repeat(?: that| your (?:last )?(?:reply|answer))?|say that again|can you (?:repeat that|say that again)|ಮತ್ತೆ ಹೇಳಿ)[\s.!?]*$/iu;
const settingsOnly = /^(?:also\s+)?(?:please\s+)?(?:be |sound |speak |reply |talk |keep it |use |switch to |make (?:it|your replies) |could you |can you )|(?:ಮಾತನಾಡಿ|ಉತ್ತರಿಸಿ)/iu;
const englishTurn = /\b(?:what|which|where|when|how|why|who|can|could|please|would|road|landmark|locations?|reports?|pothole|remember|change|undo|repeat|saved|confused|wait|think)\b/iu;

const messages = {
  start: {
    en: 'Tell me where you saw a pothole in Bengaluru.',
    kn: 'ಬೆಂಗಳೂರಿನಲ್ಲಿ ರಸ್ತೆಯ ಗುಂಡಿ ಎಲ್ಲಿ ಕಂಡಿತು ಎಂದು ಹೇಳಿ.',
  },
  askArea: {
    en: 'Which area of Bengaluru is the pothole in?',
    kn: 'ಗುಂಡಿ ಬೆಂಗಳೂರಿನ ಯಾವ ಪ್ರದೇಶದಲ್ಲಿದೆ?',
  },
  askLandmark: {
    en: 'What road or landmark is the pothole near?',
    kn: 'ಗುಂಡಿ ಯಾವ ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳದ ಹತ್ತಿರ ಇದೆ?',
  },
  askIssue: {
    en: ({ area, landmark }) => `I have ${[landmark, area].filter(Boolean).join(', ')}. Is this about a pothole there?`,
    kn: ({ area, landmark }) => `${[landmark, area].filter(Boolean).join(', ')} ಎಂದು ದಾಖಲಿಸಿದ್ದೇನೆ. ಅಲ್ಲಿ ರಸ್ತೆಯಲ್ಲಿ ಗುಂಡಿ ಇದೆಯೇ?`,
  },
  locationChoice: {
    en: ({ area }, _style, { locationChoice }) => `I heard ${locationChoice.area}. Is that a correction to ${area}, or another pothole location?`,
    kn: ({ area }, _style, { locationChoice }) => `${locationChoice.area} ಎಂದು ಕೇಳಿದೆ. ಅದು ${area} ಸ್ಥಳಕ್ಕೆ ತಿದ್ದುಪಡಿಯೇ ಅಥವಾ ಇನ್ನೊಂದು ಗುಂಡಿಯ ಸ್ಥಳವೇ?`,
  },
  locationHistory: {
    en: (_draft, _style, { locations }) => locations.length ? `Locations mentioned: ${locations.map(placeLabel).join('; ')}. Confirmed reports are in My reports.` : 'You haven’t given me a location yet.',
    kn: (_draft, _style, { locations }) => locations.length ? `ತಿಳಿಸಿದ ಸ್ಥಳಗಳು: ${locations.map(placeLabel).join('; ')}. ದೃಢಪಡಿಸಿದ ವರದಿಗಳು ನನ್ನ ವರದಿಗಳಲ್ಲಿ ಇವೆ.` : 'ಇನ್ನೂ ಯಾವುದೇ ಸ್ಥಳವನ್ನು ತಿಳಿಸಿಲ್ಲ.',
  },
  earlierLocation: {
    en: (_draft, _style, { earlierLocation }) => earlierLocation ? `The earlier location I have is ${placeLabel(earlierLocation)}.` : 'I haven’t recorded an earlier location in this conversation.',
    kn: (_draft, _style, { earlierLocation }) => earlierLocation ? `ಈ ಹಿಂದೆ ದಾಖಲಿಸಿದ ಸ್ಥಳ ${placeLabel(earlierLocation)}.` : 'ಈ ಸಂಭಾಷಣೆಯಲ್ಲಿ ಹಿಂದಿನ ಸ್ಥಳವನ್ನು ದಾಖಲಿಸಿಲ್ಲ.',
  },
  locationFound: {
    en: (_draft, _style, { foundLocation }) => `Yes, I have ${placeLabel(foundLocation)}${foundLocation.id ? ` in saved report ${foundLocation.id}` : ' in this conversation'}.`,
    kn: (_draft, _style, { foundLocation }) => `ಹೌದು, ${placeLabel(foundLocation)} ${foundLocation.id ? `${foundLocation.id} ಉಳಿಸಿದ ವರದಿಯಲ್ಲಿ` : 'ಈ ಸಂಭಾಷಣೆಯಲ್ಲಿ'} ದಾಖಲಾಗಿದೆ.`,
  },
  locationMissing: {
    en: 'I don’t have that location recorded in this profile. You can ask me to list the locations I have.',
    kn: 'ಈ ಪ್ರೊಫೈಲ್‌ನಲ್ಲಿ ಆ ಸ್ಥಳ ದಾಖಲಾಗಿಲ್ಲ. ದಾಖಲಿಸಿದ ಸ್ಥಳಗಳ ಪಟ್ಟಿಯನ್ನು ಕೇಳಬಹುದು.',
  },
  similarArea: {
    en: 'Did you mean Jayanagar in Bengaluru, or a different area? I’ve kept the current draft.',
    kn: 'ಬೆಂಗಳೂರಿನ ಜಯನಗರವನ್ನು ಹೇಳುತ್ತಿದ್ದೀರಾ ಅಥವಾ ಬೇರೆ ಪ್ರದೇಶವನ್ನೇ? ಈಗಿನ ಕರಡನ್ನು ಹಾಗೆಯೇ ಇಟ್ಟಿದ್ದೇನೆ.',
  },
  savePrompt: {
    en: 'I have the pothole and its location. Say just “yes” to save the draft, or tell me what to correct.',
    kn: 'ಗುಂಡಿ ಮತ್ತು ಅದರ ಸ್ಥಳ ದಾಖಲಾಗಿದೆ. ಕರಡು ಉಳಿಸಲು “ಹೌದು” ಎಂದು ಮಾತ್ರ ಹೇಳಿ ಅಥವಾ ತಿದ್ದುಪಡಿ ತಿಳಿಸಿ.',
  },
  confirm: {
    en: ({ area, landmark }, style) => style === 'brief'
      ? `Pothole near ${landmark}, ${area}. Save it?`
      : `I have a pothole near ${landmark} in ${area}. Say “yes” to save the demo report, or tell me what to change.`,
    kn: ({ area, landmark }, style) => style === 'brief'
      ? `${area}, ${landmark} ಹತ್ತಿರ ಗುಂಡಿ. ಉಳಿಸಲೇ?`
      : `${area} ಪ್ರದೇಶದಲ್ಲಿ ${landmark} ಹತ್ತಿರ ಗುಂಡಿ ಇದೆ. ಮಾದರಿ ವರದಿಯನ್ನು ಉಳಿಸಲು “ಹೌದು” ಎಂದು ಹೇಳಿ ಅಥವಾ ಏನನ್ನು ಬದಲಿಸಬೇಕೆಂದು ತಿಳಿಸಿ.`,
  },
  saved: {
    en: 'Your demo report is saved. You can find the reference in My reports.',
    kn: 'ನಿಮ್ಮ ಮಾದರಿ ವರದಿ ಉಳಿಸಲಾಗಿದೆ. ವರದಿ ಸಂಖ್ಯೆಯನ್ನು ನನ್ನ ವರದಿಗಳಲ್ಲಿ ನೋಡಿ.',
  },
  unclear: {
    en: 'I missed part of that. Say it again or correct the transcript below.',
    kn: 'ನೀವು ಹೇಳಿದ ಸ್ವಲ್ಪ ಭಾಗ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಹೇಳಿ ಅಥವಾ ಕೆಳಗಿನ ಪಠ್ಯವನ್ನು ತಿದ್ದಿ.',
  },
  otherIssue: {
    en: 'This demo handles potholes. To start a pothole report, tell me what you saw or where it is.',
    kn: 'ಈ ಮಾದರಿಯಲ್ಲಿ ರಸ್ತೆಯ ಗುಂಡಿಗಳ ಬಗ್ಗೆ ವರದಿ ಮಾಡಬಹುದು. ಗುಂಡಿ ಎಲ್ಲಿ ಕಂಡಿತು ಎಂದು ಹೇಳಿ.',
  },
  greeting: {
    en: 'Hi! Tell me where you saw a pothole, or ask how to make a report.',
    kn: 'ನಮಸ್ಕಾರ! ಗುಂಡಿ ಎಲ್ಲಿ ಕಂಡಿತು ಎಂದು ಹೇಳಿ ಅಥವಾ ವರದಿ ಮಾಡುವುದು ಹೇಗೆ ಎಂದು ಕೇಳಿ.',
  },
  help: {
    en: 'Tell me the area and a nearby road or landmark. I’ll read the draft back for you to review before saving.',
    kn: 'ಪ್ರದೇಶ ಮತ್ತು ಹತ್ತಿರದ ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳವನ್ನು ಹೇಳಿ. ಉಳಿಸುವ ಮೊದಲು ಕರಡನ್ನು ಪರಿಶೀಲಿಸಲು ತೋರಿಸುತ್ತೇನೆ.',
  },
  definition: {
    en: 'A pothole is a hole in the road surface. If you saw one, tell me its area and a nearby landmark.',
    kn: 'ರಸ್ತೆಯ ಮೇಲ್ಮೈಯಲ್ಲಿ ಉಂಟಾಗುವ ಕುಳಿಯೇ ರಸ್ತೆಯ ಗುಂಡಿ. ಗುಂಡಿ ಕಂಡರೆ ಅದರ ಪ್ರದೇಶ ಮತ್ತು ಹತ್ತಿರದ ಗುರುತಿನ ಸ್ಥಳವನ್ನು ಹೇಳಿ.',
  },
  destination: {
    en: 'Saved demo reports appear in My reports in this browser. This demo does not send them to a civic authority.',
    kn: 'ಉಳಿಸಿದ ಮಾದರಿ ವರದಿಗಳು ಈ ಬ್ರೌಸರ್‌ನ ನನ್ನ ವರದಿಗಳಲ್ಲಿ ಕಾಣುತ್ತವೆ. ಈ ಮಾದರಿಯಿಂದ ವರದಿಗಳು ನಗರ ಪಾಲಿಕೆಗೆ ಹೋಗುವುದಿಲ್ಲ.',
  },
  question: {
    en: ({ issue }) => issue
      ? 'I can help with this pothole report, explain how saving works, or read the draft back.'
      : 'I can answer questions about how to report a pothole and where the report is saved. You can also tell me its location.',
    kn: ({ issue }) => issue
      ? 'ಈ ಗುಂಡಿಯ ವರದಿಗೆ ಸಹಾಯ ಮಾಡಬಹುದು, ವರದಿ ಹೇಗೆ ಉಳಿಯುತ್ತದೆ ಎಂದು ಹೇಳಬಹುದು ಅಥವಾ ಕರಡನ್ನು ಓದಿ ಹೇಳಬಹುದು.'
      : 'ಗುಂಡಿಯ ಬಗ್ಗೆ ಹೇಗೆ ವರದಿ ಮಾಡುವುದು ಮತ್ತು ವರದಿ ಎಲ್ಲಿ ಉಳಿಯುತ್ತದೆ ಎಂದು ಹೇಳಬಲ್ಲೆ. ಗುಂಡಿಯ ಸ್ಥಳವನ್ನೂ ತಿಳಿಸಬಹುದು.',
  },
  specificLandmark: {
    en: 'Could you name a nearby road, junction, bus stop, or public building?',
    kn: 'ಹತ್ತಿರದ ರಸ್ತೆ, ಜಂಕ್ಷನ್, ಬಸ್ ನಿಲ್ದಾಣ ಅಥವಾ ಸಾರ್ವಜನಿಕ ಕಟ್ಟಡದ ಹೆಸರನ್ನು ಹೇಳಬಹುದೇ?',
  },
  thanks: {
    en: 'You’re welcome.',
    kn: 'ಸ್ವಾಗತ.',
  },
  feedback: {
    en: 'I’m glad that helped. We can pick up where we left off.',
    kn: 'ಅದು ಸಹಾಯವಾಯಿತು ಎಂದು ಸಂತೋಷ. ನಿಲ್ಲಿಸಿದಲ್ಲಿಂದ ಮುಂದುವರಿಸೋಣ.',
  },
  nextReport: {
    en: 'This report is saved. To make another, tell me about the next pothole or select Start another report.',
    kn: 'ಈ ವರದಿ ಉಳಿಸಲಾಗಿದೆ. ಇನ್ನೊಂದು ವರದಿಗಾಗಿ ಮುಂದಿನ ಗುಂಡಿಯ ಬಗ್ಗೆ ಹೇಳಿ ಅಥವಾ ಹೊಸ ವರದಿಯನ್ನು ಪ್ರಾರಂಭಿಸಿ.',
  },
  clarifyChange: {
    en: 'Which area, road or landmark should I change?',
    kn: 'ಯಾವ ಪ್ರದೇಶ, ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳವನ್ನು ಬದಲಿಸಬೇಕು?',
  },
  cancelled: {
    en: 'I cleared the draft. Tell me about another pothole whenever you’re ready.',
    kn: 'ಕರಡನ್ನು ತೆರವುಗೊಳಿಸಲಾಗಿದೆ. ಇನ್ನೊಂದು ಗುಂಡಿಯ ಬಗ್ಗೆ ಸಿದ್ಧವಾದಾಗ ಹೇಳಿ.',
  },
  wait: {
    en: 'Take your time. Tap the mic when you’re ready to continue.',
    kn: 'ಆರಾಮವಾಗಿ. ಮುಂದುವರಿಸಲು ಸಿದ್ಧವಾದಾಗ ಮೈಕ್ ಒತ್ತಿ.',
  },
  preference: {
    en: 'I’ll use that speaking preference.',
    kn: 'ನೀವು ಹೇಳಿದ ರೀತಿಯಲ್ಲಿ ಮಾತನಾಡುತ್ತೇನೆ.',
  },
  identity: {
    en: (_draft, _style, { profileName }) => profileName ? `You’re using the ${profileName} profile.` : 'You’re using Guest. Say “my name is …” or open Profile to add a name.',
    kn: (_draft, _style, { profileName }) => profileName ? `ಸದ್ಯ ${profileName} ಪ್ರೊಫೈಲ್ ಬಳಸುತ್ತಿದ್ದೀರಿ.` : 'ಸದ್ಯ ನೀವು ಅತಿಥಿ. “ನನ್ನ ಹೆಸರು …” ಎಂದು ಹೇಳಿ ಅಥವಾ ಪ್ರೊಫೈಲ್ ತೆರೆಯಿರಿ.',
  },
  introduce: {
    en: (_draft, _style, { profileName }) => `Thanks, ${profileName}. I’ll use your profile for this conversation. You can pick up where you left off here.`,
    kn: (_draft, _style, { profileName }) => `ಧನ್ಯವಾದಗಳು, ${profileName}. ಈ ಸಂಭಾಷಣೆಗೆ ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಬಳಸುತ್ತೇನೆ. ನೀವು ನಿಲ್ಲಿಸಿದಲ್ಲಿಂದ ಮುಂದುವರಿಸಬಹುದು.`,
  },
  recap: {
    en: ({ issue, area, landmark }, style) => {
      const details = [issue, area, landmark].filter(Boolean);
      return details.length ? `${style === 'brief' ? 'So far' : 'Here’s what I have so far'}: ${details.join(', ')}.` : 'There’s no report draft yet. Tell me where you saw the pothole.';
    },
    kn: ({ issue, area, landmark }) => {
      const details = [issue && 'ರಸ್ತೆಯ ಗುಂಡಿ', area, landmark].filter(Boolean);
      return details.length ? `ಇಲ್ಲಿವರೆಗೆ ದಾಖಲಿಸಿರುವುದು: ${details.join(', ')}.` : 'ವರದಿಯ ಕರಡು ಇನ್ನೂ ಇಲ್ಲ. ಗುಂಡಿ ಎಲ್ಲಿ ಕಂಡಿತು ಎಂದು ಹೇಳಿ.';
    },
  },
  draftStatus: {
    en: 'The report is still a draft. I’ll save it after you review and confirm the location.',
    kn: 'ವರದಿ ಇನ್ನೂ ಕರಡಾಗಿದೆ. ಸ್ಥಳವನ್ನು ಪರಿಶೀಲಿಸಿ ದೃಢಪಡಿಸಿದ ನಂತರ ಉಳಿಸುತ್ತೇನೆ.',
  },
  repairStatus: {
    en: 'Street Voice saves a demo report. Repair updates come from the civic authority handling the actual complaint.',
    kn: 'ಸ್ಟ್ರೀಟ್ ವಾಯ್ಸ್ ಮಾದರಿ ವರದಿಯನ್ನು ಉಳಿಸುತ್ತದೆ. ನಿಜವಾದ ದೂರನ್ನು ನಿರ್ವಹಿಸುವ ಸ್ಥಳೀಯ ಸಂಸ್ಥೆಯಿಂದ ದುರಸ್ತಿ ಮಾಹಿತಿ ಸಿಗುತ್ತದೆ.',
  },
  whyLocation: {
    en: 'The area narrows down the location. A road or landmark helps distinguish this pothole from others nearby.',
    kn: 'ಪ್ರದೇಶದ ಹೆಸರು ಸ್ಥಳವನ್ನು ಗುರುತಿಸಲು ನೆರವಾಗುತ್ತದೆ. ಹತ್ತಿರದ ಗುಂಡಿಗಳಿಂದ ಇದನ್ನು ಪ್ರತ್ಯೇಕಿಸಲು ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳ ಸಹಾಯ ಮಾಡುತ್ತದೆ.',
  },
  lastReport: {
    en: (_draft, _style, { lastReport }) => lastReport
      ? `Your last saved demo report, ${lastReport.id}, was for a pothole near ${lastReport.landmark} in ${lastReport.area}.`
      : 'This profile has no saved demo reports yet.',
    kn: (_draft, _style, { lastReport }) => lastReport
      ? `ನಿಮ್ಮ ಕೊನೆಯ ಮಾದರಿ ವರದಿ ${lastReport.id}. ಅದರಲ್ಲಿ ${lastReport.area} ಪ್ರದೇಶದಲ್ಲಿ ${lastReport.landmark} ಹತ್ತಿರ ಗುಂಡಿ ಇದೆ ಎಂದು ದಾಖಲಿಸಲಾಗಿದೆ.`
      : 'ಈ ಪ್ರೊಫೈಲ್‌ನಲ್ಲಿ ಮಾದರಿ ವರದಿಗಳು ಇನ್ನೂ ಉಳಿದಿಲ್ಲ.',
  },
  reportCount: {
    en: (_draft, _style, { reportCount }) => `This profile has ${reportCount} saved demo ${reportCount === 1 ? 'report' : 'reports'}.`,
    kn: (_draft, _style, { reportCount }) => reportCount === 1
      ? 'ಈ ಪ್ರೊಫೈಲ್‌ನಲ್ಲಿ 1 ಮಾದರಿ ವರದಿ ಉಳಿದಿದೆ.'
      : `ಈ ಪ್ರೊಫೈಲ್‌ನಲ್ಲಿ ${reportCount} ಮಾದರಿ ವರದಿಗಳು ಉಳಿದಿವೆ.`,
  },
  changeArea: {
    en: 'Which area should I use instead?',
    kn: 'ಅದರ ಬದಲು ಯಾವ ಪ್ರದೇಶವನ್ನು ಬಳಸಲಿ?',
  },
  changeLandmark: {
    en: 'Which road or landmark should I use instead?',
    kn: 'ಅದರ ಬದಲು ಯಾವ ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳ ಬಳಸಲಿ?',
  },
  noCorrection: {
    en: 'There’s no draft location change to undo.',
    kn: 'ಕರಡಿನಲ್ಲಿ ಹಿಂದಕ್ಕೆ ಪಡೆಯಲು ಸ್ಥಳದ ಬದಲಾವಣೆ ಇಲ್ಲ.',
  },
  areaRecorded: {
    en: ({ area }) => area ? `The area in your draft is ${area}.` : 'The draft still needs an area in Bengaluru.',
    kn: ({ area }) => area ? `ನಿಮ್ಮ ಕರಡಿನಲ್ಲಿ ${area} ಪ್ರದೇಶ ಇದೆ.` : 'ಕರಡಿಗೆ ಇನ್ನೂ ಬೆಂಗಳೂರಿನ ಪ್ರದೇಶದ ಹೆಸರು ಬೇಕು.',
  },
  landmarkRecorded: {
    en: ({ landmark }) => landmark ? `The road or landmark in your draft is ${landmark}.` : 'The draft still needs a road or landmark.',
    kn: ({ landmark }) => landmark ? `ನಿಮ್ಮ ಕರಡಿನಲ್ಲಿ ${landmark} ಗುರುತಿನ ಸ್ಥಳ ಎಂದು ದಾಖಲಿಸಲಾಗಿದೆ.` : 'ಕರಡಿಗೆ ಇನ್ನೂ ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳ ಬೇಕು.',
  },
};

const toneMessages = {
  friendly: {
    start: { en: 'Hi! Where did you spot the pothole?', kn: 'ನಮಸ್ಕಾರ! ಗುಂಡಿ ಎಲ್ಲಿ ಕಂಡಿತು?' },
    askArea: { en: 'Got it. Which part of Bengaluru was that in?', kn: 'ಸರಿ. ಅದು ಬೆಂಗಳೂರಿನ ಯಾವ ಭಾಗದಲ್ಲಿದೆ?' },
    askLandmark: { en: 'Got the area. What’s a road or landmark nearby?', kn: 'ಪ್ರದೇಶ ಸಿಕ್ಕಿತು. ಹತ್ತಿರ ಯಾವ ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳ ಇದೆ?' },
    help: { en: 'Tell me the area and a road or landmark nearby. We’ll check it together before saving.', kn: 'ಪ್ರದೇಶ ಮತ್ತು ಹತ್ತಿರದ ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳ ಹೇಳಿ. ಉಳಿಸುವ ಮೊದಲು ಜೊತೆಯಾಗಿ ಪರಿಶೀಲಿಸೋಣ.' },
    confirm: {
      en: ({ area, landmark }, style) => style === 'brief' ? `Near ${landmark}, ${area}. Shall I save it?` : `Got it: a pothole near ${landmark} in ${area}. Is that right? Say “yes” to save, or tell me what to change.`,
      kn: ({ area, landmark }) => `ಸರಿ, ${area} ಪ್ರದೇಶದಲ್ಲಿ ${landmark} ಹತ್ತಿರ ಗುಂಡಿ ಇದೆ. ಇದು ಸರಿಯಾಗಿದ್ದರೆ “ಹೌದು” ಎಂದು ಹೇಳಿ.`,
    },
    saved: { en: 'You’re all set. Your demo report is in My reports.', kn: 'ಆಯಿತು! ನಿಮ್ಮ ಮಾದರಿ ವರದಿ ನನ್ನ ವರದಿಗಳಲ್ಲಿ ಇದೆ.' },
    thanks: { en: 'Happy to help.', kn: 'ಸಹಾಯ ಮಾಡಲು ಸಂತೋಷ.' },
  },
  formal: {
    start: { en: 'Please provide the location of the pothole in Bengaluru.', kn: 'ದಯವಿಟ್ಟು ಬೆಂಗಳೂರಿನಲ್ಲಿ ಗುಂಡಿ ಇರುವ ಸ್ಥಳವನ್ನು ತಿಳಿಸಿ.' },
    askArea: { en: 'Please provide the Bengaluru area for this report.', kn: 'ದಯವಿಟ್ಟು ವರದಿಗೆ ಬೆಂಗಳೂರಿನ ಪ್ರದೇಶವನ್ನು ತಿಳಿಸಿ.' },
    askLandmark: { en: 'Please provide a road name or nearby landmark.', kn: 'ದಯವಿಟ್ಟು ರಸ್ತೆಯ ಹೆಸರು ಅಥವಾ ಹತ್ತಿರದ ಗುರುತಿನ ಸ್ಥಳವನ್ನು ತಿಳಿಸಿ.' },
    askIssue: {
      en: (draft) => `The location is ${placeLabel(draft)}. Please confirm whether this concerns a pothole.`,
      kn: (draft) => `ದಾಖಲಿಸಿದ ಸ್ಥಳ ${placeLabel(draft)}. ಇದು ರಸ್ತೆಯ ಗುಂಡಿಗೆ ಸಂಬಂಧಿಸಿದೆಯೇ ಎಂದು ದಯವಿಟ್ಟು ದೃಢಪಡಿಸಿ.`,
    },
    help: { en: 'Please provide an area and a nearby road or landmark. Review and confirm the draft to save it.', kn: 'ದಯವಿಟ್ಟು ಪ್ರದೇಶ ಮತ್ತು ಹತ್ತಿರದ ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳ ತಿಳಿಸಿ. ಉಳಿಸಲು ಕರಡನ್ನು ಪರಿಶೀಲಿಸಿ ದೃಢಪಡಿಸಿ.' },
    confirm: {
      en: ({ area, landmark }, style) => style === 'brief' ? `Please confirm: ${landmark}, ${area}.` : `The draft records a pothole near ${landmark} in ${area}. Please confirm to save it, or specify a correction.`,
      kn: ({ area, landmark }) => `${area} ಪ್ರದೇಶದಲ್ಲಿ ${landmark} ಹತ್ತಿರ ಗುಂಡಿ ಇದೆ ಎಂದು ಕರಡಿನಲ್ಲಿ ದಾಖಲಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಸ್ಥಳವನ್ನು ದೃಢಪಡಿಸಿ ಅಥವಾ ತಿದ್ದುಪಡಿ ತಿಳಿಸಿ.`,
    },
    saved: { en: 'The demo report has been saved. Its reference is available in My reports.', kn: 'ಮಾದರಿ ವರದಿಯನ್ನು ಉಳಿಸಲಾಗಿದೆ. ಅದರ ಸಂಖ್ಯೆ ನನ್ನ ವರದಿಗಳಲ್ಲಿ ಲಭ್ಯವಿದೆ.' },
    thanks: { en: 'You are welcome.', kn: 'ಸ್ವಾಗತ.' },
  },
  calm: {
    start: { en: 'We can take this one step at a time. Where did you see the pothole?', kn: 'ಒಂದೊಂದಾಗಿ ನೋಡೋಣ. ಗುಂಡಿ ಎಲ್ಲಿ ಕಂಡಿತು?' },
    askArea: { en: 'Let’s start with one detail. Which area was it in?', kn: 'ಮೊದಲು ಒಂದು ವಿವರ ಹೇಳಿ. ಅದು ಯಾವ ಪ್ರದೇಶದಲ್ಲಿತ್ತು?' },
    askLandmark: { en: 'I have the area. A road name or nearby landmark will help me locate it.', kn: 'ಪ್ರದೇಶ ಸಿಕ್ಕಿದೆ. ರಸ್ತೆಯ ಹೆಸರು ಅಥವಾ ಹತ್ತಿರದ ಗುರುತಿನ ಸ್ಥಳ ಸಹಾಯವಾಗುತ್ತದೆ.' },
    specificLandmark: { en: 'Take your time. A nearby road name, junction, or bus stop is enough.', kn: 'ಆರಾಮವಾಗಿ ಹೇಳಿ. ಹತ್ತಿರದ ರಸ್ತೆ, ಜಂಕ್ಷನ್ ಅಥವಾ ಬಸ್ ನಿಲ್ದಾಣದ ಹೆಸರು ಸಾಕು.' },
    help: { en: 'One detail at a time is fine. Start with the area. I’ll ask for the next detail when we need it.', kn: 'ಒಂದೊಂದು ವಿವರ ಕೊಟ್ಟರೆ ಸಾಕು. ಮೊದಲು ಪ್ರದೇಶದ ಹೆಸರು ಹೇಳಿ. ನಂತರ ಬೇಕಾದ ವಿವರ ಕೇಳುತ್ತೇನೆ.' },
    clarifyChange: { en: 'We can correct it. Which area, road, or landmark should I update?', kn: 'ಇದನ್ನು ಸರಿಪಡಿಸಬಹುದು. ಯಾವ ಪ್ರದೇಶ, ರಸ್ತೆ ಅಥವಾ ಗುರುತಿನ ಸ್ಥಳ ಬದಲಿಸಲಿ?' },
    draftStatus: { en: 'It’s still a draft. Take your time reviewing the location. I’ll save it when you confirm.', kn: 'ಇದು ಇನ್ನೂ ಕರಡು. ಆರಾಮವಾಗಿ ಸ್ಥಳವನ್ನು ಪರಿಶೀಲಿಸಿ. ದೃಢಪಡಿಸಿದಾಗ ಉಳಿಸುತ್ತೇನೆ.' },
  },
  firm: {
    start: { en: 'Give me the pothole’s location in Bengaluru.', kn: 'ಬೆಂಗಳೂರಿನಲ್ಲಿ ಗುಂಡಿಯ ಸ್ಥಳವನ್ನು ಹೇಳಿ.' },
    askIssue: { en: (draft) => `Location noted: ${placeLabel(draft)}. Is there a pothole there?`, kn: (draft) => `ಸ್ಥಳ: ${placeLabel(draft)}. ಅಲ್ಲಿ ಗುಂಡಿ ಇದೆಯೇ?` },
    askArea: { en: 'Name the Bengaluru area.', kn: 'ಬೆಂಗಳೂರಿನ ಪ್ರದೇಶದ ಹೆಸರನ್ನು ಹೇಳಿ.' },
    askLandmark: { en: 'Give me the road name or nearest public landmark.', kn: 'ರಸ್ತೆಯ ಹೆಸರು ಅಥವಾ ಹತ್ತಿರದ ಸಾರ್ವಜನಿಕ ಗುರುತಿನ ಸ್ಥಳ ಹೇಳಿ.' },
    confirm: { en: (draft) => `Pothole at ${placeLabel(draft)}. Say “yes” to save or give the correction.`, kn: (draft) => `${placeLabel(draft)} ಹತ್ತಿರ ಗುಂಡಿ. ಉಳಿಸಲು “ಹೌದು” ಹೇಳಿ ಅಥವಾ ತಿದ್ದುಪಡಿ ತಿಳಿಸಿ.` },
    saved: { en: 'Saved. The reference is in My reports.', kn: 'ಉಳಿಸಲಾಗಿದೆ. ವರದಿ ಸಂಖ್ಯೆ ನನ್ನ ವರದಿಗಳಲ್ಲಿ ಇದೆ.' },
    preference: { en: 'I’ll be direct.', kn: 'ನೇರವಾಗಿ ಉತ್ತರಿಸುತ್ತೇನೆ.' },
  },
};

function placeLabel({ area, landmark }) {
  return [landmark, area].filter(Boolean).join(', ');
}

function normalizedPlace(value = '') {
  return value.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().replace(/^(?:the|a)\s+/, '');
}

export function locationHistory(entries) {
  const places = new Map();
  for (const entry of entries) {
    if (!entry || !placeLabel(entry)) continue;
    const key = `${normalizedPlace(entry.area)}|${normalizedPlace(entry.landmark)}`;
    places.set(key, { area: entry.area || '', landmark: entry.landmark || '' });
  }
  const detailedAreas = new Set([...places.values()].filter(place => place.landmark).map(place => normalizedPlace(place.area)));
  return [...places.values()].filter(place => place.landmark || !detailedAreas.has(normalizedPlace(place.area))).slice(-40);
}

export const isSaveConfirmation = text => confirmation.test(text.trim());

export function newConversation() {
  return {
    draft: { issue: '', area: '', landmark: '' }, stage: 'issue',
    corrections: 0, detectedLanguage: 'en', calmTurns: 0,
    pendingField: '', previousLocation: null, locations: [], locationChoice: null,
  };
}

export function spokenLanguage(settings, detected = 'en') {
  return settings.language === 'auto' ? detected : settings.language;
}

export const isRetainableTone = tone => ['friendly', 'calm', 'formal', 'firm'].includes(tone);

export function replyTone(state, settings) {
  if (isRetainableTone(settings.tone)) return { tone: settings.tone, toneSource: 'preference' };
  if (settings.warmAcknowledgment) return { tone: 'friendly', toneSource: 'acknowledgment' };
  if (state.calmTurns > 0) return { tone: 'calm', toneSource: 'concern' };
  if (isRetainableTone(settings.helpfulTone)) return { tone: settings.helpfulTone, toneSource: 'history' };
  return { tone: 'neutral', toneSource: 'default' };
}

function reply(key, state, settings, context = {}) {
  const language = spokenLanguage(settings, state.detectedLanguage);
  const { tone, toneSource } = replyTone(state, settings);
  const message = toneMessages[tone]?.[key]?.[language] || messages[key][language];
  return { key, language, tone, toneSource, text: typeof message === 'function' ? message(state.draft, settings.style, context) : message };
}

export function opening(settings) {
  return reply('start', newConversation(), settings);
}

export function profileReply(state, settings, profileName) {
  return reply('introduce', state, settings, { profileName });
}

function preferenceUpdate(text) {
  const preference = {};
  if (/\b(?:short(?:er)?|brief|concise)\b|ಚಿಕ್ಕದಾಗಿ|ಸಂಕ್ಷಿಪ್ತ/i.test(text)) preference.style = 'brief';
  if (/\b(?:explain|give me (?:more )?detail|more detail|step by step|guide me)\b|ವಿವರವಾಗಿ/i.test(text)) preference.style = 'guided';
  if (/\b(?:slower|slowly|slow down)\b|ನಿಧಾನ/i.test(text)) preference.pace = 'slow';
  if (/\b(?:faster|normal speed)\b|ವೇಗವಾಗಿ/i.test(text)) preference.pace = 'normal';
  if (/\b(?:(?:in|use|speak|reply in|switch to) kannada|kannadadalli)\b|ಕನ್ನಡದಲ್ಲಿ|ಕನ್ನಡಕ್ಕೆ/i.test(text)) preference.language = 'kn';
  if (/\b(?:in|use|speak|reply in|switch to) english\b|ಇಂಗ್ಲಿಷಿನಲ್ಲಿ|ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ/i.test(text)) preference.language = 'en';
  if (settingsOnly.test(text) || /\btone\b|ಧ್ವನಿ|ರೀತಿಯಲ್ಲಿ/iu.test(text)) {
    if (/\b(?:friendly|friendlier|casual|warmer|more personal)\b|ಸ್ನೇಹಪೂರ್ವಕವಾಗಿ|ಆತ್ಮೀಯವಾಗಿ/iu.test(text)) preference.tone = 'friendly';
    if (/\b(?:formal|professional|official)\b|ಔಪಚಾರಿಕವಾಗಿ|ವೃತ್ತಿಪರವಾಗಿ/iu.test(text)) preference.tone = 'formal';
    if (/\b(?:calm(?:er)?|gentle|reassuring|patient)\b|ಶಾಂತವಾಗಿ|ಸೌಮ್ಯವಾಗಿ/iu.test(text)) preference.tone = 'calm';
    if (/\b(?:aggressive|firm(?:er)?|direct|assertive)\b|ದೃಢವಾಗಿ|ನೇರವಾಗಿ/iu.test(text)) preference.tone = 'firm';
    if (/\b(?:auto(?:matic)?|adaptive|default|natural) tone\b|ಸಹಜ ಧ್ವನಿ/iu.test(text)) preference.tone = 'auto';
  }
  if (/^(?:please )?(?:remember (?:my|these) preferences|remember (?:my|these) settings|ನನ್ನ ಆದ್ಯತೆಗಳನ್ನು ನೆನಪಿಡಿ)[\s.!?]*$/iu.test(text)) preference.remember = true;
  if (/^(?:please )?(?:(?:forget|stop remembering) (?:my|these) (?:preferences|settings)|ನನ್ನ ಆದ್ಯತೆಗಳನ್ನು ಮರೆತುಬಿಡಿ)[\s.!?]*$/iu.test(text)) preference.remember = false;
  return preference;
}

function cleanLocation(text) {
  return text
    .replace(/^[\s,.!?;:-]+|[\s,.!?;:-]+$/gu, '')
    .replace(/^(?:(?:it'?s|it is|area is|the area is|landmark is|the landmark is|in the area of|in|at|near|by)\s+|(?:ಪ್ರದೇಶ|ಹತ್ತಿರ)\s+)/iu, '')
    .replace(/\s+(?:please|thanks|ide|alli|hattira|ಅಲ್ಲಿ|ಹತ್ತಿರ|ಇದೆ|ಪ್ಲೀಸ್)[.!?]*$/iu, '')
    .trim()
    .slice(0, 90);
}

function getLocation(text, state) {
  const eligible = text.replace(/\bH\.\s*S\.\s*R\b\.?/giu, 'HSR').split(/[,;.!?]\s*/u)
    .map(part => part.split(/\b(?:not|instead of|rather than|but not)\b|ಅಲ್ಲ/iu)[0].trim())
    .filter(Boolean);
  const [area = '', areaPattern] = [...places].find(([, pattern]) => eligible.some(part => pattern.test(part))) || [];
  const sourceText = eligible.join(', ');
  const landmarkTokens = [
    /(?:^|[\s,])(?:near|opposite|next to|outside|in front of|by|behind|beside|at)\s+([^,.!?;]+)/iu,
    /(?:^|[\s,])([^,.!?;]+?)\s+(?:hattira|hatra|munde|ಹತ್ತಿರ|ಎದುರು|ಮುಂದೆ)(?=$|[\s,.!?;])/iu,
    /(?:^|[\s,])(?:landmark|road|street)\s+(?:is\s+)?([^,.!?;]+)/iu,
  ];
  let landmark = '';
  let vagueLandmark = false;
  for (const pattern of landmarkTokens) {
    const extracted = sourceText.match(pattern)?.[1];
    if (!extracted) continue;
    const areaMatch = areaPattern && extracted.match(areaPattern);
    const withoutArea = areaMatch?.index === 0
      ? extracted.slice(areaMatch[0].length).replace(/^(?:[‌‍]*(?:ನಲ್ಲಿ|ದಲ್ಲಿ|ದಲ್ಲೇ|ಅಲ್ಲಿ)|\s+(?:alli|nalli))(?=\s|$)/u, '').trim()
      : extracted;
    landmark = cleanLocation(withoutArea
      .replace(/^(?:there(?:'s| is)\s+)?(?:a\s+)?(?:pothole|ಗುಂಡಿ)\s+(?:at|by|near|in)\s+/iu, '')
      .replace(/\s+in\s+.+$/iu, ''));
    for (const [, placePattern] of places) {
      const match = landmark.match(placePattern);
      if (match && match[0].length === landmark.length) landmark = '';
    }
    if (landmark && !vagueLocation.test(landmark)) break;
    vagueLandmark ||= Boolean(landmark);
    landmark = '';
  }
  const standalone = cleanLocation(eligible.join(', ')
    .replace(/^(?:(?:no|actually|correction|i meant|make it|make that|change (?:it |that )?to|illa|alla|ಅಲ್ಲ)\s*[, ]\s*)+/iu, ''));
  const hasPlace = standalone && !vagueLandmark && !vagueLocation.test(standalone) && !pothole.test(standalone) && !confirmation.test(standalone) && !negative.test(standalone);
  let resolvedArea = area;
  if (!area && hasPlace && state.stage === 'area') resolvedArea = standalone;
  if (!landmark && !area && hasPlace && (state.stage === 'landmark' || (state.stage === 'review' && correction.test(text)))) landmark = standalone;
  return { area: resolvedArea, landmark, vagueLandmark: vagueLandmark || vagueLocation.test(standalone) };
}

function lookUpLocation(text, locations, reports) {
  const query = text.replace(locationLookupQuestion, '').replace(/\b(?:as|in) (?:a |the )?(?:saved )?report\s*[.?]*$/iu, '');
  const explicitArea = [...places].find(([, pattern]) => pattern.test(query));
  const rest = normalizedPlace(explicitArea ? query.replace(explicitArea[1], ' ') : query);
  const all = [...reports, ...locations];
  return all.find(place => {
    const area = normalizedPlace(place.area);
    const landmark = normalizedPlace(place.landmark);
    if (explicitArea && place.area !== explicitArea[0]) return false;
    if (!rest) return Boolean(explicitArea);
    return rest === area || rest === landmark || (explicitArea && landmark && rest === `near ${landmark}`);
  });
}

function advance(state, settings, preference, vagueLandmark = false) {
  const stage = !state.draft.issue ? 'issue' : !state.draft.area ? 'area' : !state.draft.landmark ? 'landmark' : 'review';
  const key = {
    issue: state.draft.area || state.draft.landmark ? 'askIssue' : 'start',
    area: 'askArea',
    landmark: vagueLandmark ? 'specificLandmark' : 'askLandmark',
    review: vagueLandmark ? 'specificLandmark' : 'confirm',
  }[stage];
  state.stage = stage;
  const prompt = state.pendingField ? (state.pendingField === 'area' ? 'changeArea' : 'changeLandmark') : key;
  return { state, reply: reply(prompt, state, settings), preference };
}

export function handleTurn(previous, input, settings, { uncertain = false, profileName = '', lastReply = null, reports = [] } = {}) {
  const inputText = input.trim();
  const state = { ...previous, draft: { ...previous.draft } };
  if (uncertain || !inputText || noise.test(inputText)) return { state, reply: reply('unclear', state, settings) };
  if (kannada.test(inputText)) state.detectedLanguage = 'kn';
  else if (englishTurn.test(inputText) && /\s/.test(inputText)) state.detectedLanguage = 'en';
  state.calmTurns = concern.test(inputText) ? 3 : Math.max(0, (state.calmTurns || 0) - 1);
  const text = inputText.replace(/^(?:i(?:['’]m| am) (?:worried|scared|frustrated|confused|upset)|this is (?:frustrating|confusing))[,.;:]\s+(?=\S)/iu, '');
  if (cancel.test(text)) {
    const cleared = { ...newConversation(), detectedLanguage: state.detectedLanguage, locations: state.locations };
    return { state: cleared, reply: reply('cancelled', cleared, settings) };
  }
  if (wait.test(text)) return { state, reply: reply('wait', state, settings) };
  const preference = preferenceUpdate(text);
  const requested = Object.keys(preference).length > 0;
  const feedback = helpfulFeedback.test(text);
  const adapted = { ...settings, ...preference, warmAcknowledgment: feedback || thanks.test(text) };
  const remembered = locationHistory([...(state.locations || []), state.previousLocation, state.draft]);
  const context = {
    profileName, lastReport: reports[0], reportCount: reports.length,
    locations: locationHistory([...reports, ...remembered, state.locationChoice]),
    earlierLocation: state.previousLocation || remembered[0],
    locationChoice: state.locationChoice,
  };
  const respond = key => ({ state, reply: reply(key, state, adapted, context), preference });
  if (identityQuestion.test(text)) return respond('identity');
  if (recapRequest.test(text)) return respond('recap');
  if (previousReportQuestion.test(text)) return respond('lastReport');
  if (reportsCountQuestion.test(text)) return respond('reportCount');
  if (allLocationsQuestion.test(text)) return respond('locationHistory');
  if (earlierLocationQuestion.test(text) && !undo.test(text)) return respond('earlierLocation');
  if (locationLookupQuestion.test(text) && !statusRequest.test(text)) {
    const foundLocation = lookUpLocation(text, context.locations, reports);
    if (foundLocation) {
      context.foundLocation = foundLocation;
      return respond('locationFound');
    }
    if (/\b(?:location|place|library|road|landmark|stop|station|park)\b/iu.test(text) || [...places.values()].some(pattern => pattern.test(text))) return respond('locationMissing');
  }
  if (missingQuestion.test(text)) return state.stage === 'saved' ? respond('saved') : advance(state, adapted, preference);
  if (repeatRequest.test(text)) {
    const recap = respond('recap');
    return lastReply?.text
      ? { ...recap, reply: { ...recap.reply, key: 'repeat', text: lastReply.text, language: lastReply.language } }
      : recap;
  }
  if (statusRequest.test(text)) return respond(state.stage === 'saved' ? 'saved' : 'draftStatus');
  if (question.test(text) && /\b(?:when|will|how long)\b.*\b(?:fix(?:ed)?|repair(?:ed)?)\b|ದುರಸ್ತಿ.*ಯಾವಾಗ/iu.test(text)) return respond('repairStatus');
  if (undo.test(text)) {
    if (!state.previousLocation || state.stage === 'saved') return respond('noCorrection');
    Object.assign(state.draft, state.previousLocation);
    state.previousLocation = null;
    state.pendingField = '';
    state.locationChoice = null;
    state.corrections = Math.max(0, state.corrections - 1);
    return advance(state, adapted, preference);
  }
  if (/^(?:jam\s*nagar|jaim\s*nagar)[\s.!?]*$/iu.test(text)) return respond('similarArea');
  if (state.locationChoice && (anotherLocationAnswer.test(text) || correctionAnswer.test(text))) {
    const next = state.locationChoice;
    const separate = anotherLocationAnswer.test(text);
    const before = state.draft;
    state.draft = separate
      ? { issue: 'Pothole', area: next.area, landmark: next.landmark }
      : { ...before, area: next.area, landmark: next.landmark || before.landmark };
    state.previousLocation = separate ? null : { area: before.area, landmark: before.landmark };
    state.corrections = separate ? 0 : state.corrections + 1;
    state.pendingField = '';
    state.locationChoice = null;
    state.locations = locationHistory([...remembered, state.draft]);
    return advance(state, adapted, preference);
  }
  if (state.locationChoice && confirmation.test(text)) return respond('locationChoice');
  if (state.locationChoice && negative.test(text)) {
    state.locationChoice = null;
    return advance(state, adapted, preference);
  }
  if (state.draft.issue && state.stage !== 'saved' && locationDeclined.test(text)) {
    state.pendingField = '';
    state.locationChoice = null;
    return advance(state, adapted, preference);
  }
  const field = text.match(changeField);
  const replacement = field?.[2];
  if (field && state.stage !== 'saved' && state.draft.issue) {
    state.pendingField = /area|hood|ಪ್ರದೇಶ/iu.test(field[1] || field[3]) ? 'area' : 'landmark';
    if (!replacement) return respond(state.pendingField === 'area' ? 'changeArea' : 'changeLandmark');
  }
  if (thanks.test(text)) return respond('thanks');
  if (feedback) {
    state.calmTurns = 0;
    return { ...respond('feedback'), helpfulTone: isRetainableTone(lastReply?.tone) ? lastReply.tone : undefined };
  }
  if (greeting.test(text)) {
    if (state.stage === 'saved') return respond('nextReport');
    return state.draft.issue || state.draft.area || state.draft.landmark ? advance(state, adapted, preference) : respond('greeting');
  }
  const candidateArea = [...places].find(([, pattern]) => pattern.test(text))?.[0];
  const newArea = candidateArea && state.draft.area && candidateArea !== state.draft.area;
  if (newArea && !field && !state.pendingField && !correction.test(text) && !requested && state.stage !== 'saved') {
    const candidate = getLocation(text, state);
    const locationChoice = { area: candidateArea, landmark: candidate.landmark };
    if (!anotherLocation.test(text)) {
      state.locations = locationHistory([...remembered, locationChoice]);
      state.locationChoice = locationChoice;
      context.locationChoice = locationChoice;
      return respond('locationChoice');
    }
    return handleTurn({ ...newConversation(), detectedLanguage: state.detectedLanguage, locations: remembered },
      text, settings, { profileName, lastReply, reports });
  }
  if (anotherLocation.test(text) && !candidateArea && !pothole.test(text)) return respond('locationHistory');
  if (!replacement && question.test(text)) {
    if (/^why\b.*\b(?:area|location|address|landmark|road)\b|ಪ್ರದೇಶ.*ಏಕೆ|ಸ್ಥಳ.*ಏಕೆ/iu.test(text)) return respond('whyLocation');
    if (/^(?:what|which|where)\b.*\b(?:area|neighbou?rhood)\b.*\b(?:draft|report|recorded|noted)\b|ಕರಡಿನಲ್ಲಿ ಯಾವ ಪ್ರದೇಶ/iu.test(text)) return respond('areaRecorded');
    if (/^(?:what|which|where)\b.*\b(?:road|landmark|street)\b.*\b(?:draft|report|recorded|noted)\b|ಕರಡಿನಲ್ಲಿ ಯಾವ ರಸ್ತೆ/iu.test(text)) return respond('landmarkRecorded');
    if (/^is (?:it|the pothole) (?:near|at|in)\b/iu.test(text)) return respond(/\bin\b/i.test(text) ? 'areaRecorded' : 'landmarkRecorded');
    if (/\b(?:where|who|when|does|will)\b.*\b(?:sent|send|saved|save|go|see|receive|going|submit)\b|\b(?:submit(?:ted)?|my reports|saved reports|BBMP)\b|ವರದಿ.*(?:ಎಲ್ಲಿ|ಯಾರಿಗೆ)|ಪಾಲಿಕೆಗೆ/iu.test(text)) {
      return respond('destination');
    }
    if (/^what (?:is|are) (?:a |the )?potholes?\b|(?:ಗುಂಡಿ|ಕುಳಿ)\s+ಎಂದರೇನು/iu.test(text)) return respond('definition');
    if (unsupportedIssue.test(text) && !pothole.test(text)) return respond('otherIssue');
    if (state.stage !== 'saved' && /^(?:what(?:['’]s| is) next|what (?:should|do) i (?:do|say) next)\b/iu.test(text)) return advance(state, adapted, preference);
    if (!requested && /\b(?:how (?:do|can|should|to)|what (?:can|do|should))\b.*\b(?:report|help|start|use|work)|ವರದಿ.*ಹೇಗೆ|ಹೇಗೆ.*ವರದಿ/iu.test(text)) {
      return respond('help');
    }
    if (!requested && !/^(?:there is|there's) /iu.test(text)) return respond('question');
  }
  const isPothole = pothole.test(text);
  if (state.stage === 'saved') {
    if (isPothole || candidateArea) return handleTurn({ ...newConversation(), detectedLanguage: state.detectedLanguage, locations: remembered },
      text, settings, { profileName, lastReply, reports });
    return respond(requested ? 'preference' : confirmation.test(text) ? 'saved' : 'nextReport');
  }
  if (state.pendingField && confirmation.test(text)) return respond(state.pendingField === 'area' ? 'changeArea' : 'changeLandmark');
  if (state.stage === 'review' && confirmation.test(text)) {
    state.stage = 'saved';
    return { state, reply: reply('saved', state, adapted), confirmed: { ...state.draft }, preference };
  }
  if (state.stage === 'review' && issueYes.test(text) && !correction.test(text)) return respond('savePrompt');
  if (state.stage === 'review' && negative.test(text)) return { state, reply: reply('clarifyChange', state, adapted), preference };
  const includesLocation = /\b(?:near|opposite|beside|hattira|hatra)\s+/i.test(text) || /ಹತ್ತಿರ/.test(text);
  if (requested && !isPothole && !includesLocation && !field
    && (!correction.test(text) || (settingsOnly.test(text) && !candidateArea))) {
    if (state.locationChoice) return respond('locationChoice');
    return { ...advance(state, adapted, preference), adaptation: true };
  }
  const before = state.draft;
  if (!isPothole && unsupportedIssue.test(text)) {
    return respond('otherIssue');
  }
  if (state.stage === 'issue' && (before.area || before.landmark)) {
    if (confirmation.test(text) || issueYes.test(text)) {
      state.draft.issue = 'Pothole';
      return advance(state, adapted, preference);
    }
    if (negative.test(text)) return respond('otherIssue');
  }
  if (concern.test(text) && !isPothole && !includesLocation && !correction.test(text)) return advance(state, adapted, preference);
  const location = getLocation(replacement || text, state.pendingField ? { ...state, stage: state.pendingField } : state);
  if (state.pendingField && !location[state.pendingField]) return respond(state.pendingField === 'area' ? 'changeArea' : 'changeLandmark');
  if (state.pendingField) {
    location[state.pendingField === 'area' ? 'landmark' : 'area'] = '';
    state.pendingField = '';
    state.locationChoice = null;
  }
  if (state.stage === 'issue' && !isPothole && !location.area && !location.landmark) {
    return before.area || before.landmark ? advance(state, adapted, preference) : respond('otherIssue');
  }
  if (state.stage === 'review' && !location.area && !location.landmark) return respond(location.vagueLandmark ? 'specificLandmark' : 'clarifyChange');
  state.draft = { issue: isPothole ? 'Pothole' : before.issue, area: location.area || before.area, landmark: location.landmark || before.landmark };
  if (location.area && correction.test(text)) state.locationChoice = null;
  if (location.area || location.landmark) state.locations = locationHistory([...remembered, state.draft]);
  if ((before.area && before.area !== state.draft.area) || (before.landmark && before.landmark !== state.draft.landmark)) {
    state.corrections += 1;
    state.previousLocation = { area: before.area, landmark: before.landmark };
  }
  return advance(state, adapted, preference, location.vagueLandmark);
}
