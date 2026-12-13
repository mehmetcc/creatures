import { LOCAL_CHARACTERS } from "./locals";

/**
 * Overheard exchanges between two townsfolk standing in the same room.
 * `a` / `b` and every `speaker` use `LocalCharacterDef.id`, so the world engine
 * can match an actor by id (Rue's two spots are "rue-plaza" / "rue-arcade").
 *
 * Keep lines short: they render as speech bubbles over two heads, and a bubble
 * longer than two sentences covers the other speaker's face.
 *
 * Co-location matters: an exchange only starts when both people are inside
 * CONVERSATION_RADIUS (src/world/actors.ts), so check the x/y in locals.ts
 * before pairing two characters who live at opposite ends of a room.
 */
export interface ConversationLine {
  speaker: string;
  text: string;
}

export interface LocalConversation {
  a: string;
  b: string;
  lines: ConversationLine[];
}

export const LOCAL_CONVERSATIONS: LocalConversation[] = [
  {
    a: "jude",
    b: "toby",
    lines: [
      { speaker: "jude", text: "The water tower hums in the same key as the streetlights. Ever notice?" },
      { speaker: "toby", text: "B flat. I checked twice. The fog doesn't care." },
      { speaker: "jude", text: "Good. Something in this town should stay consistent." },
    ],
  },
  {
    a: "fern",
    b: "linden",
    lines: [
      { speaker: "fern", text: "The jasmine opened early. I think it heard you humming." },
      { speaker: "linden", text: "Then I'll hum louder and we'll have a whole wall of it by morning." },
      { speaker: "fern", text: "Leave the door cracked. The moths know the way." },
    ],
  },
  {
    a: "barnaby",
    b: "wren",
    lines: [
      { speaker: "wren", text: "This one's marked four dollars. Typo or favor?" },
      { speaker: "barnaby", text: "Favor. Don't tell the crate." },
      { speaker: "wren", text: "Taking two, then. One for me, one for the crate." },
    ],
  },
  {
    a: "sable",
    b: "pike",
    lines: [
      { speaker: "pike", text: "There's a name written in this coat's lining. Do I inherit it?" },
      { speaker: "sable", text: "You inherit the name and the dry cleaning bill." },
    ],
  },
  {
    a: "cass",
    b: "dez",
    lines: [
      { speaker: "cass", text: "Tap the mic twice when I nod. Three times if it squeals." },
      { speaker: "dez", text: "Cass, I've been nodding at the mic for twenty minutes." },
      { speaker: "cass", text: "Then we're in great shape tonight." },
    ],
  },
  {
    a: "orpheus",
    b: "nora",
    lines: [
      { speaker: "orpheus", text: "Wrote a poem about your pie. It is short and mostly about the crust." },
      { speaker: "nora", text: "Read it while it's warm. Then you can be honest about the filling." },
      { speaker: "orpheus", text: "The filling is fine. The poem is the problem." },
    ],
  },
  {
    a: "marrow",
    b: "rue-plaza",
    lines: [
      { speaker: "rue-plaza", text: "If I play the same chord long enough, does it become experimental?" },
      { speaker: "marrow", text: "It becomes a zine. I'm already taking notes." },
      { speaker: "rue-plaza", text: "Put me on page three. Page one is for the weather." },
    ],
  },
  {
    a: "june",
    b: "rory",
    lines: [
      { speaker: "rory", text: "Dryer four is doing the seven-eight thing again." },
      { speaker: "june", text: "Let it. It's the only one of us with rhythm." },
      { speaker: "rory", text: "If it hits a bridge, I'm sampling it." },
    ],
  },
  {
    a: "mina",
    b: "cal",
    lines: [
      { speaker: "cal", text: "Speaker three is dead again. I gave it a pep talk." },
      { speaker: "mina", text: "Give it a kick. That's the whole repair budget." },
      { speaker: "cal", text: "If the reel flutters, we're calling it weather." },
    ],
  },
  {
    a: "sal",
    b: "ivo",
    lines: [
      { speaker: "sal", text: "Fog's sitting low. You running the first crossing?" },
      { speaker: "ivo", text: "Five sharp. Same twelve faces, same nod." },
      { speaker: "sal", text: "I'll put the kettle on for when you're back." },
    ],
  },
  {
    a: "lark",
    b: "dez",
    lines: [
      { speaker: "dez", text: "Doors at eight. You going on at nine or nine-ish?" },
      { speaker: "lark", text: "Nine-ish. The amp needs its minute of silence." },
      { speaker: "dez", text: "I'll tell the room to stop breathing." },
    ],
  },
];

/** Display names let callers pass a rendered name ("Old Sal") instead of an id. */
const NAME_BY_ID = new Map(LOCAL_CHARACTERS.map((local) => [local.id, local.name] as const));

function matchKey(value: string): string {
  const trimmed = value.trim();
  const name = NAME_BY_ID.get(trimmed);
  return (name ?? trimmed).toLowerCase();
}

/** Order-independent lookup; returns null when the two people have nothing to say. */
export function findConversation(nameA: string, nameB: string): LocalConversation | null {
  const keyA = matchKey(nameA);
  const keyB = matchKey(nameB);
  for (const conversation of LOCAL_CONVERSATIONS) {
    const a = matchKey(conversation.a);
    const b = matchKey(conversation.b);
    if ((a === keyA && b === keyB) || (a === keyB && b === keyA)) {
      return conversation;
    }
  }
  return null;
}
