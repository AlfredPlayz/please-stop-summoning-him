// The ghost's personalities: one is picked per house. Pure data.
// {name} = whoever triggered it. He only talks back (slips, things you say, catching you, the vac), never at random.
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
    wrongVac: ['nah that\'s not me bestie 💀', 'wrong ghost. embarrassing.', 'did you even read the journal'],
    summon: [
      ['bro said my name 💀', '{name} really said it. bold.', 'you rang? 💅', 'say it again. i dare you.'],
      ['{name} said it AGAIN. lights off. no thoughts.', 'twice?? down bad fr', 'ok now the lights are going. that\'s on you.'],
      ['three times?? it\'s giving death wish', 'ok {name}. you\'re done. run.', '{name} is so cooked'],
    ],
    caught: ['caught in 4k', 'and that\'s on period', 'ratio'],
    evicted: ['this is so cringe. i was leaving anyway', 'fine. this house is mid anyway', 'unsubscribing from this house', 'ok but who\'s gonna haunt it now. exactly.'],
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
    wrongVac: ['That\'s not my name, that\'s my neighbor!', 'Read the manual, son!'],
    summon: [
      ['WHO IS THIS. HOW DID YOU GET THIS NUMBER', 'Is this {name} from the bank?', 'Speak up! I can\'t hear you over the furnace!'],
      ['{name}, turn those lights off. You think I\'m made of money?', 'Back in my day we didn\'t SAY names.'],
      ['That\'s it, {name}. I\'m calling your mother.', 'Now you\'ve done it, {name}.'],
    ],
    caught: ['That\'s what you get.', 'Should\'ve worn sensible shoes.'],
    evicted: ['Fine. I\'ll move to Florida.', 'This used to be a nice neighborhood.', 'I\'m leaving a one star review.'],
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
    wrongVac: ['That\'s not my job title.', 'Per my profile, that\'s incorrect.'],
    summon: [
      ['Hi {name}, just circling back on you saying my name.', 'Per my last haunting...', 'Thanks for reaching out, {name}.'],
      ['Let\'s take this offline. Lights off.', '{name}, this could have been an email.'],
      ['{name}, can I borrow you for a quick sec? Forever?', 'Let\'s set up some one on one time, {name}.'],
    ],
    caught: ['Great catch up.', 'Let\'s call that a win.'],
    evicted: ['Effective immediately, I\'m stepping down.', 'Let\'s circle back on this in the afterlife.'],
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
    wrongVac: ['MISCAST!', 'That is NOT my character!'],
    summon: [
      ['YOU CALLED? My cue!', '{name}! At last, someone says my name with CONVICTION!'],
      ['LIGHTS! ...off. For drama.', 'Again, {name}? Darling, the lighting cue!'],
      ['ACT THREE. {name} PERISHES. Places, everyone!', 'This is my big number, {name}. Run.'],
    ],
    caught: ['And SCENE.', 'Bravo. Bravo.'],
    evicted: ['Exit, pursued by a realtor.', 'I\'d like to thank the Academy...', 'Remember me... in community theatre.'],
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

// Spirit box (car radio): simple questions get one-word-ish answers. {room} = his favorite room.
export const BOX_TRIGGERS = [
  ['name', /\b(what'?s|what is|whats) (your|ur) name\b|\bwho are (you|u)\b/],
  ['where', /\bwhere (are|r) (you|u)\b|\bwhere is he\b/],
  ['age', /\bhow old\b/],
  ['want', /\bwhat do (you|u) want\b|\bwhy are (you|u) here\b/],
  ['here', /\b(are|r) (you|u) (here|there)\b|\bis (anyone|anybody|someone) (here|there)\b|\bgive us a sign\b/],
  ['insult', /\b(you'?re|ur|you are) (ugly|stupid|dumb|a loser|lame|cringe)\b|\b(loser|stinky ghost)\b/],
];
export const BOX = {
  where: ['{room}', '{room}... duh', 'behind... you', 'close'],
  age: ['old', 'older than dale', 'ninety... nine'],
  want: ['out', 'quiet', 'casserole', 'my house'],
  here: ['yes', 'here', 'boo'],
  insult: ['rude', 'wow', 'ok. noted.'],
};
export function boxKind(text) {
  const t = text.toLowerCase();
  for (const [kind, re] of BOX_TRIGGERS) if (re.test(t)) return kind;
  return null;
}

// Dale's iPad livestream chat. A handful of viewers, mostly bots. {name} = someone in the crew.
export const CHAT_USERS = ['xX_GhostDad_Xx', 'dale_fan_1', 'mom', 'skibidi_realtor', 'spooky_steve', 'not_a_ghost', 'bot_4471', 'housewatcher', 'cheap_crew_hater', 'grandma_d'];
export const CHAT = {
  start: ['first', 'is this live', 'why is it sideways', 'dale ur camera is on'],
  idle: ['W crew', 'is this real', '{name} looking kinda nervous', 'nothing is happening lol', 'he\'s behind u', 'jk', 'what\'s that noise', 'do a flip {name}', 'how much is this house', 'mods?', 'L stream', 'who let {name} hold the gear'],
  hunt: ['RUNNNN', 'HE\'S COMING', 'bro is NOT making it', 'go go go go', 'closet. CLOSET.'],
  summon: ['he said it lmaooo', '{name} said the name 💀', 'why would you say it', 'chat he said it'],
  spat: ['wrong ghost 💀💀', 'did u even read the journal', 'L', 'ratio + wrong ghost'],
  clip: ['CLIP IT', 'WAS THAT A GHOST??', 'NO WAY', 'clipped. going viral.', '👻👻👻'],
  call: ['his mom is calling lol', 'tell her hi', 'ghost has a MOM??'],
  decor: ['who microwaved fish', 'interior design ghost', 'he has taste tbh'],
  won: ['GG', 'W crew fr', 'he got VACUUMED', 'subscribed'],
  lost: ['GG go next', 'L crew', 'unsubscribed'],
};
// His mom calls. [who, line]: 'ghost' or 'mom'.
export const MOM_CALLS = [
  [['ghost', 'hello? ...MOM. I\'m working.'], ['mom', 'are you eating? you look thin. see-through, even.'], ['ghost', 'mom i\'m DEAD.'], ['mom', 'that\'s no excuse not to call.']],
  [['ghost', 'mom. there are people in the house.'], ['mom', 'are they nice? are they single?'], ['ghost', 'MOM. they have a vacuum.'], ['mom', 'good, your room is a mess.']],
  [['ghost', 'what. no. i\'m haunting.'], ['mom', 'your cousin got a job haunting a castle.'], ['ghost', 'this is a three bedroom, mom.'], ['mom', 'mm.']],
];
