// Every emote in the game's emote wheel (same ids as the mod and the server). icon = public/emotes/<id>.png
export type EmoteInfo = { id: string; name: string; desc: string; icon?: boolean; emoji?: string; new?: boolean };
export const EMOTES: EmoteInfo[] = [
  {
    "id": "wave",
    "name": "Wave",
    "desc": "Wave hello.",
    "emoji": "👋"
  },
  {
    "id": "clap",
    "name": "Clap",
    "desc": "Clap along.",
    "emoji": "👏"
  },
  {
    "id": "cheer",
    "name": "Cheer",
    "desc": "Both arms up, with a crowd.",
    "emoji": "🙌"
  },
  {
    "id": "point",
    "name": "Point",
    "desc": "Point where you look.",
    "emoji": "👉"
  },
  {
    "id": "facepalm",
    "name": "Facepalm",
    "desc": "Hand on the face.",
    "emoji": "🤦"
  },
  {
    "id": "dab",
    "name": "Dab",
    "desc": "The dab.",
    "icon": true
  },
  {
    "id": "sit",
    "name": "Sit",
    "desc": "Sit on the ground.",
    "emoji": "🧘"
  },
  {
    "id": "cake",
    "name": "Chocolate Cake",
    "desc": "Eat the cake, yell, lose the cake.",
    "emoji": "🍫"
  },
  {
    "id": "tpose",
    "name": "T-Pose",
    "desc": "Assert dominance.",
    "emoji": "🧍",
    "new": true
  },
  {
    "id": "chair",
    "name": "Chair",
    "desc": "A chair grows under you.",
    "emoji": "🪑",
    "new": true
  },
  {
    "id": "popcorn",
    "name": "Popcorn",
    "desc": "Watch the fight with a bucket of popcorn.",
    "emoji": "🍿",
    "new": true
  },
  {
    "id": "high_five",
    "name": "High Five",
    "desc": "Two players close together slap hands.",
    "emoji": "✋",
    "new": true
  },
  {
    "id": "ak_spray",
    "name": "AK Spray",
    "desc": "Spray into the air.",
    "icon": true
  },
  {
    "id": "make_it_rain",
    "name": "Make It Rain",
    "desc": "Throw stacks of cash.",
    "icon": true
  },
  {
    "id": "money_gun",
    "name": "Money Gun",
    "desc": "Shoot bills.",
    "icon": true
  },
  {
    "id": "watch_flex",
    "name": "Watch Flex",
    "desc": "Show off the iced watch.",
    "icon": true
  },
  {
    "id": "champagne",
    "name": "Champagne",
    "desc": "Pop the bottle.",
    "icon": true
  },
  {
    "id": "trophy_lift",
    "name": "Trophy Lift",
    "desc": "Lift the trophy.",
    "icon": true
  },
  {
    "id": "stonks_phone",
    "name": "Stonks Phone",
    "desc": "Line goes up.",
    "icon": true
  },
  {
    "id": "gold_chain",
    "name": "Gold Chain",
    "desc": "Flex the chain.",
    "icon": true
  },
  {
    "id": "car_keys",
    "name": "Car Keys",
    "desc": "Spin the keys.",
    "icon": true
  },
  {
    "id": "briefcase",
    "name": "Briefcase",
    "desc": "Open the case of cash.",
    "icon": true
  },
  {
    "id": "cigar",
    "name": "Cigar",
    "desc": "Light a cigar.",
    "icon": true
  },
  {
    "id": "larp",
    "name": "Larp",
    "desc": "Sit on the hood of a lowrider, crypto coins flying.",
    "icon": true
  },
  {
    "id": "mogged",
    "name": "Mogged",
    "desc": "Mog the player you look at.",
    "icon": true
  },
  {
    "id": "maybach_bounce",
    "name": "Maybach Bounce",
    "desc": "Bounce on a Maybach.",
    "emoji": "🚘"
  },
  {
    "id": "money_spread",
    "name": "Money Spread",
    "desc": "Fan out the cash.",
    "icon": true
  },
  {
    "id": "take_the_l",
    "name": "Take The L",
    "desc": "Hand up, kick it out.",
    "emoji": "🕺"
  },
  {
    "id": "stretch",
    "name": "Stretch",
    "desc": "Something's off. Very off.",
    "emoji": "↔️"
  },
  {
    "id": "blow_kiss",
    "name": "Blow a Kiss",
    "desc": "Send some love (with hearts).",
    "emoji": "😘"
  },
  {
    "id": "walking_head",
    "name": "Walking Head",
    "desc": "Just a head on legs. Walk around.",
    "emoji": "🦵"
  },
  {
    "id": "lie_back",
    "name": "Lie Back",
    "desc": "Hands behind your head, sun's out.",
    "emoji": "😎"
  },
  {
    "id": "belly_flop",
    "name": "Belly Flop",
    "desc": "Lie on your belly and kick your feet.",
    "emoji": "🛌"
  },
  {
    "id": "cool_sit",
    "name": "Cool Sit",
    "desc": "Sit like you mean it.",
    "emoji": "🪑"
  },
  {
    "id": "sit_cute",
    "name": "Sit Cute",
    "desc": "Knees up, swaying.",
    "emoji": "🥺"
  },
  {
    "id": "pray",
    "name": "Pray",
    "desc": "Kneel down, hands together.",
    "emoji": "🙏"
  },
  {
    "id": "breakdance_flare",
    "name": "Breakdance Flare",
    "desc": "Spin on your hands, legs flying.",
    "emoji": "🌀"
  },
  {
    "id": "sobbing",
    "name": "Sobbing",
    "desc": "Feeling small, face in your hands.",
    "emoji": "😭"
  },
  {
    "id": "love",
    "name": "Love",
    "desc": "Hearts everywhere.",
    "emoji": "💕"
  },
  {
    "id": "apologize",
    "name": "Apologize",
    "desc": "On your knees: please forgive me!",
    "emoji": "🙇"
  },
  {
    "id": "gangnam_style",
    "name": "Gangnam Style",
    "desc": "The full dance.",
    "emoji": "🕺"
  },
  {
    "id": "orange_justice",
    "name": "Orange Justice",
    "desc": "Hit the beat.",
    "emoji": "🍊"
  },
  {
    "id": "billy_bounce",
    "name": "Billy Bounce",
    "desc": "Bounce, kick back, punch it out.",
    "emoji": "🥊"
  },
  {
    "id": "floss",
    "name": "Floss",
    "desc": "Floss like a pro.",
    "emoji": "🦷"
  }
];
