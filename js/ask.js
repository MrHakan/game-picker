// Turns a typed request ("short co-op horror, nothing I've played") into filters.
// It is word matching against the library's own Steam tags and game names, not a language model,
// and it says which words it could not use.
import {GAMES,TAG_NAMES,MOODS} from './core.js';

const plain=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f™®©]/g,'').replace(/[’‘`]/g,"'").replace(/[-_/]/g,' ').replace(/[^a-z0-9%+.' ,]/g,' ').replace(/\s+/g,' ').trim();
const singular=w=>w.replace(/(?<=[a-z]{3})ies$/,'y').replace(/(?<=[a-z]{2}[^s])s$/,'');
const tagKey=s=>plain(s).split(' ').map(singular).join('');
const TAG_BY_KEY=new Map(TAG_NAMES.map(t=>[tagKey(t),t]));

const ALIASES={
  shooter:'Shooter',turnbased:'Turn-Based',pixel:'Pixel Graphics',pixelart:'Pixel Graphics',ww2:'World War II',worldwar2:'World War II',wwii:'World War II',ww1:'World War I',
  car:'Automobile Sim',ship:'Naval',boat:'Naval',sea:'Naval',ocean:'Naval',plane:'Flight',flying:'Flight',zombie:'Zombies',alien:'Aliens',robot:'Robots',mech:'Mechs',pirate:'Pirates',dragon:'Dragons',viking:'Vikings',
  card:'Card Game',deckbuilder:'Deckbuilding',roguelike:'Rogue-like',roguelite:'Rogue-lite',lovecraft:'Lovecraftian',cthulhu:'Lovecraftian',postapocalypse:'Post-apocalyptic',apocalypse:'Post-apocalyptic',
  superheroe:'Superhero',cowboy:'Western',ninja:'Ninja',samurai:'Samurai',detective:'Detective',whodunit:'Mystery',city:'City Builder',citybuilding:'City Builder',basebuilding:'Base-Building',farm:'Farming Sim',farming:'Farming Sim',
  comedy:'Comedy',hilarious:'Funny',fun:null,movie:'Cinematic',music:'Rhythm',driving:'Driving',drive:'Driving',race:'Racing',couchcoop:'Local Co-Op',localcoop:'Local Co-Op',splitscreen:'Split Screen',onlinecoop:'Online Co-Op',
  coopcampaign:'Co-op Campaign',scifi:'Sci-fi',sf:'Sci-fi',spaceship:'Space',war:'War',tank:'Tanks',sneaky:'Stealth',sneaking:'Stealth',openworld:'Open World',loot:'Loot',fighting:'Fighting',brawler:"Beat 'em up",old:'Classic',oldschool:'Old School',
  '90s':"1990's",'80s':'1980s',weird:'Surreal',trippy:'Psychedelic',train:'Trains',dinosaur:'Dinosaurs',hacking:'Hacking',programming:'Programming',factory:'Automation',firstperson:'First-Person',thirdperson:'Third Person',topdown:'Top-Down',sidescroller:'Side Scroller',vr:'VR'
};
const MOOD_WORDS=[
  [/^(chill|calm|relax(ed|ing)?|cozy|cosy|peaceful|gentle)\b/,'chill'],[/^(a )?(good )?(stor(y|ies)|narrative|plot)( rich| driven)?\b/,'story'],[/^(explor(e|ing|ation)|wander(ing)?|adventur(e|ing|ous))\b/,'explore'],
  [/^(strateg(y|ic)|tactics|tactical)\b/,'strategy'],[/^(souls( ?like)?s?( pain)?|soulsborne|punishing|brutal|suffer(ing)?|pain)\b/,'souls'],[/^(sweaty|competitive|ranked|pvp)\b/,'sweat'],
  [/^(brain ?off|mindless|brainless|no thinking|podcast game)\b/,'brainoff'],[/^(sandbox|build(ing|er)?|creative|crafting)\b/,'sandbox'],[/^(medieval|knights?|castles?|swords?)\b/,'medieval'],[/^(horror|scary|spooky|creepy|frightening|terrifying)\b/,'horror']
];
const SKIP=new Set("a an the and or with in on of for to is it its it's i i'm im me my we us some something anything someone game games play playing please want wanna need give show find pick feel feeling like mood just maybe really very kind sort type have has got about around that this tonight today evening but one where can be good nice any then so lets let's let set style setting no not without nothing than which would could i'd i've ive time left do does get us're there from at up out more bit little lot too also only ones".split(' '));
const hoursToTime=h=>h<=.6?'30':h<=1.4?'60':h<=4?'180':'night';
const hoursToPlay=h=>h<=2?'under2':h<=5?'under5':'under10';

/* Each phrase: [pattern at the current position, what it sets]. First match wins. */
const PHRASES=[
  [/^(never|not|haven't|havent|nothing|un|new)( i'?ve| i have| ever| yet| even)*( (played|launched|opened|touched|tried|started|to me))+( yet| before)?\b|^(unplayed|untouched|unopened)\b|^something new\b/,()=>({play:'unplayed'})],
  [/^(under|less than|below) (\d+) ?(h|hrs?|hours?) (played|in|of playtime|on it)\b/,m=>({play:hoursToPlay(+m[2])})],
  [/^(finish|continue|complete|pick back up|go back to|already started|half finished)( something| a game)?( i('ve)? started)?\b/,()=>({special:'finish',play:'under10'})],
  [/^(hidden gems?|underrated|overlooked|obscure)\b/,()=>({special:'hidden'})],
  [/^(forgotten|ancient|buried)\b/,()=>({special:'archaeology'})],
  [/^(rated |above |over |at least |min(imum)? )?([1-9]\d) ?(%|\+|or (better|more|higher|above|up)|and (up|above)|rating|rated|plus)( rating| rated)?/,m=>({rating:String(Math.min(95,[0,60,70,75,80,85,90,95].filter(x=>x<=+m[3]).pop()||0))})],
  [/^(rated|above|over|at least) ([5-9]\d)\b/,m=>({rating:String([0,60,70,75,80,85,90,95].filter(x=>x<=+m[2]).pop()||0)})],
  [/^((critically )?acclaimed|critics('?s?)? (loved|love|choice|darlings?|favou?rites?)|(what |that )?(the )?critics (loved|like|liked|love)|award winning|goty|game of the year|critically)\b/,()=>({critics:'85'})],
  [/^(great|excellent|amazing|highly rated|top rated|the best|best|masterpieces?|brilliant)\b/,()=>({rating:'90'})],
  [/^(half an hour|half hour|a few minutes|few minutes)\b/,()=>({time:'30'})],
  [/^(\d+) ?(m|mins?|minutes?)\b/,m=>({time:hoursToTime(+m[1]/60)})],
  [/^(\d+(\.\d+)?) ?(h|hrs?|hours?)\b/,m=>({time:hoursToTime(+m[1])})],
  [/^(an|one) hour\b/,()=>({time:'60'})],[/^((a )?(couple|few)( of)?|two|three) hours\b/,()=>({time:'180'})],
  [/^(all (night|day|evening|weekend)|(the )?whole (night|day|evening|weekend)|weekend|long haul|epic)\b/,()=>({time:'night'})],
  [/^(quick|bite ?sized|tiny|fast)\b/,()=>({time:'30'})],[/^(short|small)( session| game)?s?\b/,()=>({time:'60'})],[/^(long|big|huge|deep)( session| game)?s?\b/,()=>({time:'night'})],
  [/^(with (my |the |some )?(friends?|crew|lads|boys|girls|squad|mates|others|people)|multi ?player|co ?op|coop|together|friends)\b(?! campaign)/,()=>({company:'friends'})],
  [/^(alone|solo|by myself|on my own|single ?player|just me|offline|at sea)\b/,()=>({company:'solo'})],
  [/^(controller|gamepad|pad|sofa|couch|tv)\b(?! co)/,()=>({device:'controller'})],[/^(steam ?deck|deck|handheld|in bed|bed)\b/,()=>({device:'handheld'})],[/^(keyboard( and mouse)?|mouse|desk|kbm)\b/,()=>({device:'kbm'})],
  [/^((so |dead |very )?(tired|exhausted|sleepy|wiped|knackered|drained)|long day|low energy|brain ?dead|running on empty|hungover)\b/,()=>({energy:'dead'})],
  [/^(focused|focussed|locked in|(wide )?awake|sharp|energetic|a challenge|challenging|challenge)\b/,()=>({energy:'locked'})],
  [/^(surprise me|wildcard|unexpected|random)\b/,()=>({risk:'wildcard'})],[/^(safe( bet| pick)?|sure thing)\b/,()=>({risk:'safe'})],[/^(whatever|chaos)\b/,()=>({risk:'chaos'})],
  [/^(favou?rites?|favs?)\b/,()=>({favs:true})],[/^pinned\b/,()=>({pins:true})]
];

const NAMES=GAMES.map(g=>({g,n:plain(g.name).replace(/[.,']/g,'')}));
/* "like dark souls and short": the longest run of words after "like" that names a game you own. */
function gameAt(words){
  for(let n=Math.min(7,words.length);n>0;n--){
    const phrase=words.slice(0,n).join(' ').replace(/[.,']/g,'');
    if(n===1&&(phrase.length<3||SKIP.has(phrase)))return null;
    const hits=NAMES.filter(x=>x.n===phrase||x.n.startsWith(phrase+' ')||x.n.startsWith(phrase+':')||x.n.startsWith('the '+phrase));
    if(hits.length){hits.sort((a,b)=>(b.n===phrase)-(a.n===phrase)||b.g.hours-a.g.hours||a.n.length-b.n.length);return {game:hits[0].g,used:n}}
  }
  return null;
}
function tagAt(words){
  for(let n=Math.min(4,words.length);n>0;n--){
    const key=words.slice(0,n).map(w=>singular(w.replace(/[.,]/g,''))).join('');
    if(key in ALIASES)return {tag:ALIASES[key],used:n};
    if(TAG_BY_KEY.has(key)&&!(n===1&&SKIP.has(words[0])))return {tag:TAG_BY_KEY.get(key),used:n};
  }
  return null;
}

export function parse(text){
  const set={},terms=[],unknown=[];let s=plain(text),not=false;
  const term=t=>{if(!terms.some(x=>x.type===t.type&&x.id===t.id))terms.push({...t,not})};
  while(s){
    if(/^[,.]/.test(s)){not=false;s=s.replace(/^[,. ]+/,'');continue}
    let m=s.match(/^(something |anything |games? |more )?(like|similar to|in the style of|reminds me of) /);
    if(m){const hit=gameAt(s.slice(m[0].length).replace(/,.*$/,'').split(' '));if(hit){term({type:'like',id:hit.game.appid});s=s.slice(m[0].length).split(' ').slice(hit.used).join(' ');not=false;continue}}
    let done=false;
    if(!not)for(const [re,fn] of PHRASES){m=s.match(re);if(m&&m[0]){Object.assign(set,fn(m));s=s.slice(m[0].length).trim();done=true;break}}
    if(done)continue;
    if((m=s.match(/^(not|no|without|nothing|anything but|except|non|isn't|isnt|avoid|hate) /))){not=true;s=s.slice(m[0].length);continue}
    if(not&&(m=s.match(/^(multi ?player|co ?op|friends|pvp|online)\b/))){set.company='solo';s=s.slice(m[0].length).trim();continue}
    for(const [re,mood] of MOOD_WORDS){m=s.match(re);if(!m)continue;if(!not&&!set.mood)set.mood=mood;else if(set.mood!==mood||not)term({type:'mood',id:mood});s=s.slice(m[0].length).trim();done=true;break}
    if(done)continue;
    const words=s.split(' '),tag=tagAt(words);
    if(tag){if(tag.tag)term({type:'tag',id:tag.tag});const comma=/[,.]$/.test(words[tag.used-1]);s=words.slice(tag.used).join(' ');if(comma)not=false;continue}
    const w=words.shift(),bare=w.replace(/[,.]+$/,'');if(/[,.]$/.test(w))not=false;
    if(bare&&!SKIP.has(bare)&&!/^\d+$/.test(bare))unknown.push(bare);
    if(bare==='but')not=false;
    s=words.join(' ');
  }
  return {set,terms,unknown:[...new Set(unknown)]};
}
export function termLabel(t){
  const name=t.type==='like'?`like ${GAMES.find(g=>g.appid===t.id)?.name||'?'}`:t.type==='mood'?MOODS[t.id].toLowerCase():t.id.trim();
  return t.not?`not ${name}`:name;
}
