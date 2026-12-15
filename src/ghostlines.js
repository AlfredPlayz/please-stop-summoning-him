// The ghost's personalities: one is picked per house. Pure data.
// {name} = whoever triggered it, {item} / {symbol} = offering mix-ups.
// Keep every line punch-up, never punch-down: no slurs, no jokes at anyone's identity.

// Things players say that the ghost answers. Checked in order; first match wins.
export const TRIGGERS = [
  ['dontKill', /\b(do ?n'?t|do not|please don'?t) (kill|hurt|eat) (me|us)\b/],
  ['myMan', /\bthat'?s my (man|guy|boy|dude|girl)\b/],
  ['scared', /\b(i'?m|im|i am) (so )?(scared|terrified|freaking out)\b/],
  ['whoThere', /\bwho(?:'?s| is) (there|that|here)\b|\bis (someone|anyone|somebody) (there|here)\b/],
  ['love', /\bi love (you|this house|this place|it here)\b/],
  ['help', /\b(help|help me|somebody help)\b/],
  ['whatWas', /\bwhat (was|is) that\b/],
  ['ghost', /\b(the|a|that|stupid|dumb) ghost\b/],
  ['hello', /\b(hello|hi there|hey ghost)\b/],
  ['sorry', /\bsorry\b/],
];

export const PERSONAS = {
  genz: {
    // Uses a word the target wrote on Dale's waiver ({word}).
    waiver: ['{name} wrote "{word}" on the waiver. why. explain.', '"{word}" ahh crew 💀', 'not {name} thinking "{word}" was gonna save them', '{name} really said "{word}" with their whole chest'],
    summon: [
      ['bro said my name 💀', '{name} really said it. bold.', 'you rang? 💅', 'say it again. i dare you.'],
      ['{name} said it AGAIN. lights off. no thoughts.', 'twice?? down bad fr', 'ok now the lights are going. that\'s on you.'],
      ['three times?? it\'s giving death wish', 'ok {name}. you\'re done. run.', '{name} is so cooked'],
    ],
    chase: ['yo who are we running from', 'run bestie run', 'no because why are you running', 'skill issue', 'you\'re actually so slow', 'this is cardio for you honestly'],
    caught: ['caught in 4k', 'and that\'s on period', 'ratio'],
    called: ['ok ok i\'m here. what\'s the tea', 'you guys are so dramatic. hi.', 'this circle is giving cult'],
    broke: ['lol bye', 'y\'all took way too long', 'i got bored. byeee'],
    evicted: ['this is so cringe. i was leaving anyway', 'fine. this house is mid anyway', 'unsubscribing from this house', 'ok but who\'s gonna haunt it now. exactly.'],
    wrongSpot: ['the {item}?? on the {symbol}?? not giving', 'the {item} on the {symbol} is a choice', 'be so serious. the {item}?'],
    loudWhisper: ['bestie that was not a whisper', 'whisper means quiet. are you ok', 'the neighbors heard that'],
    replies: {
      dontKill: ['no promises bestie', 'that\'s not up to me. it\'s up to vibes'],
      myMan: ['ayo?? your MAN? 👀 say less', 'ayo. we love a supportive king'],
      scared: ['valid', 'as you should be'],
      whoThere: ['it\'s me. hi. i\'m the problem.', 'nobody. definitely nobody.'],
      love: ['ew. no. ...ok maybe', 'you\'re just saying that'],
      help: ['help is not coming. dale is not coming.', 'have you tried being less scared'],
      whatWas: ['that was me. obviously.', 'just the house settling. and me. mostly me.'],
      ghost: ['"ghost" is so reductive. i have a name.', 'not me being called "the ghost" in my own house'],
      hello: ['hiii. get out.', 'hey. why are you in my house'],
      sorry: ['you\'re not sorry', 'apology not accepted. no notes.'],
    },
  },
  boomer: {
    // Uses a word the target wrote on Dale's waiver ({word}).
    waiver: ['"{word}"? What kind of word is "{word}", {name}?', 'In my day we didn\'t write "{word}" on legal documents, {name}.', '{name}! "{word}"! Your parents must be so proud.'],
    summon: [
      ['WHO IS THIS. HOW DID YOU GET THIS NUMBER', 'Is this {name} from the bank?', 'Speak up! I can\'t hear you over the furnace!'],
      ['{name}, turn those lights off. You think I\'m made of money?', 'Back in my day we didn\'t SAY names.'],
      ['That\'s it, {name}. I\'m calling your mother.', 'Now you\'ve done it, {name}.'],
    ],
    chase: ['Stop running in the house!', 'Walk it off!', 'I ran uphill both ways at your age!', 'Get off my lawn! You\'re ON my lawn!'],
    caught: ['That\'s what you get.', 'Should\'ve worn sensible shoes.'],
    called: ['Alright, what\'s all this then.', 'Is this about the property taxes?'],
    broke: ['I want to speak to your manager.', 'I didn\'t agree to this!'],
    evicted: ['Fine. I\'ll move to Florida.', 'This used to be a nice neighborhood.', 'I\'m leaving a one star review.'],
    wrongSpot: ['The {item} does NOT go on the {symbol}. Were you raised in a barn?', 'Who taught you to put a {item} there?'],
    loudWhisper: ['WHAT? SPEAK UP. No, wait. Don\'t.', 'That\'s not a whisper, that\'s a lawn mower.'],
    replies: {
      dontKill: ['Nobody\'s killing anybody. Wipe your feet.'],
      myMan: ['Shake his hand like a man.', 'Firm handshake, that one.'],
      scared: ['Kids today are so soft.'],
      whoThere: ['It\'s my HOUSE. Who\'s there with YOU?'],
      love: ['Love doesn\'t pay the mortgage.'],
      help: ['Help? Get a job.'],
      whatWas: ['That was the furnace. It\'s always the furnace.'],
      ghost: ['I prefer "homeowner."'],
      hello: ['Hello? HELLO? Is this thing on?'],
      sorry: ['Sorry doesn\'t fix the drywall.'],
    },
  },
  corporate: {
    // Uses a word the target wrote on Dale's waiver ({word}).
    waiver: ['{name}, per your waiver: "{word}". Let\'s unpack that.', 'I\'ve escalated "{word}" to legal, {name}.', '{name}, "{word}" is not a deliverable.'],
    summon: [
      ['Hi {name}, just circling back on you saying my name.', 'Per my last haunting...', 'Thanks for reaching out, {name}.'],
      ['Let\'s take this offline. Lights off.', '{name}, this could have been an email.'],
      ['{name}, can I borrow you for a quick sec? Forever?', 'Let\'s set up some one on one time, {name}.'],
    ],
    chase: ['Quick sync?', 'Let\'s touch base!', 'I have a hard stop at nine.', 'Running away isn\'t a growth mindset.'],
    caught: ['Great catch up.', 'Let\'s call that a win.'],
    called: ['Thanks for having me. I\'ll keep this brief.', 'Can everyone see my screen?'],
    broke: ['We\'ll have to reschedule.', 'Going to drop off, sorry, hard stop.'],
    evicted: ['Effective immediately, I\'m stepping down.', 'Let\'s circle back on this in the afterlife.'],
    wrongSpot: ['The {item} on the {symbol}? Let\'s align on expectations.', 'Interesting choice. Let\'s unpack the {item}.'],
    loudWhisper: ['That whisper could have been an email.', 'Let\'s bring the volume down a notch, team.'],
    replies: {
      dontKill: ['Let\'s not make any commitments.'],
      myMan: ['Love the synergy.'],
      scared: ['Let\'s reframe that as excitement.'],
      whoThere: ['Just me, a key stakeholder.'],
      love: ['Let\'s keep this professional.'],
      help: ['Have you tried submitting a ticket?'],
      whatWas: ['That was a gentle reminder.'],
      ghost: ['Please use my title.'],
      hello: ['Hi all, hope this finds you well.'],
      sorry: ['Noted. Moving on.'],
    },
  },
  theatre: {
    // Uses a word the target wrote on Dale's waiver ({word}).
    waiver: ['{name}! "{word}"! The final word of a doomed soul!', '"{word}"... {name}, it is POETRY!', 'They will carve "{word}" on your tombstone, {name}!'],
    summon: [
      ['YOU CALLED? My cue!', '{name}! At last, someone says my name with CONVICTION!'],
      ['LIGHTS! ...off. For drama.', 'Again, {name}? Darling, the lighting cue!'],
      ['ACT THREE. {name} PERISHES. Places, everyone!', 'This is my big number, {name}. Run.'],
    ],
    chase: ['Five, six, seven, eight!', 'Run, but with more FEELING!', 'This is my big chase number!', 'Projection, darling, projection!'],
    caught: ['And SCENE.', 'Bravo. Bravo.'],
    called: ['At last. My spotlight.', 'Hold for applause.'],
    broke: ['I refuse to be blocked like this!', 'I\'m going to my dressing room!'],
    evicted: ['Exit, pursued by a realtor.', 'I\'d like to thank the Academy...', 'Remember me... in community theatre.'],
    wrongSpot: ['The {item} on the {symbol}?! That\'s not the blocking!', 'Who cast the {item}?!'],
    loudWhisper: ['That was a STAGE whisper. Not a whisper.', 'Volume, darling. Less of it.'],
    replies: {
      dontKill: ['Oh, I would NEVER. Unless the script says so.'],
      myMan: ['A love story! Finally!'],
      scared: ['Use that! Use that fear!'],
      whoThere: ['Who\'s there? It\'s ME, darling.'],
      love: ['Encore!'],
      help: ['Nobody can help you. It\'s a tragedy.'],
      whatWas: ['A sound cue. Obviously.'],
      ghost: ['I\'m not a ghost, I\'m a spirit with RANGE.'],
      hello: ['Hello, my adoring public.'],
      sorry: ['Sorry is not a line. Check your script.'],
    },
  },
};

export const fillLine = (s, vars = {}) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
export function replyKind(text) {
  const t = text.toLowerCase();
  for (const [kind, re] of TRIGGERS) if (re.test(t)) return kind;
  return null;
}
