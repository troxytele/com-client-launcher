import { useEffect, useState } from "react";
import { api } from "../api";
import Icon from "./Icon";
import { Modal } from "./Ui";

// Shown once after the launcher updated itself. Newest version first.
export const CHANGELOG: { version: string; items: [string, string, string][] }[] = [
  {
    version: "0.9.17",
    items: [["shirt", "Skins and capes", "The Skins tab now has two tabs at the top: Skins and Capes."]],
  },
  {
    version: "0.9.16",
    items: [["shirt", "Your Minecraft capes", "The Skins tab shows the official Minecraft capes your account owns. Click one to wear it, or take it off."]],
  },
  {
    version: "0.9.15",
    items: [["wrench", "Outfits are safe", "When your saved outfits couldn't be loaded, saving a new one could delete the others. Now it asks you to try again instead."]],
  },
  {
    version: "0.9.14",
    items: [
      ["search", "Search the whole Locker", "Every tab and the emotes have a search now, and it tells you when the other tabs have something too."],
      ["sparkle", "Yours come first", "What you own is at the top everywhere, unless you own everything anyway."],
      ["gift", "New gift animation", "A gift gets packed and flies off to your friend. In game, opening one is completely new too: this needs the new Com Client version."],
    ],
  },
  {
    version: "0.9.13",
    items: [["sparkle", "Emotes, better and back", "Stonks Phone and Money Spread are the old ones again. Briefcase is completely new, you can finally see the Champagne bottle, and Floss is much calmer. In game this needs the new Com Client version."]],
  },
  {
    version: "0.9.12",
    items: [["sparkle", "Emotes tidied up", "The Moonwalk really goes backwards now. Floss, The Worm, Hmph and Headspin have no particles, and Floss, The Worm and Moonwalk no sounds. In game this needs the new Com Client version."]],
  },
  {
    version: "0.9.11",
    items: [["wrench", "Buttons fit again", "The buttons next to Discord and Website are as wide as their text in every language."]],
  },
  {
    version: "0.9.10",
    items: [
      ["link", "Connect", "The Discord button on the left is now called Connect. Discord and the website are both in there."],
      ["download", "Faster import", "Importing from another launcher looks through folders and copies several files at once."],
    ],
  },
  {
    version: "0.9.9",
    items: [
      ["bolt", "No more hidden FPS limit", "Minecraft starts with VSync on and 120 FPS at most. Profiles that still have these defaults now start without both. You can turn them back on in Video Settings and they stay."],
      ["play", "The fast graphics card", "On laptops with two graphics cards, the game now asks Windows for the fast one. If you already picked one yourself, it stays."],
      ["wrench", "Auto-optimise fixed", "The graphics setting now also works on 1.21.11, 26.3 and 1.8.9, and the settings also stick on a new profile."],
    ],
  },
  {
    version: "0.9.8",
    items: [["sparkle", "Four new emotes", "Head Dribble, Headspin, Gold Throne and Money Bath. Playing them needs the new Com Client version."]],
  },
  {
    version: "0.9.7",
    items: [["sparkle", "24 old emotes made new", "Make It Rain, Money Gun, Champagne, Watch Flex, Wave, Dab, Cake and 17 more: real movement with elbows and knees, new props, effects and sounds. In game you need the new Com Client version."]],
  },
  {
    version: "0.9.6",
    items: [["sparkle", "Hmph without the storm", "The Hmph emote no longer has a storm cloud over your head."]],
  },
  {
    version: "0.9.5",
    items: [
      ["sparkle", "Six new emotes", "Moonwalk, Chicken Dance, Floss, The Worm, Noodle Arms and Hmph, each with its own effects. Playing them needs the new Com Client version."],
      ["shirt", "Five items were missing here", "Bubbles aura, Thorn ring, Smoke ring, the Wave name tag and the Moon icon are in the Locker now."],
    ],
  },
  {
    version: "0.9.4",
    items: [["sparkle", "Four emotes are gone", "Crowd Clap, Robot Moves, Conductor and Victory Spin were removed."]],
  },
  {
    version: "0.9.3",
    items: [
      ["sparkle", "Black looks black", "The Black square in Settings, Appearance is black now, not white."],
      ["gear", "Quieter clicks", "Button sounds start at the lowest volume. Settings, Sounds turns them up."],
    ],
  },
  {
    version: "0.9.2",
    items: [
      ["user", "Every account keeps its own look", "Switching accounts no longer carries over cosmetics, status or shield from the one before."],
    ],
  },
  {
    version: "0.9.1",
    items: [
      ["sparkle", "Your locker in the browser", "Settings, Website: see your points, buy cosmetics and change your outfit on comclient.xyz."],
      ["chat", "Discord linking works again", "Getting a code, blocking and reporting players had stopped working in the launcher."],
    ],
  },
  {
    version: "0.9.0",
    items: [
      ["chat", "Status above your name", "Pick a picture and write a short text. Everyone with the new Com Client version sees it."],
      ["sparkle", "Your own outfits", "The preset sets are gone. Save up to 12 looks of your own, each with a picture of you."],
      ["user", "Your skin everywhere", "Necklaces, Mini You and saved outfits show you, not a stranger."],
      ["gift", "17 new name icons", "A cat, a rocket, a clover, a controller and more, four of them animated in game."],
    ],
  },
  {
    version: "0.8.9",
    items: [
      ["link", "Link your Discord", "The Discord button on the left gives you the code that links your account, on every page."],
      ["chat", "Chats stay in place", "Opening a chat no longer pushes the whole window up."],
      ["download", "Import button back in view", "Copying settings from another launcher fits in narrow windows and longer languages."],
    ],
  },
  {
    version: "0.8.8",
    items: [
      ["lock", "Safer imports", "Zipped instances never bring sign-ins, and mods from one stay off until you tick them."],
      ["check", "Keybinds for 1.8.9", "Bringing your settings from a newer profile into a 1.8.9 one keeps your keybinds."],
    ],
  },
  {
    version: "0.8.7",
    items: [
      ["download", "Importing works for everyone", "Finds instances on other drives and from more launchers, and takes zipped instances too. Keybinds move between 1.8.9 and new versions."],
      ["check", "Only what fits comes along", "Mods for another loader or Minecraft version stay behind, and the launcher tells you which ones."],
      ["box", "Modpacks for every version", "Modrinth packs for 26.3, 1.21.4 and 1.21.11 install now."],
    ],
  },
  {
    version: "0.8.6",
    items: [
      ["sparkle", "Your skin on more cards", "Orbits, overlays, trails and auras show on your own player before you pick one."],
      ["user", "Name tag above your head", "On the Play tab your name sits right above your player, also with a hat or halo."],
    ],
  },
  {
    version: "0.8.5",
    items: [
      ["sparkle", "Pets that follow you", "37 pets walk behind you in game: penguin, corgi, capybara, a reindeer with a glowing nose and many more."],
      ["shirt", "Buddies", "The small pets on your shoulder are called Buddies now. You keep everything you own."],
      ["sparkle", "New: overlays and orbits", "Glints, flames or frost over your whole body, and hearts, planets or snowflakes that circle you."],
      ["sparkle", "Mini You", "A small you in your own skin: it walks behind you, sits on your shoulder or head, or hangs from a chain."],
      ["play", "New emotes, auras and trails", "19 emotes, 20 auras and 10 trails, each with its own preview."],
      ["sparkle", "Happy New Year", "From December 26 to January 10: Midnight Top Hat, 2027 Glasses, Lucky Pig, rockets and the Rocket Launch emote."],
      ["play", "Emotes without gaps", "Elbows, knees and the waist close when an emote bends them."],
      ["link", "Our Discord is open", "Join from Settings, then link your account for your roles."],
      ["users", "Two buttons on your status", "Your Discord status shows Download Com Client and Join our Discord."],
    ],
  },
  {
    version: "0.8.3",
    items: [
      ["lock", "Safer profiles", "Shared and exported profiles never hold your sign-ins, and codes from others can't bring programs without asking you. Shared a profile before? Remove Com Client's access in your Microsoft and Spotify account and sign in again."],
      ["sparkle", "Sharper name icons", "All name icons are redrawn with more detail."],
    ],
  },
  {
    version: "0.8.2",
    items: [["sparkle", "Pixel shades", "The black pixel shades look like before again."]],
  },
  {
    version: "0.8.1",
    items: [
      ["image", "Minecraft worlds behind you", "Locker → Background: stand in a meadow, a cherry grove, the Nether and six more places, built from your own Minecraft's blocks. Drag to look around, up and down."],
      ["play", "Emotes you can see", "Every emote card shows your own skin doing it, with its props. Point at one and it moves."],
      ["check", "Weekly tasks", "Three tasks every week for extra points, like playing on a server with a friend: Locker → your points."],
    ],
  },
  {
    version: "0.8.0",
    items: [
      ["image", "Menu backgrounds", "The game's rendered block worlds are in the launcher now, with moving animals and a slow camera flight: Settings → Menu background."],
      ["sparkle", "New themes", "Midnight, Violet, Crimson, Forest, Ocean, Rose and Amber, the same colors as in the game's menus."],
      ["sparkle", "Cosmetics in HD", "All capes, wings, hats, pets and shields in the Locker look like in the game now."],
      ["play", "More FPS", "ImmediatelyFast joins the performance mods, and the launcher rests while you play."],
    ],
  },
  {
    version: "0.6.45",
    items: [
      ["globe", "Deutsch, Español, Français", "The launcher speaks German, Spanish and French now. Pick your language in Settings → Appearance."],
      ["edit", "Screenshot editor", "Edit a screenshot in the Gallery: crop it, draw arrows, boxes and text, blur names or coordinates, then save a copy or share it."],
    ],
  },
  {
    version: "0.6.44",
    items: [
      ["play", "Several games at once", "Play another profile (or another account) while one is running: each game shows in the launch bar with its own stop button."],
      ["wrench", "Checks your mods before playing", "Missing mods, the same mod twice, mods for another Minecraft version and Forge mods are found before the game starts, each with a one-click fix."],
      ["link", "Desktop shortcuts", "Profiles → Desktop shortcut puts an icon on your desktop that starts that profile straight away."],
      ["folder", "Storage", "See how much space every profile, world and the game files take, and clean up old logs, crash reports and unused versions."],
      ["plus", "Install in several profiles", "The arrow next to Install on Mods → Discover installs a mod in more than one profile at once."],
    ],
  },
  {
    version: "0.6.36",
    items: [
      ["sparkle", "Crystal PvP cape", "A new animated cape: DTAP, QD and TRIPPLE TAP scrolling down with end crystals in between."],
      ["sparkle", "Owl fixed", "The owl pet's eyes look like eyes again."],
    ],
  },
  {
    version: "0.6.22",
    items: [
      ["play", "You, as others see you", "The Play tab shows your skin wearing your cape, wings, hat, halo, aura and pet, with your name in its name tag style."],
      ["check", "Picks save themselves", "Anything you own is worn as soon as you pick it in the Locker, and the game picks it up within half a minute, even while it's running."],
      ["sparkle", "Today's deal, pictured", "The daily deal in the Locker shows the item itself instead of just its name."],
    ],
  },
  {
    version: "0.6.21",
    items: [
      ["sparkle", "Christmas look", "Snow falling over the launcher, fairy lights along the top and a Santa hat on the logo. Turn it off in Settings if you like it plain."],
      ["shirt", "Pets in 3D", "Your pet now sits on (or flies beside) your shoulder in the Locker preview, with the game's own model and texture."],
    ],
  },
  {
    version: "0.6.20",
    items: [
      ["gift", "Gifts", "Buy a cosmetic for a friend with your points: pick it in the Locker and press Gift. They own it right away and see who it's from."],
      ["sparkle", "Pets and name tags in the Locker", "Pets and name tag styles are now in the launcher's Locker too, and saving here no longer takes off your pet or name style."],
      ["shirt", "Christmas items and Com Client capes", "Santa hat, reindeer antlers, holly wreath, snowfall aura, frost and candy cane wings, and the animated Com Client capes, all in 3D."],
    ],
  },
  {
    version: "0.6.19",
    items: [["clock", "Play time graphs", "See how long you played each day and each week on the Profiles page, for all profiles or just one."]],
  },
  {
    version: "0.6.18",
    items: [["sparkle", "Points coin", "Points now have their own gold coin everywhere: Locker, prices and the daily deal."]],
  },
  {
    version: "0.6.17",
    items: [
      ["sparkle", "Daily deal", "One cosmetic is 30% off every day. You'll find it at the top of the Locker."],
      ["clock", "Daily reward", "Claim points every day in the game's main menu. The longer your streak, the more you get."],
    ],
  },
  {
    version: "0.6.16",
    items: [["users", "Invite button", "Copy your invite link straight from the Friends page or the Locker."]],
  },
  {
    version: "0.6.15",
    items: [
      ["sparkle", "Points and unlocks", "Earn points by playing, with a daily streak bonus and by inviting friends, then unlock wings, halos, hats, auras and capes in the Locker. A few capes stay free."],
      ["users", "Invite friends", "Your own invite link is in the Locker: you get points when a friend joins with it and plays an hour, and so do they."],
    ],
  },
  {
    version: "0.6.14",
    items: [
      ["bug", "Crashes explained", "When Minecraft crashes, the popup now says what most likely went wrong and what to do, in plain words."],
      ["sparkle", "Quick tour", "New players get three short steps on the first start: sign in, pick a profile, open the Locker."],
    ],
  },
  {
    version: "0.6.13",
    items: [
      ["download", "Bring your old setup", "Profiles → Import → From another launcher: pick an instance from Modrinth App, NoRisk, Lunar, Feather, Prism, CurseForge, ATLauncher, GDLauncher or the Minecraft Launcher, choose what to bring (settings, servers, worlds, packs, shaders, mods) and it becomes a new profile."],
      ["shirt", "Ears in real fur colors", "Cat and dog ears now come in white, cream, golden, ginger, brown, dark brown, grey and black, and the cat ears' pink inside faces the right way."],
    ],
  },
  {
    version: "0.6.12",
    items: [
      ["download", "Import anything", "Profiles → Import (or Mods → Modpacks): drop a .mrpack or .ccprofile on the launcher, pick it, or paste a Modrinth link. You see what it is before it installs."],
    ],
  },
  {
    version: "0.6.11",
    items: [
      ["shirt", "Locker: wings and dog ears", "Wings now sit right on your back, and the dog ears are new: floppy, with pink inside."],
    ],
  },
  {
    version: "0.6.10",
    items: [
      ["user", "Steve when signed out", "Without an account (or without a skin) Home and the Locker show Steve instead of an empty spot."],
    ],
  },
  {
    version: "0.6.9",
    items: [
      ["shirt", "Wings fixed", "In the Locker the wings now sit right on your back, like in game."],
    ],
  },
  {
    version: "0.6.8",
    items: [
      ["bolt", "Faster", "The launcher loads a third of what it did at start, and the game files are checked while the splash is still showing, so Play starts sooner."],
    ],
  },
  {
    version: "0.6.7",
    items: [
      ["flag", "Report and block", "Hover a message in Friends to report it to the Com Client staff, or block someone from the chat header. Blocks work in game and on the website too."],
    ],
  },
  {
    version: "0.6.6",
    items: [
      ["download", "New update screen", "Updates now show a progress ring, download speed, time left and what's new, with Try again if something goes wrong."],
      ["sparkle", "Discord", "Your Discord status has a Download Com Client button now."],
    ],
  },
  {
    version: "0.6.5",
    items: [["sparkle", "Wings fixed in the Locker", "The wings now sit on your back and spread out like in the game, instead of floating flat away from you."]],
  },
  {
    version: "0.6.4",
    items: [
      ["play", "Starts faster", "The launcher checks and downloads the game files in the background and remembers what it already checked, so Play starts right away."],
      ["refresh", "Mod updates", "When your mods, resource packs or shaders have updates, the Mods tab shows how many and the launch bar has an Update all button."],
    ],
  },
  {
    version: "0.6.3",
    items: [
      ["sparkle", "Locker looks like the game", "Wings are held out to the sides and beat like in Com Client, and every wing, halo, hat and aura card shows the same picture as in the game."],
    ],
  },
  {
    version: "0.6.2",
    items: [
      ["sparkle", "Locker fixed", "Cape names and pictures show properly again, and picking one of the official capes works."],
      ["users", "Friends fixed", "Signing in to Com Client no longer fails when the page loads or while the game is running."],
    ],
  },
  {
    version: "0.6.1",
    items: [
      ["terminal", "Logs window", "A separate window with the game's log (colors, filters, search), its memory and CPU, and one-click upload to mclo.gs. Turn it on in Settings, or open it from the Logs page."],
    ],
  },
  {
    version: "0.6.0",
    items: [
      ["image", "Gallery", "Every screenshot from all your profiles in one grid: open, copy, share or delete them."],
      ["film", "Replays", "Your ReplayMod recordings, with a Watch button that starts the game straight into one."],
      ["users", "Friends", "Who's online and on which server, Join them with one click, and chat right from the launcher."],
      ["box", "Modpacks", "Mods → Modpacks: install a whole Modrinth modpack as a new profile in one click."],
      ["sparkle", "Locker", "Browse and wear capes, wings, halos, hats and auras, tried on your own skin in 3D. All free for now."],
      ["bolt", "Auto-optimise", "On the Profiles page: checks your PC and picks the memory, performance mods and video settings."],
    ],
  },
  {
    version: "0.5.1",
    items: [["edit", "Rename profiles", "Click a profile's name (or Rename) on the Profiles page, or double-click it in the list, then type the new name."]],
  },
  {
    version: "0.5.0",
    items: [
      ["layers", "Profiles", "A new Profiles page: names, Minecraft block or item icons (or your own picture), duplicate, export and import."],
      ["globe", "Quick join", "Pin servers to a profile. They sit next to PLAY: one click starts the game and joins."],
      ["clock", "Play time", "Total hours, time per profile, your last sessions and the past two weeks."],
      ["sparkle", "Custom color", "Pick any accent color you like in Settings → Appearance."],
      ["min", "Tray", "While you play, the launcher waits in the system tray and comes back when you quit."],
      ["volume", "Sounds", "Soft click and hover sounds, the same as in game. Switch them off in Settings."],
    ],
  },
];

const KEY = "seenVersion";

export default function WhatsNew({ version }: { version: string }) {
  const [items, setItems] = useState<[string, string, string][] | null>(null);
  useEffect(() => {
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(KEY);
      localStorage.setItem(KEY, version);
    } catch {
      return;
    }
    // a brand-new install doesn't need a list of changes; an update does
    if (seen === version || (seen === null && localStorage.getItem("look") === null)) return;
    // everything since the version you had, so a skipped update isn't lost
    const num = (v: string) => v.split(".").reduce((n, x) => n * 1000 + (parseInt(x) || 0), 0);
    const from = seen;
    const own = CHANGELOG.filter((c) => (from ? num(c.version) > num(from) && num(c.version) <= num(version) : c.version === version));
    if (own.length) {
      setItems(own.flatMap((c) => c.items).slice(0, 10));
      return;
    }
    // no hand-written list: the notes of the GitHub release ("Title: text" lines)
    api
      .releaseNotes(version)
      .then((lines) => {
        if (!lines.length) return;
        setItems(
          lines.map((l) => {
            const i = l.indexOf(": ");
            return i > 0 && i < 48 ? ["sparkle", l.slice(0, i), l.slice(i + 2)] : ["sparkle", l, ""];
          }),
        );
      })
      .catch(() => {});
  }, [version]);
  if (!items) return null;
  const close = () => setItems(null);
  return (
    <Modal title={"What's new in " + version} onClose={close} width={520}>
      <div className="whatsnew">
        {items.map(([icon, title, text]) => (
          <div key={title} className="wn-item">
            <span className="wn-icon">
              <Icon name={icon} size={17} />
            </span>
            <div>
              <b>{title}</b>
              {text && <p>{text}</p>}
            </div>
          </div>
        ))}
      </div>
      <div className="block-foot">
        <span className="grow" />
        <button className="btn primary" onClick={close}>
          Nice <Icon name="arrowRight" size={13} />
        </button>
      </div>
    </Modal>
  );
}
