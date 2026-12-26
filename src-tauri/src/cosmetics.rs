//! Cosmetics shop + locker: the catalogue (same as the mod's Locker), textures for the 3D preview, and equipping
//! (saved on the Com Client server so others see it, and in every profile's Com Client config so the game agrees).

use anyhow::{anyhow, bail, Result};
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::Read;

use crate::client;
use crate::paths::Paths;
use crate::social;
use crate::store::{self, Account, Profiles};

/// Ids and names, in the order the mod's Locker shows them.
const WINGS: &[(&str, &str)] = &[
    ("heaven", "Heaven"), ("purple", "Purple"), ("dragon", "Dragon"), ("devil", "Devil"), ("blue_dragon", "Blue Dragon"),
    ("frost", "Frost"), ("candy_cane", "Candy Cane"), ("snowflake", "Snowflake"), ("golden", "Golden"), ("celestial", "Celestial"),
    ("seraph", "Seraph"), ("void", "Void"), ("phoenix", "Phoenix"), ("monarch", "Monarch"), ("morpho", "Morpho"),
    ("pixie", "Pixie"), ("bat", "Bat"), ("emerald", "Emerald Drake"),
    ("crystal", "Crystal Shards"), ("flame", "Flame Wings"), ("leaf", "Leafwing"), ("bone", "Bone Wings"), ("peacock", "Peacock"),     ("rose_fairy", "Rose Fairy"), ("lilac_fairy", "Lilac Fairy"), ("mint_fairy", "Mint Fairy"),
    ("angel_mini", "Little Angel"), ("cherub", "Cherub"), ("dragonling", "Dragonling"), ("imp", "Imp Wings"), ("ladybug", "Ladybug"), ("luna_moth", "Luna Moth"), ("raven", "Raven"), ("snowy_owl", "Snowy Owl"), ("neon", "Neon Circuit"), ("venom", "Venom Drake"), ("sakura_wings", "Sakura Butterfly"), ("glasswing", "Glasswing"), ("archangel", "Archangel"), ("nebula_wings", "Nebula"), ("storm", "Storm Wings"), ("elder_dragon", "Elder Dragon"), ("sunfire", "Sunfire Drake"), ("emperor", "Emperor Butterfly"),
    ("sparrow", "Sparrow"), ("baby_bat", "Baby Bat"), ("honeybee", "Honeybee"), ("sky_fairy", "Sky Fairy"), ("flamingo", "Flamingo"), ("autumn", "Autumn"), ("galaxy_drake", "Galaxy Drake"), ("jade", "Jade Butterfly"), ("ocean_wings", "Ocean Butterfly"), ("thunderbird", "Thunderbird"), ("abyss", "Abyss Dragon"), ("aurora_butterfly", "Aurora Butterfly"),
    ("amethyst_shards", "Amethyst Shards"), ("ruby_shards", "Ruby Shards"), ("soul_flame", "Soul Flame Wings"), ("void_flame", "Void Flame Wings"), ("inferno", "Inferno Wings"), ("cherry_leaf", "Cherry Leafwing"), ("maple_leaf", "Maple Leafwing"), ("golden_peacock", "Golden Peacock"), ("sun_fairy", "Tiny Sun Fairy"), ("ocean_fairy", "Ocean Fairy"), ("royal_fairy", "Grand Royal Fairy"),
    ("xmas_angel", "Christmas Angel"), ("gingerbread_wings", "Gingerbread Wings"), ("cardinal", "Cardinal"), ("northern_lights", "Northern Lights"), ("holly_moth", "Holly Moth"), ("snow_drake", "Snow Drake"), ("ice_crystal", "Ice Crystal Wings"), ("holly_leaf", "Holly Leafwing"), ("frosted_fairy", "Frosted Fairy"),     ("glow_pixie", "Glow Pixie"), ("ember_moth", "Ember Moth"), ("prism_mini", "Prism Wings"), ("frost_sprite", "Frost Sprite"), ("neon_imp", "Neon Imp"), ("pocket_galaxy", "Pocket Galaxy"), ("goldfinch", "Goldfinch"), ("bumblebee", "Bumblebee"), ("dewdrop", "Dewdrop"), ("lava_bat", "Lava Bat"), ("aurora_glass", "Aurora Glass"), ("phantom", "Phantom"), ("solar_flare", "Solar Flare"), ("starborn", "Starborn Seraph"), ("void_monarch", "Void Monarch"), ("thunder_drake", "Thunder Drake"),
    ("paper_plane", "Paper Plane"), ("pearl_dragon", "Pearl Dragon"), ("blossom_drake", "Blossom Drake"), ("clockwork_drake", "Clockwork Drake"), ("magma_shards", "Magma Shards"), ("macaw", "Macaw"), ("midnight_lace", "Midnight Lace"), ("shadow_wings", "Shadow Wings"), ("watcher_wings", "Watcher Wings"), ("plasma_wings", "Plasma Wings"), ("kraken_wings", "Kraken Wings"), ("reaper_wings", "Reaper Wings"), ("blade_wings", "Blade Wings"), ("mecha_wings", "Mecha Wings"), ("blood_wings", "Blood Wings"), ("bolt_wings", "Lightning Bolts"), ("bone_hands", "Skeleton Hands"), ("eclipse_wings", "Eclipse Wings"), ("spider_wings", "Spider Legs"), ("glitch_wings", "Glitch Wings"), ("koi_fins", "Koi Fins"), ("neon_feathers", "Neon Feathers"), ("thorn_wings", "Thorn Roses"), ("rune_shards", "Rune Shards"),
    ("monstera_bloom", "Monstera Bloom"), ("porcelain_wings", "Blue Porcelain"), ("origami_wings", "Origami Wings"), ("clock_hands", "Clockhand Wings"), ("thundercloud", "Thundercloud"), ("coral_reef", "Coral Reef"), ("candy_glass", "Candy Glass"), ("moon_phases", "Moon Phases"), ("stitched_leather", "Stitched Leather"), ("holo_foil", "Holo Foil"), ("snow_dove", "Snow Dove"), ("snow_lace", "Snow Lace Fairy"), ("opal_glass", "Opal Glass"), ("icy_dragon", "Icy Dragon"), ("snowstorm_wings", "Snowstorm Wings"), ("golden_angel", "Golden Angel"), ("ruby_glass", "Ruby Glass"), ("void_wyvern", "Void Wyvern"),
];
const HALOS: &[(&str, &str)] = &[("ring", "Glowing ring"), ("double", "Double ring"), ("crown", "Spiked crown"), ("orbit", "Orbit sparks"), ("wreath", "Holly wreath"),
    ("thorns", "Thorn ring"), ("smoke", "Smoke ring")];
const HATS: &[(&str, &str)] = &[
    ("crown", "Crown"), ("cat_ears", "Cat ears"), ("dog_ears", "Dog ears"), ("fox_ears", "Fox ears"), ("bunny_ears", "Bunny ears"), ("elf_ears", "Elf ears"), ("demon_ears", "Demon ears"), ("santa", "Santa hat"), ("antlers", "Reindeer antlers"), ("bunny_hat", "Bunny hat"), ("axolotl_hat", "Axolotl hat"), ("frog_hat", "Frog hat"), ("fire_horns", "Fire horns"), ("headband_com", "COM headband"), ("headband_gg", "GG headband"), ("headband_pvp", "PVP headband"), ("headband_ez", "EZ headband"), ("headband_mvp", "MVP headband"), ("headband_rainbow", "Rainbow LOL headband"), ("headband_ninja", "Ninja headband"), ("bow_white", "White bow"), ("double_bow_white", "White double bow"), ("bow_pink", "Pink bow"), ("double_bow_pink", "Pink double bow"), ("bow_black", "Black bow"), ("double_bow_black", "Black double bow"), ("bow_red", "Red bow"), ("double_bow_red", "Red double bow"), ("bow_blue", "Blue bow"), ("double_bow_blue", "Blue double bow"), ("bow_purple", "Purple bow"), ("double_bow_purple", "Purple double bow"), ("koala_hat", "Koala hat"), ("bandana_fire_white", "Fire bandana (white)"), ("bandana_fire_black", "Fire bandana (black)"), ("bandana_fire_red", "Inferno bandana"), ("bandana_fire_blue", "Blue flame bandana"), ("bandana_fire_toxic", "Toxic flame bandana"), ("bandana_fire_purple", "Soulfire bandana"), ("bandana_galaxy", "Galaxy bandana"), ("bandana_stars", "Starry bandana"), ("bandana_aurora", "Aurora bandana"), ("bandana_lava", "Lava bandana"), ("bandana_ocean", "Ocean wave bandana"), ("bandana_lightning", "Thunder bandana"), ("bandana_matrix", "Code rain bandana"), ("bandana_neon", "Neon bandana"), ("bandana_sakura", "Sakura bandana"), ("bandana_frost", "Snowfall bandana"), ("bandana_gg", "GG fire bandana"), ("bandana_ez", "EZ flame bandana"), ("bandana_pvp", "PVP inferno bandana"), ("bandana_mvp", "MVP gold bandana"), ("bandana_toxic", "1V1 toxic bandana"), ("bandana_king", "KING bandana"), ("bandana_glitch", "GLITCH bandana"), ("bandana_noob", "NOOB bandana"),
    ("bandana_rainbow", "Rainbow bandana"), ("bandana_camo", "Camo bandana"), ("bandana_ice", "Ice crystal bandana"), ("bandana_sunset", "Sunset bandana"), ("bandana_ender", "Ender bandana"), ("bandana_candy", "Candy stripe bandana"), ("bandana_gold", "Golden shine bandana"), ("bandana_hearts", "Hearts bandana"), ("bow_green", "Green bow"), ("double_bow_green", "Green double bow"), ("bow_yellow", "Yellow bow"), ("double_bow_yellow", "Yellow double bow"), ("bow_orange", "Orange bow"), ("double_bow_orange", "Orange double bow"), ("bow_cyan", "Cyan bow"), ("double_bow_cyan", "Cyan double bow"),
    ("bandana_checker", "Checkered bandana"), ("bandana_zebra", "Zebra bandana"), ("bandana_aqua", "Aqua wave bandana"), ("bandana_snow", "Snowy night bandana"), ("bow_gold", "Gold bow"), ("double_bow_gold", "Gold double bow"), ("bow_lavender", "Lavender bow"), ("double_bow_lavender", "Lavender double bow"), ("bow_mint", "Mint bow"), ("double_bow_mint", "Mint double bow"), ("bow_brown", "Brown bow"), ("double_bow_brown", "Brown double bow"),
    ("top_hat", "Top hat"), ("witch_hat", "Witch hat"), ("viking_helmet", "Viking helmet"), ("chef_hat", "Chef hat"), ("propeller_cap", "Propeller cap"), ("party_hat", "Party hat"), ("headphones", "Headphones"), ("flower_crown", "Flower crown"), ("cowboy_hat", "Cowboy hat"), ("grad_cap", "Graduation cap"), ("mushroom_cap", "Mushroom cap"), ("antennae", "Alien antennae"), ("star_orbit", "Orbiting stars"),
    ("elf_hat", "Elf hat"), ("tree_hat", "Christmas tree hat"), ("present_hat", "Present hat"), ("winter_beanie", "Winter beanie"), ("earmuffs", "Earmuffs"), ("holly_headband", "Holly headband"), ("candle_crown", "Candle crown"), ("bandana_xmas", "Christmas bandana"), ("bandana_lights", "Fairy lights bandana"),
    ("wizard_hat", "Wizard hat"), ("pirate_hat", "Pirate hat"), ("neon_visor", "Neon visor"), ("beret", "Beret"),
    ("floating_candle", "Floating candle"), ("dino_hood", "Dino hood"), ("ice_crown", "Ice crown"), ("samurai_helmet", "Samurai helmet"), ("sombrero", "Sombrero"), ("jester_hat", "Jester hat"), ("cat_headphones", "Cat headphones"), ("ram_horns", "Ram horns"), ("unicorn_horn", "Unicorn horn"), ("shark_hat", "Shark hat"), ("rubber_duck", "Rubber duck"), ("detective_hat", "Detective hat"), ("laurel_wreath", "Golden laurel wreath"),
    ("mini_you_head", "Mini You on your head"), ("moose_antlers", "Snowy moose antlers"), ("snow_cloud_hat", "Snow cloud"), ("twin_pom_beanie", "Twin pompom beanie"), ("bear_beanie", "Bear beanie"), ("beanie_headphones", "Beanie with headphones"), ("trapper_hat", "Lumberjack trapper hat"), ("daisy_bucket_hat", "Daisy bucket hat"), ("backwards_cap", "Backwards cap"), ("cherry_straw_hat", "Cherry straw hat"), ("pancake_stack", "Pancake stack"), ("sleepy_cap", "Sleepy night cap"), ("fried_egg_hat", "Fried egg"), ("bubble_tea_hat", "Bubble tea topper"), ("sunflower_wreath", "Sunflower wreath"), ("amethyst_horns", "Amethyst horns"), ("shattered_horns", "Shattered emerald horns"), ("candle_ring", "Floating candle ring"), ("obsidian_halo", "Obsidian halo"), ("nordic_beanie", "Nordic snowflake beanie"), ("zigzag_beanie", "Retro zigzag beanie"), ("velvet_santa", "Frosty velvet Santa hat"), ("snowstorm_crown", "Snowstorm crown"), ("snow_globe_hat", "Snow globe hat"), ("gingerbread_hat", "Gingerbread house hat"), ("traffic_cone", "Traffic cone"), ("paper_boat", "Paper boat"), ("knight_helm", "Knight helm"), ("astronaut_helmet", "Astronaut helmet"), ("snail_hat", "Snail rider"), ("feather_fedora", "Feather fedora"), ("aviator_cap", "Aviator cap"), ("cactus_hat", "Potted cactus"),
    ("midnight_top_hat", "Midnight Top Hat"),
];
const AURAS: &[(&str, &str)] = &[("sparkles", "Orbit sparkles"), ("embers", "Rising embers"), ("helix", "Helix"), ("snow", "Snowfall"), ("bubbles", "Bubbles"),
    ("trail_stars", "Star trail"), ("trail_petals", "Petal trail"), ("trail_snow", "Snow trail"), ("trail_hearts", "Heart trail"), ("trail_cape", "Cape trail"),
    ("ice_butterflies", "Ice butterflies"), ("first_snow", "First snow"), ("golden_hearts", "Golden hearts"), ("moonlit_hearts", "Moonlit hearts"), ("sakura_swirl", "Sakura swirl"), ("ki_burst", "Ki burst"), ("inferno_rings", "Inferno rings"), ("storm_crackle", "Storm crackle"), ("rune_ring", "Rising runes"), ("heartbeat", "Heartbeat"), ("firefly_night", "Firefly night"), ("twin_stars", "Twin stars"), ("galaxy_disc", "Galaxy disc"), ("rain_shower", "Rain shower"), ("light_crown", "Crown of light"), ("autumn_whirl", "Autumn whirl"), ("halo_rings", "Halo rings"), ("aurora_veil", "Aurora veil"), ("pixel_cubes", "Pixel cubes"), ("little_planets", "Little planets"),
];
/// Walk trails: their own slot (an aura and a trail at the same time).
const TRAILS: &[(&str, &str)] = &[("trail_stars", "Star trail"), ("trail_petals", "Petal trail"), ("trail_snow", "Snow trail"),
    ("trail_hearts", "Heart trail"), ("trail_cape", "Cape trail"), ("trail_footprints", "Glowing footprints"), ("trail_frost", "Frost steps"),
    ("trail_embers", "Ember sparks"), ("trail_pixel_hearts", "Pixel hearts"), ("trail_stardust", "Stardust"), ("trail_rainbow", "Rainbow ribbon"),
    ("trail_fireworks", "New Year fireworks"), ("trail_love", "Love letters"), ("trail_lightning", "Lightning sparks"),
    ("trail_bubbles", "Bubbles"), ("trail_notes", "Music notes"), ("trail_leaves", "Autumn leaves"), ("trail_void", "Void rift"),
    ("trail_coins", "Gold coins"), ("trail_fire", "Fire (duo)"), ("trail_ice", "Ice (duo)"),
    ("trail_comet", "Comet"), ("trail_ink", "Ink drops"), ("trail_paws", "Paw prints"), ("trail_confetti", "Confetti"), ("trail_blooms", "Flower blooms"), ("trail_pixel_fire", "Pixel fire"), ("trail_wisps", "Ghost wisps"), ("trail_piano", "Piano steps"), ("trail_sleigh", "Sleigh tracks"), ("trail_ripples", "Water ripples"),
];
/// Face items (glasses, masks) and back items (swords, guitar, jetpack...): their own slots.
const FACES: &[(&str, &str)] = &[("sunglasses", "Gold aviators"), ("heart_glasses", "Heart glasses"), ("pixel_shades", "Pixel shades"), ("ninja_mask", "Ninja mask"), ("monocle", "Monocle"), ("ski_goggles", "Ski goggles"),
    ("eye_patch", "Eye patch"), ("vr_headset", "VR headset"), ("kitsune_mask", "Fox mask"), ("star_glasses", "Star glasses"), ("glasses_3d", "3D glasses"), ("oni_mask", "Oni mask"), ("skull_mask", "Skull mask"),
    ("glowing_red_nose", "Glowing red nose"), ("curly_santa_beard", "Big curly Santa beard"), ("star_plaster", "Star plaster"), ("googly_glasses", "Googly eye glasses"), ("heart_eyes", "Heart eyes"), ("reading_glasses", "Round reading glasses"), ("chrome_visor", "Chrome sunset visor"), ("eye_flower", "Eye bloom"), ("handlebar_moustache", "Grand handlebar moustache"), ("cheek_bow", "Satin cheek bow"), ("heart_bubble_glasses", "Heart bubble glasses"), ("snorkel_mask", "Snorkel mask"), ("kitten_whiskers", "Kitten nose and whiskers"), ("bubblegum_bubble", "Bubblegum bubble"),
    ("glasses_2027", "2027 Glasses"),
];
/// Necklaces: the Neck slot (worn with a back item).
const NECKS: &[(&str, &str)] = &[("gold_chain", "Gold chain"), ("diamond_chain", "Diamond chain"), ("pendant", "Amethyst pendant"), ("dog_tag", "Dog tags"),
    ("red_scarf", "Striped scarf"), ("bell_collar", "Bell collar"), ("medal", "Gold medal"),
    ("mini_you_charm", "Mini You charm"), ("snowflake_scarf", "Snowflake scarf"), ("sunset_scarf", "Sunset cable scarf"), ("pearl_necklace", "Pearl necklace"), ("dawn_crystal", "Dawn crystal pendant"), ("paisley_bandana", "Desert paisley bandana"), ("neck_headphones", "Mint neck headphones"), ("flower_lei", "Island flower lei"), ("coach_whistle", "Coach whistle"), ("fairy_light_garland", "Fairy light garland"), ("polka_bowtie", "Polka dot bow tie"),
];
const BACKS: &[(&str, &str)] = &[("katana", "Katana"), ("guitar", "Guitar"), ("jetpack", "Jetpack"), ("quiver", "Quiver"), ("backpack", "Backpack"), ("twin_swords", "Twin diamond swords"),
    ("scythe", "Scythe"), ("magic_staff", "Magic staff"), ("surfboard", "Surfboard"), ("teddy_backpack", "Teddy backpack"), ("windup_key", "Wind-up key"), ("ufo_balloon", "UFO balloon"), ("heart_balloon", "Heart balloon"), ("star_balloon", "Star balloon"), ("ghost_balloon", "Ghost balloon"), ("shadow_shards", "Shadow shards"),
    ("fish_tank_pack", "Fish tank backpack"), ("grand_back_bow", "Grand satin bow"), ("bamboo_pack", "Bamboo and little panda"), ("frost_greatsword", "Frost rune greatsword"), ("butterfly_net", "Butterfly net"), ("cello_back", "Cello"), ("retro_rocket_pack", "Retro rocket pack"), ("rainbow_cloud_pack", "Rainbow cloud pack"), ("honey_pot_pack", "Honey pot"), ("peak_snowboard", "Night peak snowboard"), ("shoulder_cat", "Sleeping cat"), ("sunflower_back", "Giant sunflower"),
];
const OVERLAYS: &[(&str, &str)] = &[
    ("glint_aurora", "Aurora glint"), ("glint_sunrise", "Sunrise glint"), ("glint_frost", "Frost glint"), ("glint_royal", "Royal glint"), ("glint_gold", "Golden glint"), ("glint_clover", "Clover glint"), ("glint_cherry", "Cherry glint"), ("glint_galaxy", "Galaxy glint"), ("glint_opal", "Opal glint"), ("glint_festive", "Festive glint"), ("slime_coat", "Slime Coat"), ("honey_drip", "Honey Drip"), ("creeping_frost", "Creeping Frost"), ("crackling_bolts", "Crackling Bolts"), ("gentle_flames", "Gentle Flames"), ("water_flow", "Flowing Water"), ("blooming_vines", "Blooming Vines"), ("galaxy_veil", "Galaxy Veil"), ("live_circuit", "Live Circuit"), ("molten_cracks", "Molten Cracks"), ("drifting_petals", "Drifting Petals"), ("gold_glitter", "Golden Glitter Lines"),
    ("glint_midnight", "Midnight glint"),
];
const ORBITS: &[(&str, &str)] = &[
    ("orbit_cards", "Card Trick"), ("orbit_coins", "Star Coins"), ("orbit_gems", "Royal Gems"), ("orbit_planets", "Tiny Solar System"), ("orbit_books", "Whispering Books"), ("orbit_frostflies", "Frost Butterflies"), ("orbit_notes", "Floating Melody"), ("orbit_swords", "Guardian Blades"), ("orbit_snowflakes", "Snow Crystals"), ("orbit_candy_canes", "Candy Cane Carousel"), ("orbit_moon_pearls", "Moonlight Pearls"), ("orbit_abyss_pearls", "Midnight Pearls"), ("orbit_fire_rods", "Burning Rods"), ("orbit_rings", "Throwing Rings"), ("orbit_hearts", "Pixel Hearts"), ("orbit_keys", "Floating Keycaps"), ("orbit_tickets", "Golden Tickets"), ("orbit_fish", "Reef Friends"),
    ("orbit_rockets", "Firework Rockets"),
];
/// Pets that walk behind you. (PETS below are the Buddies on the shoulder: the server's kind "pet".)
const FOLLOWERS: &[(&str, &str)] = &[
    ("penguin", "Penguin"), ("duckling", "Duckling"), ("corgi", "Corgi"), ("fox", "Fox"), ("calico_cat", "Calico cat"), ("wolf_pup", "Wolf pup"), ("bunny", "Bunny"), ("frog", "Frog"), ("capybara", "Capybara"), ("red_panda", "Red panda"), ("panda_cub", "Panda cub"), ("robo_pup", "Robo pup"), ("dino", "Dino"), ("dragon", "Baby dragon"),
    ("mini_you", "Mini You"), ("mini_you_santa", "Mini You, festive"), ("reindeer", "Glowing Reindeer"), ("polar_cub", "Polar Bear Cub"), ("waddle_snowman", "Waddling Snowman"), ("penguin_chick", "Fluffy Penguin Chick"), ("arctic_fox", "Arctic Fox"), ("ermine", "Royal Ermine"), ("plush_bear", "Plush Bear"), ("moose_calf", "Moose Calf"), ("gingerbread_pup", "Gingerbread Pup"), ("strawberry_calf", "Strawberry Calf"), ("woolly_sheep", "Woolly Sheep"), ("highland_calf", "Highland Calf"), ("garden_hedgehog", "Garden Hedgehog"), ("little_elephant", "Little Elephant"), ("owlet", "Sleepy Owlet"), ("cottage_tortoise", "Cottage Tortoise"), ("moss_golem", "Mossy Golem"), ("jelly_cube", "Jelly Cube"), ("glowcap", "Glowcap"), ("puddle_axolotl", "Puddle Axolotl"),
    ("lucky_pig", "Lucky Pig"),
];
const PETS: &[(&str, &str)] = &[
    ("bee", "Bee"), ("ender_dragon", "Mini Ender Dragon"), ("allay", "Allay"), ("bat", "Bat"), ("parrot", "Parrot"), ("fox", "Fox"), ("cat", "Cat"), ("frog", "Frog"), ("axolotl", "Axolotl"), ("chicken", "Chicken"), ("slime", "Slime"), ("goat", "Goat"), ("lamb", "Lamb"), ("pumpkin_cat", "Pumpkin Cat"), ("koala", "Koala"), ("duck", "Duck"), ("penguin", "Penguin"), ("coin_btc", "Bitcoin"), ("coin_eth", "Ethereum"), ("coin_ltc", "Litecoin"), ("capybara", "Capybara"), ("red_panda", "Red Panda"), ("bunny", "Bunny"), ("owl", "Owl"), ("corgi", "Corgi"), ("panda", "Panda"), ("warden", "Mini Warden"), ("sniffer", "Sniffer"), ("baby_turtle", "Baby Turtle"), ("turtle", "Sea Turtle"), ("creeper", "Mini Creeper"), ("ghast", "Mini Ghast"), ("mooshroom", "Mooshroom Calf"), ("blaze", "Mini Blaze"), ("camel", "Camel"), ("hamster", "Hamster"), ("hedgehog", "Hedgehog"), ("otter", "Otter"), ("sloth", "Sloth"), ("seal", "Seal"), ("shiba", "Shiba Inu"), ("husky", "Husky"), ("black_cat", "Black Cat"), ("white_cat", "White Cat"), ("pig", "Saddled Pig"), ("snail", "Snail"), ("jellyfish", "Jellyfish"), ("dragon_green", "Green Baby Dragon"), ("dragon_gold", "Golden Baby Dragon"), ("dragon_ice", "Ice Baby Dragon"), ("phoenix", "Phoenix"), ("ghost", "Ghost"), ("snowman", "Snowman"),
    ("dragon_red", "Red Baby Dragon"), ("dragon_purple", "Purple Baby Dragon"), ("dragon_shadow", "Shadow Baby Dragon"), ("phoenix_ice", "Ice Phoenix"), ("phoenix_void", "Void Phoenix"), ("jellyfish_blue", "Blue Jellyfish"), ("ghost_pink", "Pink Ghost"), ("ghost_mint", "Mint Ghost"), ("ginger_cat", "Ginger Cat"), ("choco_bunny", "Chocolate Bunny"), ("golden_duck", "Golden Duck"), ("owl_snowy", "Snowy Owl"),
    ("lamb_pink", "Pink Lamb"), ("lamb_blue", "Blue Lamb"), ("hamster_white", "Winter Hamster"), ("ghast_soul", "Soul Ghast"), ("blaze_soul", "Soul Blaze"), ("warden_crimson", "Crimson Warden"), ("turtle_gold", "Golden Turtle"), ("ghost_lilac", "Lilac Ghost"), ("dragon_pink", "Pink Baby Dragon"), ("bunny_gray", "Gray Bunny"),
    ("robot", "Mini Robot"), ("cloud", "Little Cloud"), ("rocket", "Mini Rocket"), ("ufo", "Mini UFO"), ("octopus", "Octopus"), ("mushroom", "Mushroom Buddy"), ("dino", "Baby Dino"), ("pufferfish", "Pufferfish"),
    ("baby_reindeer", "Baby Reindeer"), ("gingerbread_man", "Gingerbread Man"), ("polar_bear", "Polar Bear Cub"), ("xmas_tree", "Little Christmas Tree"), ("present_pal", "Present Pal"), ("snow_fox", "Snow Fox"),
    ("fire_spirit", "Fire Spirit"), ("crystal_golem", "Crystal Golem"), ("space_whale", "Space Whale"), ("bonsai", "Bonsai"),
    ("raccoon", "Raccoon"), ("lion", "Little Lion King"), ("unicorn", "Unicorn"), ("elephant", "Baby Elephant"), ("monkey", "Monkey"), ("crab", "Crab"), ("shark", "Baby Shark"), ("toucan", "Toucan"), ("cactus_pal", "Cactus Pal"), ("boba_pal", "Boba Pal"), ("mini_planet", "Mini Planet"), ("sushi_pal", "Sushi Pal"),
    ("mini_you_sit", "Mini You on the shoulder"), ("gift_critter", "Gift Critter"), ("lights_reindeer", "Fairy Light Reindeer"), ("snow_bunny", "Snow Bunny"), ("gingerbread_snail", "Gingerbread Snail"), ("mini_moose", "Mini Moose"), ("snow_globe", "Snow Globe"), ("cocoa_mug", "Cocoa Mug"), ("squirrel", "Squirrel"), ("fuzzy_bumblebee", "Fuzzy Bumblebee"), ("raven_pal", "Raven"), ("sock_monster", "Sock Monster"), ("cloud_sheep", "Cloud Sheep"), ("campfire_pal", "Campfire Pal"), ("koi_drop", "Koi Drop"), ("dumpling_pal", "Dumpling Pal"), ("paper_crane", "Paper Crane"), ("lantern_spirit", "Lantern Spirit"), ("moon_moth", "Moon Moth"),
    ("midnight_clock", "Midnight Clock"),
];
/// Shield skins (1.21.11: Com Client's own shield texture instead of wood and banners).
const SHIELDS: &[(&str, &str)] = &[
    ("flame", "Flame shield"), ("frost", "Frost shield"), ("galaxy", "Galaxy shield"), ("gold", "Royal Gold shield"), ("sakura", "Sakura shield"), ("dragon", "Dragon Eye shield"), ("heart", "Heart shield"), ("void", "Void portal shield"), ("lava", "Lava shield"), ("ocean", "Ocean shield"), ("aurora", "Aurora shield"), ("lightning", "Thunder shield"),     ("starfield", "Starfield shield"), ("cherry", "Cherry Blossom shield"), ("ember", "Ember shield"), ("deep_sea", "Deep Sea shield"),
    ("comet", "Comet shield"), ("lava_lamp", "Lava Lamp shield"), ("midnight", "Midnight shield"),
    ("fireworks", "Fireworks shield"), ("equalizer", "Equalizer shield"), ("spiral", "Spiral Galaxy shield"), ("fish_tank", "Fish Tank shield"),
    ("xmas_tree", "Christmas Tree shield"), ("gingerbread", "Gingerbread shield"), ("ugly_sweater", "Ugly Sweater shield"), ("fireplace", "Fireplace shield"),
    ("plasma", "Plasma shield"), ("portal", "Portal shield"), ("heartbeat", "Heartbeat shield"), ("meteor_shower", "Meteor Shower shield"),
    ("viking", "Viking Round shield"), ("sun_disc", "Sun Disc shield"), ("knight", "Knight shield"), ("kite", "Kite shield"), ("tower", "Tower shield"), ("hex_core", "Hex Core shield"), ("crystal", "Crystal shield"), ("big_heart", "Big Heart shield"), ("turtle_shell", "Turtle Shell shield"), ("dragon_guard", "Dragon Guard shield"), ("crescent", "Crescent Moon shield"), ("clockwork", "Clockwork shield"), ("cookie", "Cookie shield"), ("sunflower", "Sunflower shield"),
    ("glass_dragonfly", "Stained Glass shield"), ("nordic_mitten", "Knitted Mitten shield"), ("spell_book", "Spell Book shield"), ("blizzard_owl", "Snowstorm Owl shield"), ("peppermint", "Peppermint shield"), ("dragon_egg", "Dragon Egg shield"), ("pizza_shield", "Pizza shield"), ("record_player", "Record Player shield"), ("candle_window", "Candle Window shield"), ("treasure_lid", "Treasure Chest shield"), ("royal_mirror", "Royal Mirror shield"), ("scallop", "Pearl Shell shield"), ("snowflake_shield", "Ice Crystal shield"), ("snow_globe_shield", "Snow Globe shield"),
];
const NAMETAGS: &[(&str, &str)] = &[
    ("wave", "Wave"), ("fire", "Fire"), ("ocean", "Ocean"), ("gold", "Gold"), ("toxic", "Toxic"), ("candy", "Candy"), ("galaxy", "Galaxy"), ("rainbow", "Rainbow"),
    ("sunset", "Sunset"), ("lava", "Lava"), ("mint", "Mint"), ("ice", "Ice"), ("sakura", "Sakura"), ("vaporwave", "Vaporwave"), ("emerald", "Emerald"), ("blood", "Blood Moon"), ("midnight", "Midnight"), ("mono", "Mono"),
    ("peach", "Peach"), ("forest", "Forest"), ("royal", "Royal"), ("fire_ice", "Fire & Ice"), ("cotton_candy", "Cotton Candy"), ("neon", "Neon"), ("copper", "Copper"), ("shadow", "Shadow"),
    ("bubblegum", "Bubblegum"), ("ruby", "Ruby"), ("sapphire", "Sapphire"), ("amethyst", "Amethyst"), ("sunrise", "Sunrise"), ("lime", "Lime"),
    ("christmas", "Christmas"), ("candy_cane", "Candy Cane"), ("frost", "Frost"), ("gingerbread", "Gingerbread"), ("evergreen", "Evergreen"), ("golden_star", "Golden Star"),
    ("lagoon", "Lagoon"), ("berry", "Berry"), ("volt", "Volt"), ("ember", "Ember"), ("pastel", "Pastel"), ("dusk", "Dusk"), ("new_year", "Midnight Gold"), ("valentine", "Valentine"),
];
/// Name icons: a little picture after your name (the Christmas ones come from the advent calendar).
const ICONS: &[(&str, &str)] = &[
    ("tree", "Christmas tree"), ("snowman", "Snowman"), ("present", "Present"), ("candy_cane", "Candy cane"),
    ("gingerbread", "Gingerbread"), ("bell", "Bell"), ("xmas_star", "Christmas star"), ("santa_hat", "Santa hat"),
    ("snowflake", "Snowflake"), ("reindeer", "Reindeer"), ("heart", "Heart"), ("crown", "Crown"), ("fire", "Fire"),
    ("diamond", "Diamond"), ("lightning", "Lightning"), ("music", "Music note"), ("skull", "Skull"), ("sparkle", "Sparkle"), ("moon", "Moon"),
    // animated
    ("heartbeat", "Beating heart"), ("flame", "Living flame"), ("twinkle", "Twinkling star"), ("bolt", "Flashing bolt"), ("orb", "Rainbow orb"), ("ghost", "Ghost"),
    ("flower", "Flower"), ("clover", "Lucky clover"), ("sword", "Sword"), ("trophy", "Trophy"), ("gamepad", "Controller"), ("paw", "Paw"), ("cloud", "Happy cloud"), ("sun", "Sun"), ("cherry", "Cherries"), ("mushroom", "Mushroom"), ("cat", "Cat"), ("alien", "Alien"), ("boba", "Bubble tea"), ("planet", "Ringed planet"), ("rocket", "Rocket"), ("butterfly", "Butterfly"), ("equalizer", "Equalizer"),
];
/// The pictures of the status line above the name (free for everybody).
const STATUS_ICONS: &[&str] = &["st_tiktok", "st_twitch", "st_youtube", "st_kick", "st_instagram", "st_snapchat", "st_x", "st_discord", "st_spotify", "st_soundcloud", "st_steam", "st_roblox", "st_reddit", "st_telegram", "st_github", "st_sleep", "trophy"];
/// Com Client's capes (bundled in the mod, many animated), in the mod's Locker order. No official Minecraft capes.
const CUSTOM_CAPES: &[(&str, &str)] = &[
    ("cc_northpole", "North Pole"), ("cc_snowfall", "Snowfall"), ("cc_lights", "Christmas Lights"), ("cc_candy_cane", "Candy Cane"),
    ("cc_frostbite", "Frostbite"), ("cc_prism", "Prism"),
    ("cc_rose_red", "Red Rose"), ("cc_rose_white", "White Rose"), ("cc_sun", "Sun"), ("cc_moon", "Moon"),
    ("cc_heart_left", "Heart (left half)"), ("cc_heart_right", "Heart (right half)"), ("cc_yin", "Yin"), ("cc_yang", "Yang"),
    ("cc_mono_black", "Mono Black"), ("cc_mono_white", "Mono White"), ("cc_gg", "GG"), ("cc_crystal_pvp", "Crystal PvP"),
    ("cc_aurora", "Aurora"), ("cc_galaxy", "Galaxy"), ("cc_nebula", "Nebula"), ("cc_lava", "Lava"),
    ("cc_storm", "Thunderstorm"), ("cc_waves", "Waves"),
    ("cc_fireflies", "Fireflies"), ("cc_hearts", "Hearts"),
    ("cc_sunset", "Sunset"), ("cc_sakura", "Sakura"),
    ("cc_honeycomb", "Honeycomb"),     ("cc_synthwave", "Synthwave"), ("cc_event_horizon", "Event Horizon"), ("cc_koi", "Koi Pond"),     ("cc_petal_storm", "Petal Storm"),
    ("cc_starfield", "Starfield"), ("cc_ember", "Ember"), ("cc_midnight", "Midnight"), ("cc_cherry", "Cherry Blossom"), ("cc_deep_sea", "Deep Sea"), ("cc_purple_storm", "Purple Storm"),
    ("cc_rain", "Rainy Day"), ("cc_comet", "Comet"), ("cc_bubbles", "Bubbles"), ("cc_lava_lamp", "Lava Lamp"),
    ("cc_fireworks", "Fireworks"), ("cc_equalizer", "Equalizer"), ("cc_clouds", "Sunny Clouds"), ("cc_fish_tank", "Fish Tank"), ("cc_spiral", "Spiral Galaxy"), ("cc_hourglass", "Hourglass"),
    ("cc_xmas_tree", "Christmas Tree"), ("cc_snow_village", "Snowy Village"), ("cc_gingerbread", "Gingerbread"), ("cc_sleigh_ride", "Sleigh Ride"), ("cc_fireplace", "Fireplace"), ("cc_ugly_sweater", "Ugly Sweater"),
    ("cc_neon_rain", "Neon Rain"), ("cc_plasma", "Plasma"), ("cc_portal", "Portal"), ("cc_heartbeat", "Heartbeat"), ("cc_meteor_shower", "Meteor Shower"), ("cc_jellyfish", "Jellyfish"), ("cc_butterflies", "Butterflies"), ("cc_new_year", "New Year Fireworks"), ("cc_valentine", "Love Letter"),
    ("cc_waterfall", "Waterfall"), ("cc_dragon_flight", "Dragon Flight"), ("cc_wolf_moon", "Howling Wolf"), ("cc_lighthouse", "Lighthouse"), ("cc_castle", "Moonlit Castle"), ("cc_balloons", "Hot Air Balloons"), ("cc_autumn", "Autumn Path"), ("cc_vinyl", "Vinyl"), ("cc_clockwork", "Clockwork"), ("cc_phoenix_rise", "Rising Phoenix"), ("cc_mushroom_glade", "Glowing Mushrooms"), ("cc_cozy_cat", "Cozy Cat"), ("cc_pixel_run", "Pixel Run"), ("cc_oni_mask", "Oni Mask"), ("cc_katanas", "Crossed Katanas"), ("cc_storm_kanji", "Storm Kanji"), ("cc_flame_kanji", "Flame Kanji"), ("cc_soul_skull", "Soul Skull"), ("cc_watcher_eyes", "Watching Eyes"), ("cc_red_strike", "Red Strike"), ("cc_eclipse", "Eclipse"), ("cc_blood_moon", "Blood Moon"), ("cc_reaper", "Reaper"), ("cc_energy_core", "Energy Core"), ("cc_neon_serpent", "Neon Serpent"), ("cc_infinity_flow", "Infinity"), ("cc_shadow_cat", "Shadow Cat"),
    ("cc_glass_voyage", "Stained Glass Voyage"), ("cc_storm_dragon", "Storm Dragon"), ("cc_bamboo_moon", "Bamboo Moon"), ("cc_sunken_temple", "Sunken Temple"), ("cc_ink_crane", "Ink Mountains"), ("cc_lost_ruins", "Lost Ruins"), ("cc_winter_cabin", "Winter Cabin"), ("cc_reindeer_ridge", "Reindeer Ridge"), ("cc_gold_cracks", "Golden Cracks"), ("cc_neon_alley", "Neon Alley"), ("cc_cherry_bridge", "Cherry Bridge"), ("cc_volcano_eye", "Volcano Eye"), ("cc_melting_chess", "Melting Chess"), ("cc_frozen_lake", "Frozen Lake"), ("cc_night_train", "Night Express"), ("cc_snowstorm", "Snowstorm"),
];

#[derive(Serialize, Clone, Debug)]
pub struct Item {
    pub id: String,
    pub name: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct Catalog {
    pub capes: Vec<Item>,
    pub wings: Vec<Item>,
    pub halos: Vec<Item>,
    pub hats: Vec<Item>,
    pub auras: Vec<Item>,
    pub trails: Vec<Item>,
    pub faces: Vec<Item>,
    pub backs: Vec<Item>,
    pub necks: Vec<Item>,
    pub overlays: Vec<Item>,
    pub orbits: Vec<Item>,
    pub followers: Vec<Item>,
    pub pets: Vec<Item>,
    pub nametags: Vec<Item>,
    pub icons: Vec<Item>,
    pub shields: Vec<Item>,
}

fn items(list: &[(&str, &str)]) -> Vec<Item> {
    list.iter().map(|(id, name)| Item { id: id.to_string(), name: name.to_string() }).collect()
}

/// Everything you can wear.
pub async fn catalog(_paths: &Paths) -> Catalog {
    Catalog {
        capes: items(CUSTOM_CAPES),
        wings: items(WINGS),
        halos: items(HALOS),
        hats: items(HATS),
        auras: items(AURAS),
        trails: items(TRAILS),
        faces: items(FACES),
        backs: items(BACKS),
        necks: items(NECKS),
        overlays: items(OVERLAYS),
        orbits: items(ORBITS),
        followers: items(FOLLOWERS),
        pets: items(PETS),
        nametags: items(NAMETAGS),
        icons: items(ICONS),
        shields: items(SHIELDS),
    }
}

fn data_url(bytes: &[u8]) -> String {
    format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes))
}

/// A texture for the 3D preview as a data: URL. kind = "cape" or "wings" (design id), read from the installed
/// Com Client jar. (The window has its own copies of all of them; this is for designs newer than the launcher.)
pub async fn texture(paths: &Paths, kind: &str, id: &str) -> Result<String> {
    match kind {
        "cape" => {
            if !CUSTOM_CAPES.iter().any(|(c, _)| *c == id) {
                bail!("Unknown cape");
            }
            jar_file(paths, &format!("assets/comclient/textures/capes/{}.png", &id[3..]))
        }
        "wings" => {
            if !WINGS.iter().any(|(w, _)| *w == id) {
                bail!("Unknown wings");
            }
            if id.ends_with("_fairy") {
                return jar_file(paths, &format!("assets/comclient/textures/wing_{id}.png"));
            }
            jar_file(paths, &format!("assets/comclient/textures/cosmetics/wings/{id}.png"))
        }
        _ => bail!("Unknown kind"),
    }
}

/// A file from the installed Com Client jar, as a data: URL.
fn jar_file(paths: &Paths, name: &str) -> Result<String> {
    let inst = client::installed(paths);
    let jar = paths.client().join(&inst.client_file);
    if inst.client_file.is_empty() || !jar.is_file() {
        bail!("Press Play once so Com Client is downloaded, then it shows here");
    }
    let mut zip = zip::ZipArchive::new(std::fs::File::open(jar)?)?;
    let mut f = zip.by_name(name).map_err(|_| anyhow!("This Com Client version doesn't have it yet"))?;
    let mut bytes = Vec::new();
    f.read_to_end(&mut bytes)?;
    Ok(data_url(&bytes))
}

/// What you wear (same fields as the mod's config). auraColor -1 = rainbow.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Look {
    pub cape: String,
    pub wings: String,
    pub halo: String,
    pub halo_color: i64,
    pub hat: String,
    pub hat_color: i64,
    pub aura: String,
    pub aura_color: i64,
    pub pet: String,
    pub pet_left: bool,
    pub nametag: String,
    pub icon: String,
    /// a name over the pet, its color (-1 own colors, -2 rainbow, else a tint) and "others see a plain name tag"
    pub pet_name: String,
    pub pet_color: i64,
    pub plain_tag: bool,
    /// shield skin (1.21.11), "none" = the normal shield
    pub shield: String,
    /// walk trail, "none" = no trail
    pub trail: String,
    /// face item and back item, "none" = nothing
    pub face: String,
    pub back: String,
    /// necklace, "none" = nothing
    pub neck: String,
    /// the pet that walks behind you, "none" = nobody
    pub follower: String,
    /// worn on any part of the body: overlay, orbit
    pub overlay: String,
    pub orbit: String,
    /// where the face item was fitted to the skin's eyes in game: pixels down (+) / up (-), to the left (+) / right (-),
    /// and mirrored to the other eye (dropping these showed it at the default spot in the launcher)
    pub face_y: i64,
    pub face_x: i64,
    pub face_flip: bool,
    /// the line above the name: a picture and a short text
    pub status_icon: String,
    pub status_text: String,
    /// the Mini You wears these cosmetics too
    pub mini_wear: bool,
}

impl Default for Look {
    fn default() -> Self {
        Look {
            cape: "none".into(),
            wings: "none".into(),
            halo: "none".into(),
            halo_color: 0xFFE07A,
            hat: "none".into(),
            hat_color: 0xEDEDED,
            aura: "none".into(),
            aura_color: 0xA77BFF,
            pet: "none".into(),
            pet_left: false,
            nametag: "none".into(),
            icon: "none".into(),
            pet_name: String::new(),
            pet_color: -1,
            plain_tag: false,
            shield: "none".into(),
            trail: "none".into(),
            face: "none".into(),
            back: "none".into(),
            neck: "none".into(),
            follower: "none".into(),
            overlay: "none".into(),
            orbit: "none".into(),
            face_y: 0,
            face_x: 0,
            face_flip: false,
            status_icon: "none".into(),
            status_text: String::new(),
            mini_wear: false,
        }
    }
}

/// Writes a look into one profile's Com Client config (the game wears it when it starts).
fn write_config(game_dir: &std::path::Path, look: &Look, uuid: &str) -> Result<()> {
    let file = game_dir.join("config").join("comclient").join("client.json");
    let mut cfg: Value = std::fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_else(|| json!({}));
    if !cfg.is_object() {
        cfg = json!({});
    }
    let o = cfg.as_object_mut().unwrap();
    o.insert("cape".into(), json!(look.cape));
    o.insert("wings".into(), json!(look.wings));
    o.insert("halo".into(), json!(look.halo));
    o.insert("haloColor".into(), json!(look.halo_color & 0xFFFFFF));
    o.insert("hat".into(), json!(look.hat));
    o.insert("hatColor".into(), json!(look.hat_color & 0xFFFFFF));
    o.insert("aura".into(), json!(look.aura));
    o.insert("pet".into(), json!(look.pet));
    o.insert("petLeft".into(), json!(look.pet_left));
    o.insert("nametag".into(), json!(look.nametag));
    o.insert("icon".into(), json!(look.icon));
    o.insert("petName".into(), json!(look.pet_name));
    o.insert("petColor".into(), json!(look.pet_color));
    o.insert("plainTag".into(), json!(look.plain_tag));
    o.insert("shield".into(), json!(look.shield));
    o.insert("trail".into(), json!(look.trail));
    o.insert("face".into(), json!(look.face));
    o.insert("back".into(), json!(look.back));
    o.insert("neck".into(), json!(look.neck));
    o.insert("follower".into(), json!(look.follower));
    o.insert("wear".into(), json!({"overlay": look.overlay, "orbit": look.orbit}));
    o.insert("faceY".into(), json!(look.face_y.clamp(-4, 4)));
    o.insert("faceX".into(), json!(look.face_x.clamp(-4, 4)));
    o.insert("faceFlip".into(), json!(look.face_flip));
    o.insert("statusIcon".into(), json!(look.status_icon));
    o.insert("statusText".into(), json!(look.status_text));
    o.insert("miniWear".into(), json!(look.mini_wear));
    o.insert("auraRainbow".into(), json!(look.aura_color == -1));
    // the server has this look now: nothing waiting to be sent from the game
    o.insert("lookPending".into(), json!(false));
    // whose look it is: the game (and this launcher) never put it on another account
    o.insert("lookAccount".into(), json!(dashed(uuid)));
    if look.aura_color != -1 {
        o.insert("auraColor".into(), json!(look.aura_color & 0xFFFFFF));
    }
    if let Some(parent) = file.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = std::fs::write(&file, serde_json::to_string_pretty(&cfg)?);
    Ok(())
}

/// The way Java writes a UUID (the game compares it with the account it was started with).
fn dashed(uuid: &str) -> String {
    let u: String = uuid.chars().filter(|c| c.is_ascii_hexdigit()).collect::<String>().to_lowercase();
    if u.len() != 32 {
        return uuid.to_lowercase();
    }
    format!("{}-{}-{}-{}-{}", &u[..8], &u[8..12], &u[12..16], &u[16..20], &u[20..])
}

/// Your look as the server has it: None when the server can't be reached, an empty look when you wear nothing there.
async fn server_look(acc: &Account) -> Option<Look> {
    let v = social::request(acc, "GET", &format!("/cosmetics?uuids={}", acc.uuid), None).await.ok()?;
    let all = v["cosmetics"].as_object()?;
    match all.get(&acc.uuid).or_else(|| all.values().next()) {
        Some(c) => serde_json::from_value::<Look>(c.clone()).ok(),
        None => Some(Look::default()),
    }
}

/// Before a game starts: puts what you wear right now (the server's look, which has your latest changes from the
/// launcher, the website or another game) into that profile's config. Otherwise a profile you haven't played for a
/// while starts with its old look and sends it to the server, undoing your newer choice. A look that belongs to
/// another account is never sent or kept: the account you play with now gets its own.
pub async fn sync_profile(game_dir: &std::path::Path, acc: &Account) {
    // the game changed your look but couldn't send it (signed out, invalid session, backend asleep): that one is
    // newer than the server's, so send it now instead of putting the old one back
    let there = read_config(game_dir);
    let foreign = there.as_ref().is_some_and(|c| !belongs(&c.2, &acc.uuid));
    if let (Some((local, true, _)), false) = (&there, foreign) {
        let body = match serde_json::to_value(sanitize(local)) {
            Ok(b) => b,
            Err(_) => return,
        };
        let sent = tokio::time::timeout(std::time::Duration::from_secs(6), social::request(acc, "POST", "/cosmetics", Some(body))).await;
        if let Ok(Ok(v)) = sent {
            if let Ok(kept) = serde_json::from_value::<Look>(v) {
                let _ = write_config(game_dir, &kept, &acc.uuid);
            }
        }
        return; // not sent: keep the game's look, the game sends it itself once it can
    }
    if foreign && there.as_ref().is_some_and(|c| c.1) {
        return; // the other account's look isn't on the server yet: the game puts it away for that account and swaps
    }
    let got = tokio::time::timeout(std::time::Duration::from_secs(4), server_look(acc)).await;
    match got {
        Ok(Some(look)) => {
            let _ = write_config(game_dir, &look, &acc.uuid);
        }
        // no answer: better nothing than somebody else's cosmetics (the game asks the server again)
        _ if foreign => {
            let _ = write_config(game_dir, &Look::default(), &acc.uuid);
        }
        _ => {}
    }
}

/// Anything unknown to this launcher becomes "none" (instead of the whole look failing with "Unknown cosmetic").
fn sanitize(look: &Look) -> Look {
    let mut l = look.clone();
    let fix = |id: &mut String, list: &[(&str, &str)]| {
        if !valid(id, list) {
            *id = "none".into();
        }
    };
    fix(&mut l.cape, CUSTOM_CAPES);
    fix(&mut l.wings, WINGS);
    fix(&mut l.halo, HALOS);
    fix(&mut l.hat, HATS);
    fix(&mut l.aura, AURAS);
    fix(&mut l.pet, PETS);
    fix(&mut l.nametag, NAMETAGS);
    fix(&mut l.icon, ICONS);
    fix(&mut l.shield, SHIELDS);
    fix(&mut l.trail, TRAILS);
    fix(&mut l.face, FACES);
    fix(&mut l.back, BACKS);
    fix(&mut l.neck, NECKS);
    fix(&mut l.follower, FOLLOWERS);
    fix(&mut l.overlay, OVERLAYS);
    fix(&mut l.orbit, ORBITS);
    l.face_y = l.face_y.clamp(-4, 4);
    l.face_x = l.face_x.clamp(-4, 4);
    if !STATUS_ICONS.contains(&l.status_icon.as_str()) {
        l.status_icon = "none".into();
    }
    l.status_text = l.status_text.chars().take(28).collect();
    l
}

/// Is a look from this account? ("" = written before accounts were noted: it counts as yours.)
fn belongs(owner: &str, uuid: &str) -> bool {
    owner.is_empty() || dashed(owner) == dashed(uuid)
}

/// The look in a profile's Com Client config, whether the game still has to send it to the server, and whose it is.
fn read_config(game_dir: &std::path::Path) -> Option<(Look, bool, String)> {
    let text = std::fs::read_to_string(game_dir.join("config/comclient/client.json")).ok()?;
    let cfg: Value = serde_json::from_str(&text).ok()?;
    Some((look_from_config(&cfg), cfg["lookPending"].as_bool().unwrap_or(false), cfg["lookAccount"].as_str().unwrap_or("").to_string()))
}

fn valid(id: &str, list: &[(&str, &str)]) -> bool {
    id == "none" || list.iter().any(|(x, _)| *x == id)
}

/// Your look: from the server, otherwise from the selected profile's Com Client config.
pub async fn get(paths: &Paths, acc: &Account) -> Look {
    // changed in game but not on the server yet: that's what you really wear
    let active = store::game_dir(paths, &Profiles::load(paths).get(&store::Settings::load(paths).active_profile));
    let local = read_config(&active);
    if let Some((look, true, owner)) = &local {
        if belongs(owner, &acc.uuid) {
            return sanitize(look);
        }
    }
    if let Ok(v) = social::request(acc, "GET", &format!("/cosmetics?uuids={}", acc.uuid), None).await {
        if let Some(c) = v["cosmetics"].get(&acc.uuid).or_else(|| v["cosmetics"].as_object().and_then(|o| o.values().next())) {
            if let Ok(l) = serde_json::from_value::<Look>(c.clone()) {
                return l;
            }
        }
        return Look::default();
    }
    match local {
        Some((look, _, owner)) if belongs(&owner, &acc.uuid) => look,
        _ => Look::default(),
    }
}

fn look_from_config(cfg: &Value) -> Look {
    let mut l = Look::default();
    let st = |k: &str, d: &str| cfg[k].as_str().unwrap_or(d).to_string();
    l.cape = st("cape", "none");
    if !valid(&l.cape, CUSTOM_CAPES) {
        l.cape = "none".into(); // an official Minecraft cape from before: those are gone
    }
    l.wings = st("wings", "none");
    l.halo = st("halo", "none");
    l.hat = st("hat", "none");
    l.aura = st("aura", "none");
    l.pet = st("pet", "none");
    l.nametag = st("nametag", "none");
    l.icon = st("icon", "none");
    l.pet_left = cfg["petLeft"].as_bool().unwrap_or(false);
    l.pet_name = st("petName", "");
    l.pet_color = cfg["petColor"].as_i64().unwrap_or(-1);
    l.plain_tag = cfg["plainTag"].as_bool().unwrap_or(false);
    l.shield = st("shield", "none");
    l.trail = st("trail", "none");
    l.face = st("face", "none");
    l.back = st("back", "none");
    l.neck = st("neck", "none");
    l.follower = st("follower", "none");
    let worn = |k: &str| cfg["wear"][k].as_str().unwrap_or("none").to_string();
    l.overlay = worn("overlay");
    l.orbit = worn("orbit");
    l.face_y = cfg["faceY"].as_i64().unwrap_or(0).clamp(-4, 4);
    l.face_x = cfg["faceX"].as_i64().unwrap_or(0).clamp(-4, 4);
    l.face_flip = cfg["faceFlip"].as_bool().unwrap_or(false);
    l.status_icon = st("statusIcon", "none");
    l.status_text = st("statusText", "");
    l.mini_wear = cfg["miniWear"].as_bool().unwrap_or(false);
    l.halo_color = cfg["haloColor"].as_i64().unwrap_or(l.halo_color);
    l.hat_color = cfg["hatColor"].as_i64().unwrap_or(l.hat_color);
    l.aura_color = if cfg["auraRainbow"].as_bool().unwrap_or(false) { -1 } else { cfg["auraColor"].as_i64().unwrap_or(l.aura_color) };
    l
}

/// Wears it: tells the server (everyone with Com Client sees it) and writes it into every profile's Com Client
/// config, so the game wears the same thing next time it starts.
pub async fn save(paths: &Paths, acc: &Account, look: &Look) -> Result<Look> {
    // something this launcher doesn't know (newer than it, or gone) is taken off instead of failing the whole save
    let look = &sanitize(look);
    let body = serde_json::to_value(look)?;
    // the server takes off anything you haven't unlocked, so wear what it kept
    let v = social::request(acc, "POST", "/cosmetics", Some(body)).await?;
    let look = &serde_json::from_value::<Look>(v).unwrap_or_else(|_| look.clone());
    for p in Profiles::load(paths).list {
        write_config(&store::game_dir(paths, &p), look, &acc.uuid)?;
    }
    Ok(look.clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_game_dir(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("cc-cosmetics-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn sample() -> Look {
        Look {
            cape: "cc_galaxy".into(),
            wings: "phoenix".into(),
            halo: "ring".into(),
            halo_color: 0xFF112233,
            hat: "crown".into(),
            aura: "embers".into(),
            aura_color: 0x00FF6B4A,
            shield: "flame".into(),
            trail: "trail_embers".into(),
            face: "ninja_mask".into(),
            back: "katana".into(),
            pet_left: true,
            pet_name: "Bob".into(),
            ..Look::default()
        }
    }

    #[test]
    fn config_round_trip_keeps_the_look_and_other_settings() {
        let dir = temp_game_dir("roundtrip");
        let file = dir.join("config/comclient/client.json");
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        // a setting the launcher doesn't know, and a look the game still had to send
        std::fs::write(&file, r#"{"menuBlur": true, "lookPending": true, "cape": "cc_lava"}"#).unwrap();

        write_config(&dir, &sample(), "069a79f444e94726a5befca90e38aaf5").unwrap();
        let (back, pending, owner) = read_config(&dir).unwrap();
        assert!(!pending, "the written look is what the server has: nothing pending");
        assert_eq!(owner, "069a79f4-44e9-4726-a5be-fca90e38aaf5");
        assert!(belongs(&owner, "069A79F444E94726A5BEFCA90E38AAF5"));
        assert!(!belongs(&owner, "853c80ef3c3749fdaa49938b674adae6"), "another account never gets this look");
        assert!(belongs("", "853c80ef3c3749fdaa49938b674adae6"), "older files count as yours");
        assert_eq!(back.cape, "cc_galaxy");
        assert_eq!(back.wings, "phoenix");
        assert_eq!(back.shield, "flame");
        assert_eq!(back.trail, "trail_embers");
        assert_eq!(back.face, "ninja_mask");
        assert_eq!(back.back, "katana");
        assert!(back.pet_left);
        assert_eq!(back.pet_name, "Bob");
        assert_eq!(back.halo_color, 0x112233, "colors are stored without alpha");
        assert_eq!(back.aura_color, 0xFF6B4A);
        let raw: Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
        assert_eq!(raw["menuBlur"], json!(true), "other settings of the game stay");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rainbow_aura_survives_the_config() {
        let dir = temp_game_dir("rainbow");
        let look = Look { aura: "sparkles".into(), aura_color: -1, ..Look::default() };
        write_config(&dir, &look, "").unwrap();
        let (back, _, _) = read_config(&dir).unwrap();
        assert_eq!(back.aura_color, -1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn sanitize_takes_off_only_unknown_items() {
        let mut l = sample();
        l.wings = "wings_from_the_future".into();
        l.shield = "not_a_shield".into();
        let s = sanitize(&l);
        assert_eq!(s.wings, "none");
        assert_eq!(s.shield, "none");
        assert_eq!(s.cape, "cc_galaxy");
        assert_eq!(s.hat, "crown");
        assert_eq!(s.back, "katana");
    }

    #[test]
    fn old_official_capes_are_dropped_from_configs() {
        let l = look_from_config(&json!({"cape": "a1b2c3d4", "wings": "heaven"}));
        assert_eq!(l.cape, "none");
        assert_eq!(l.wings, "heaven");
        assert_eq!(l.shield, "none", "missing fields get their defaults");
    }

    #[test]
    fn server_look_parses_with_missing_and_extra_fields() {
        // what /cosmetics answers: camelCase, maybe without the newer fields, maybe with fields we don't know yet
        let v = json!({"cape": "cc_storm", "haloColor": 16768122, "petLeft": true, "somethingNew": 5});
        let l: Look = serde_json::from_value(v).unwrap();
        assert_eq!(l.cape, "cc_storm");
        assert_eq!(l.halo_color, 16768122);
        assert!(l.pet_left);
        assert_eq!(l.trail, "none");
        // and it goes back out in the same shape
        let out = serde_json::to_value(&l).unwrap();
        assert!(out.get("haloColor").is_some() && out.get("halo_color").is_none());
    }

    #[test]
    fn catalog_ids_are_unique() {
        for (name, list) in [("capes", CUSTOM_CAPES), ("wings", WINGS), ("halos", HALOS), ("hats", HATS), ("auras", AURAS),
            ("trails", TRAILS), ("faces", FACES), ("backs", BACKS), ("necks", NECKS), ("followers", FOLLOWERS), ("overlays", OVERLAYS), ("orbits", ORBITS), ("pets", PETS), ("shields", SHIELDS), ("nametags", NAMETAGS),
            ("icons", ICONS)] {
            let mut seen = std::collections::HashSet::new();
            for (id, _) in list {
                assert!(seen.insert(*id), "{name}: {id} is listed twice");
                assert_ne!(*id, "none", "{name}: none is not an item");
            }
        }
    }
}
