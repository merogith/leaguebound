import {leagueAbilityText} from './league-ability-text';
import national from './national-data.json';
import fossil from './fossil-pack.json';
import standard from './standard-pack.json';
import authored from './national-pack.json';
import original from '../../design/slice-v0.3.json';
import source from '../../design/pokemon-reference-v0.3.json';

export type SourceForm={id:number;nationalId:number;name:string;baseStats:{hp:number;attack:number;defense:number;specialAttack:number;specialDefense:number;speed:number};types:string[];abilities:{id:string;hidden:boolean}[];default:boolean};
export const nationalDex=national.species;
export const nationalForms=national.forms as Record<string,SourceForm>;
export const fossilPack=fossil;
export const standardPack=standard;
export const nationalPack=authored;
export const evolutionRecipes=[...standard.evolutions,...authored.evolutions];
export const megaForms=standard.forms.filter(f=>f.form.includes('-mega'));
export const megaOptions=(species:string)=>megaForms.filter(f=>f.base===species).map(f=>f.form);
export const expansionFamilies=new Set([...fossil.families,...standard.families,...authored.families].map(f=>f.id));
export const standardFamilies=[...original.families,...fossil.families,...standard.families.filter(f=>f.standard)].map(f=>f.id);
export const themeMembers:Record<string,Set<string>>={fossil:new Set(fossil.families.map(f=>f.id)),sound:new Set(['jigglypuff','whismur','chingling','chatot','toxel']),artificial:new Set(['magnemite','porygon','baltoy','beldum','golett'])};
export const fossilFamilies=new Set(fossil.families.map(f=>f.id));
export const ordinaryTypes=['normal','fire','water','grass','electric','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'];
export const supportedAbilities=new Set(['torrent','blaze','overgrow','static','water-absorb','volt-absorb','flash-fire','sturdy','guts','chlorophyll','adaptability','thick-fat','tough-claws','swift-swim','shell-armor','battle-armor','suction-cups','rock-head','mold-breaker','strong-jaw','soundproof','solar-power','rain-dish','lightning-rod','rough-skin','multiscale']);
export const abilityDescriptions:Record<string,string>={
  ...leagueAbilityText,
  'color-change':'After a damaging hit, take its type unless terastallized.',
  'stench':'10% flinch chance on hits without an existing flinch effect.',
  'bad-dreams':'Sleeping opponents take one eighth of max HP every two seconds.',
  'unaware':'Ignore the opposing combatant’s stat stages for damage and accuracy.',
  'prankster':'Status moves gain one release priority. Opposing Dark targets are immune to these moves.',
  'effect-spore':'Contact can inflict sleep, paralysis or poison, 10% each. Grass and Overcoat are immune.',
  'turboblaze':'Bypass defensive abilities using the Mold Breaker rules.',
  'teravolt':'Bypass defensive abilities using the Mold Breaker rules.',
  'flower-veil':'Protect allied Grass partners from hostile stages and major status.',
  'healer':'Every two seconds, each adjacent ally has a 30% chance to clear major status.',
  'refrigerate':'Convert ordinary Normal attacks to Ice and boost their damage by 20%.',
  'fairy-aura':'All Fairy damage ×4/3. Aura Break replaces this with ×0.75.',
  'dark-aura':'All Dark damage ×4/3. Aura Break replaces this with ×0.75.',
  'aura-break':'Reverse active Dark and Fairy auras.',
  'corrosion':'Poison and toxic can affect Poison and Steel targets.',
  'comatose':'Counts as asleep for Bad Dreams. Can still act and cannot acquire a major status.',
  'scrappy':'Normal and Fighting moves can hit Ghost types. Ignore Intimidate.',
  'good-as-gold':'Immune to opposing status moves.',
  'toxic-chain':'30% chance to badly poison on a damaging hit.',
  'water-veil':'Prevent burns.',
  'pure-power':'Double Attack.',
  'quick-feet':'Major status grants 50% Speed and prevents the paralysis Speed penalty.',
  'truant':'Loaf on alternate attack opportunities for one repeat interval.',
  'wonder-guard':'Only super-effective moves deal direct damage. Residual damage still applies.',
  'plus':'Special Attack ×1.5 while another living ally has Plus or Minus.',
  'minus':'Special Attack ×1.5 while another living ally has Plus or Minus.',
  'simple':'Double stage changes before applying the six-stage cap.',
  'immunity':'Prevent poison and toxic.',
  'slow-start':'Half Speed and Attack for the first 10 seconds.',
  'unburden':'Double Speed after losing or using a Berry or Focus Sash.',
  'hydration':'Clear major status every two seconds in Rain.',
  'victory-star':'Allies gain 10% accuracy while the user is active. Does not stack.',
  'defeatist':'Half Attack and Sp. Atk at or below half HP.',
  'weak-armor':'Physical hits lower Defense by one and raise Speed by two stages.',
  'iron-barbs':'Return one eighth of contact attackers’ max HP once per attacker per second.',
  'big-pecks':'Prevent hostile Defense drops.',
  'justified':'Dark hits raise Attack one stage.',
  'rattled':'Dark, Bug or Ghost hits raise Speed one stage. Intimidate also triggers this.',
  'cheek-pouch':'Eating a Berry restores another third of max HP.',
  'unnerve':'Opposing partners cannot eat Berries while the user is active.',
  'fur-coat':'Halve physical damage.',
  'sweet-veil':'Prevent sleep for living allies.',
  'battery':'Other allies deal 30% more special damage. Does not stack.',
  'water-bubble':'Double Water damage dealt, halve Fire damage received and prevent burns.',
  'fluffy':'Halve contact damage and double Fire damage taken.',
  'water-compaction':'Water hits raise Defense two stages.',
  'steelworker':'Steel damage ×1.5.',
  'electric-surge':'Start Electric Terrain for eight seconds.',
  'psychic-surge':'Start Psychic Terrain for eight seconds.',
  'grassy-surge':'Start Grassy Terrain for eight seconds.',
  'misty-surge':'Start Misty Terrain for eight seconds.',
  'full-metal-body':'Prevent hostile stage drops, including Mold Breaker.',
  'shadow-shield':'Halve direct damage when starting the hit at full health.',
  'prism-armor':'Super-effective damage ×0.75.',
  'heatproof':'Halve Fire damage and burn damage.',
  'power-spot':'Other allies deal 30% more move damage. Does not stack.',
  'intrepid-sword':'Start with one extra Attack stage.',
  'dauntless-shield':'Start with one extra Defense stage.',
  'unseen-fist':'Contact attacks pierce Protect.',
  'transistor':'Electric damage ×1.3.',
  'dragons-maw':'Dragon damage ×1.5.',
  'grim-neigh':'Direct knockouts raise Sp. Atk one stage.',
  'chilling-neigh':'Direct knockouts raise Attack one stage.',
  'soul-heart':'Gain one Sp. Atk stage when a non-summoned combatant faints.',
  'well-baked-body':'Immune to Fire. Fire hits raise Defense two stages.',
  'seed-sower':'Being hit sets Grassy Terrain for eight seconds.',
  'armor-tail':'Protect allies from opposing priority moves.',
  'thermal-exchange':'Fire hits raise Attack one stage. Prevent burns.',
  'overcoat':'Ignore sandstorm damage and Spore.',
  'tablets-of-ruin':'Other combatants without this ability lose 25% Attack.',
  'sword-of-ruin':'Other combatants without this ability lose 25% Defense.',
  'vessel-of-ruin':'Other combatants without this ability lose 25% Sp. Atk.',
  'beads-of-ruin':'Other combatants without this ability lose 25% Sp. Def.',
  'orichalcum-pulse':'Start Sun and gain one third Attack in effective Sun.',
  'hadron-engine':'Start Electric Terrain and gain one third Sp. Atk on Electric Terrain.',
  'hustle':'Attack ×1.5; ordinary physical move accuracy ×0.8. Guaranteed-hit moves stay guaranteed.',
  'own-tempo':'Prevents confusion and opening Intimidate under the modern adapter.',
  'frisk':'At battle start, reports opponents’ held items. Equipment is already publicly inspectable.',
  'anticipation':'At battle start, warns about a super-effective damaging attack type. It adds no damage bonus.',



  'beast-boost':'A direct knockout of an ordinary enemy raises the highest unboosted non-HP stat one stage for this battle. Summons do not count.',
  'protosynthesis':'In active Sun, boosts the highest staged non-HP stat by 30%, or Speed by 50%. The choice is fixed until Sun ends. Booster Energy is not enabled.',
  'quark-drive':'In Electric Terrain, boosts the highest staged non-HP stat by 30%, or Speed by 50%, including airborne partners. Booster Energy is not enabled.',
  'swift-swim':'Speed doubles in rain.', 'shell-armor':'Prevents critical hits.', 'battle-armor':'Prevents critical hits.',
  'rock-head':'Prevents damage from move recoil.',
  'mold-breaker':'Damaging moves ignore supported defensive abilities; type immunities still apply.',
  'strong-jaw':'Biting moves deal 50% more damage.', 'soundproof':'Immune to sound-tagged moves.',
  'solar-power':'In sunlight, Sp. Atk ×1.5; lose 1/32 max HP each second (League timing).',
  'rain-dish':'In rain, restore 1/32 max HP each second (League timing).',
  'lightning-rod':'Immune to Electric damage; each absorbed action raises Sp. Atk one stage. Redirection is not enabled in this pack.',
  'rough-skin':'Contact attackers take 1/8 max HP as retaliation, at most once per second per attacker.',
  'multiscale':'At full HP, incoming direct damage is halved.',
  'competitive':'An enemy stat reduction raises Sp. Atk two stages.',
  'levitate':'Immune to Ground moves; airborne for terrain effects.',
  'keen-eye':'Prevents accuracy reductions and ignores opposing evasion stages.',
  'punk-rock':'Sound moves deal 30% more damage; incoming sound damage is halved.',
  'download':'At battle start, raise Attack against lower enemy Defense; otherwise raise Sp. Atk.',
  'clear-body':'Enemy effects cannot lower stat stages.',
  'iron-fist':'Punch-tagged moves deal 20% more damage.',
  'cursed-body':'Damaging hits have a 30% chance to disable that move for 60 ticks (League timing).',
  'no-guard':'Moves used by or against this Pokémon skip accuracy checks.',
  'stance-change':'Aegislash enters Blade Forme before a damaging move. Reverts to Shield Forme between battles.',
  'inner-focus':'Prevents flinching. Also resists opening Intimidate under the modern League adapter.',
  'snow-warning':'Starts 160 ticks of Snow. Uses the modern Snow adapter, not historical Hail.',
  'super-luck':'Raises the critical-hit stage by one.',
  'illusion':'Appears as the last other deployed ally until positive direct enemy HP damage. Stats and targeting stay unchanged.',
  'defiant':'An enemy stat reduction raises Attack two stages.',
  'synchronize':'Reflects burn, paralysis and poison to their source, with normal immunities and no reflection loop.',

  'shed-skin':'Every 60 ticks, a seeded 33% chance clears the major status.',
  'hyper-cutter':'Enemy effects cannot lower Attack.',
  'sap-sipper':'Immune to Grass moves; each absorbed action raises Attack one stage.',
  'shield-dust':'Blocks secondary effects of incoming damaging moves.',
  'compound-eyes':'Move accuracy ×1.3, capped at 100%.',
  'technician':'Moves with base power 60 or below deal 50% more damage.',
  'dry-skin':'Absorbs Water; incoming Fire damage ×1.25. Rain heals and Sun damages 1/8 max HP every 40 ticks.',
  'serene-grace':'Doubles secondary-effect chances, capped at 100%.',
  'magic-guard':'Prevents residual, recoil and retaliation damage; direct moves still hit.',

  'poison-heal':'Poison/toxic pulses heal 1/8 max HP instead of dealing damage.',
  'speed-boost':'Raises Speed one stage every 100 ticks, capped at +6.',
  'intimidate':'At battle start, lowers each enemy’s Attack one stage for 100 ticks.',

  'solid-rock':'Super-effective move damage is reduced by 25%.',
  'poison-point':'Contact hits have a 30% chance to poison the attacker.',
  'drizzle':'Starts Rain for 160 ticks.', 'drought':'Starts Sun for 160 ticks.', 'sand-stream':'Starts Sand for 160 ticks.',
  'air-lock':'Suppresses weather effects while alive; the weather timer keeps running.',
  'protean':'Before the first damaging move, changes to that move’s type once per battle. Tera prevents this change.',
  'moxie':'An enemy knocked out by this Pokémon’s direct damage raises its Attack one stage.',
  'mega-launcher':'Aura and pulse moves deal 50% more damage.',
  'pixilate':'Normal moves become Fairy and gain 20% damage. Tera/Z moves keep their declared type.',

  'sand-force':'In Sand, Ground/Rock/Steel moves deal 30% more damage; immune to Sand residuals.',
  'swarm':'Bug moves deal 50% more damage at one-third HP or below.',
  'sand-veil':'In Sand, incoming accuracy ×0.8; immune to Sand residuals.',
  'cloud-nine':'Suppresses weather effects while alive; weather timers continue.',
  'vital-spirit':'Prevents sleep.', 'insomnia':'Prevents sleep.', 'limber':'Prevents paralysis.',
  'early-bird':'Sleep duration is halved before other duration modifiers.',
  'sticky-hold':'Prevents enemy moves from removing the held item, including Bug Bite.',

  'motor-drive':'Immune to Electric moves; each absorbed action raises Speed one stage.',
  'flame-body':'Contact hits have a 30% chance to burn the attacker.',
  'steadfast':'Flinching raises Speed one stage.',
  'leaf-guard':'In sunlight, prevents new major statuses. Existing statuses remain.',
  'snow-cloak':'In Snow, incoming accuracy ×0.8 (modern Snow adapter).',


};
Object.keys(abilityDescriptions).forEach(a=>supportedAbilities.add(a));
export const playableCards=[...original.families.flatMap(f=>f.ranks),...original.eeveeBranches.flatMap(b=>b.ranks),original.mega,...fossil.families.flatMap(f=>f.ranks),...standard.families.flatMap(f=>f.ranks),...standard.forms.map(f=>f.card),...authored.kits.map(k=>k.card)];
export const speciesFamilies:Record<string,string>={...Object.fromEntries([...original.families,...fossil.families,...standard.families].flatMap(f=>f.ranks.map(c=>[c.species,f.id]))),...Object.fromEntries(original.eeveeBranches.map(b=>[b.species,'eevee'])),...Object.fromEntries(authored.kits.map(k=>[k.card.species,k.family]))};
export const playableSpecies=new Set(playableCards.map(c=>c.species));
export const sourceRevision=national.revision;
export function abilityOptions(species:string){return (nationalForms[species]?.abilities||[]).filter(a=>supportedAbilities.has(a.id));}
export function contentAvailability(name:string){
  if(playableSpecies.has(name))return {playable:true,reason:source.species.some(s=>s.name===name)?'Demo kit available':'Expansion kit available'};
  const blocked=authored.blocked.find(b=>b.species===name);
  return {playable:false,reason:blocked?blocked.blockers.map(b=>`${b.id}: ${b.action}`).join(' '):`NAT-${nationalForms[name]?.nationalId||name}-KIT: Individual kit, effect fixtures and rendered-asset review pending.`};
}
