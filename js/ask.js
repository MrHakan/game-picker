// Turns a typed request ("short horror, nothing I've played") into filters.
// It is word matching against the library's own Steam tags and game names, not a language model,
// and it says which words it could not use.
import {GAMES,TAG_NAMES,MOODS} from './core.js';

const plain=s=>s.toLowerCase().replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f™®©]/g,'').replace(/[’‘`]/g,"'").replace(/[-_/]/g,' ').replace(/[^a-z0-9%+.' ,]/g,' ').replace(/\s+/g,' ').trim();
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
  [/^(chill|calm|relax(ed|ing)?|cozy|cosy|peaceful|gentle|easy( going)?)\b/,'chill'],[/^(a )?(good )?(stor(y|ies)|narrative|plot)( rich| driven)?\b/,'story'],[/^(explor(e|ing|ation)|wander(ing)?|adventur(e|ing|ous))\b/,'explore'],
  [/^(strateg(y|ic)|tactics|tactical)\b/,'strategy'],[/^(souls( ?like)?s?( pain)?|soulsborne|punishing|brutal|suffer(ing)?|pain)\b/,'souls'],[/^(sweaty|competitive|ranked|pvp)\b/,'sweat'],
  [/^(brain ?off|mindless|brainless|no thinking|podcast game)\b/,'brainoff'],[/^(sandbox|build(ing|er)?|creative|crafting)\b/,'sandbox'],[/^(medieval|knights?|castles?|swords?)\b/,'medieval'],[/^(horror|scary|spooky|creepy|frightening|terrifying)\b/,'horror']
];
const SKIP=new Set("a an the and or with in on of for to is it its it's i i'm im me my we us some something anything someone game games play playing please want wanna need give show find pick feel feeling like mood just maybe really very kind sort type have has got about around that this tonight today evening but one where can be good nice any then so lets let's let set style setting no not without nothing than which would could i'd i've ive time left do does get us're there from at up out more bit little lot too also only ones finish complete beat takes take last lasts big huge deep epic small fan fans done through session sessions sitting over ahead much runs rounds bursts matches flights trips rides journeys layover marathon shift straight gaming looking searching".split(' '));
const hoursToTime=h=>h<=.6?'30':h<=1.4?'60':h<=4?'180':'night';
const criticStep=v=>String([0,70,80,85,90].filter(x=>x<=v).pop());
/* A span of time is either tonight's sitting (time) or how long the whole game takes (length). */
const hoursToLength=h=>h<=5?'evening':h<=14?'weekend':'weeks',spanToLength=s=>/weekend/.test(s)?'weekend':/week/.test(s)?'weeks':'evening';
const SPAN=String.raw`(?:(?<n>\d+(?:\.\d+)?) ?(?<p1>\+|plus)? ?(?<unit>h|hrs?|hours?|m|mins?|minutes?)\b(?<p2>\+)?|(?<half>(?:half an hour|half hour)\b)|(?<one>an hour|one hour)|(?<two>(?:a )?couple(?: of)? hours|two hours)|(?:a )?few hours|three hours)`;
const ABOUT='(?:(?:about|around|roughly|like|maybe|only|just|a) )*',AT_MOST='under|less than|shorter than|below|at most|maximum|max|up to|no more than|no longer than|not more than|not longer than',AT_LEAST='over|above|more than|longer than|at least|minimum|min';
const DURATION=new RegExp(String.raw`^(?:(?<by>in|within|takes?|taking|lasts?|lasting) )?(?:(?:i )?(?<mine>i've(?: got)?|ive(?: got)?|have(?: got)?|got|with(?! an? )|for(?! an? )) )?${ABOUT}(?:(?<most>${AT_MOST}) |(?<least>${AT_LEAST}) )?${ABOUT}${SPAN}(?: (?<most2>or less|or shorter|or under|or fewer|max|maximum|at most|tops)\b| (?<least2>or more|or longer|or over|and up|minimum|at least)\b)?(?<now> (?:tonight|today|this (?:evening|afternoon|morning)|free|left|to kill|to spare|spare|available)\b)?(?<long> (?:long|total|in total|to (?:beat|finish|complete))\b)?(?<noun> (?!(?:(?!(?:for|with|in|on|of|and|to)\b)[a-z'+]+ ){0,2}(?:sessions?|sittings?|trips?|rides?|breaks?|marathons?|streams?|slots?|windows?|layovers?|journeys?|nights?|shifts?|drives?|flights?)\b)(?!(?:alone|solo|straight|tomorrow|layover|delay|ferry|each|sessions?|sittings?|breaks?|windows?|slots?|gaps?|blocks?|stretch|streams?|waits?|flights?|drives?|rides?|trips?|commutes?|journeys?|train|car|bus|boat|plane|evenings?|nights?|free|left|or|and|max|min|tonight|today|now|spare|available|of|to|with|on|for|in|at|before|until|please|but|something|anything|some|a|an|i|i'm|im|my|is|it|that|which|the|no|not|without|like|something's)\b)[a-z][a-z'+]*)?`);
/* "2 hours" is tonight; "beat in 2 hours", "2 hours long" and "a 2 hour rpg" are the game. From four hours up, a limit can only mean the game. */
function duration(s,set,ending){
  if(/^(?:with |for )?(?:under |less than |below |over |more than )?\d+ ?(?:h|hrs?|hours?) (?:played|in\b(?! total)|of playtime|on it|on record)/.test(s))return null;
  const m=s.match(DURATION);if(!m)return null;
  const g=m.groups,minutes=g.unit?.[0]==='m',h=g.n?(minutes?g.n/60:+g.n):g.half?.5:g.one?1:g.two?2:3,most=g.most||g.most2,least=!most&&(g.least||g.least2||g.p1||g.p2);
  const named=g.noun&&!minutes&&g.n&&(/^(hour|hr)$/.test(g.unit)||h>=4&&/^ (?:games?|rpgs?|stor(?:y|ies)|campaigns?|adventures?|titles?)$/.test(g.noun)),used=(g.noun?m[0].slice(0,-g.noun.length):m[0]).length,game=g.long||named||/^(ta|la)/.test(g.by||'')||g.by&&ending;
  if(!g.mine&&!g.now&&!(least&&h<4)&&(game||h>=12||most&&h>=4))return {used,set:{length:least?'long':h>30&&!most?'long':hoursToLength(h)}};
  const t=hoursToTime(h);if(!most)return {used,set:{time:t}};
  const o=['30','60','180'],i=Math.min(t==='night'?2:o.indexOf(t),o.includes(set.time)?o.indexOf(set.time):2);return {used,set:{time:o[i]}};
}
const hoursToPlay=h=>h<=2?'under2':h<=5?'under5':'under10';

/* Each phrase: [pattern at the current position, what it sets]. First match wins. */
const PHRASES=[
  [/^(?:finish(?:ed|able)?|beat(?:able|en)?|complet(?:e|ed|able)|done|over(?= in)|takes?|lasts?)(?: it| them)?(?: in| within| over| during| by)?(?: about| around| under| less than| at most| up to| max)* ((?:one|an?|a single|this|the) (?:evening|night|sitting|day|weekend|week)|(?:a )?(?:few|couple(?: of)?) (?:evenings|days|weeks)|tonight|today)\b/,m=>({length:spanToLength(m[1])})],
  [/^(?:no|not) (?:longer|more) than (?:an?|one|a single|the) (evening|night|sitting|day|weekend|week)\b/,m=>({length:spanToLength(m[1])})],[/^(?:longer|more) than (?:an?|one|a single|the) (?:weekend|week)\b/,()=>({length:'long'})],
  [/^(?:in|within) (?:an?|a single) (evening|sitting|weekend)\b/,m=>({length:spanToLength(m[1])})],
  [/^(?:one|a single|single) (?:evening|sitting|night)(?: long)?(?: games?)?\b/,()=>({length:'evening'})],
  [/^(never|not|haven't|havent|nothing|un|new)( i'?ve| i have| ever| yet| even)*( (played|launched|opened|touched|tried|started|to me))+( yet| before)?\b|^(unplayed|untouched|unopened)\b|^something new\b/,()=>({play:'unplayed'})],
  [/^(under|less than|below) (\d+) ?(h|hrs?|hours?) (played|in|of playtime|on it)\b/,m=>({play:hoursToPlay(+m[2])})],[/^played (?:it |them )?(?:for )?(?:under|less than|below|at most) (\d+) ?(?:h|hrs?|hours?)\b/,m=>({play:hoursToPlay(+m[1])})],
  [/^(?!\w+(?: it| them)? (?:in|within|under) (?:about |around |under |less than )*(?:\d|an? |one |this |the |tonight))(finish|continue|complete|pick back up|go back to|already started|half finished)( something| a game)?( i('ve)? started)?\b/,()=>({special:'finish',play:'under10'})],
  [/^(hidden gems?|underrated|overlooked|obscure)\b/,()=>({special:'hidden'})],
  [/^(forgotten|ancient|buried)\b/,()=>({special:'archaeology'})],
  [/^medium length\b/,()=>({length:'weekend'})],
  [/^(critics?'?s?( score)?|metacritic|opencritic)( of| over| above| at least)? ([5-9]\d) ?(%|\+|or (better|more|higher|above))?/,m=>({critics:criticStep(+m[4])})],
  [/^(rated )?([5-9]\d) ?(%|\+|or (better|more|higher|above))? (by|from|with|on) (the )?(critics|metacritic|opencritic)\b/,m=>({critics:criticStep(+m[2])})],
  [/^(rated |above |over |at least |min(imum)? )?([1-9]\d) ?(%|\+|or (better|more|higher|above|up)|and (up|above)|rating|rated|plus)( rating| rated)?/,m=>({rating:String(Math.min(95,[0,60,70,75,80,85,90,95].filter(x=>x<=+m[3]).pop()||0))})],
  [/^(rated|above|over|at least) ([5-9]\d)\b(?! ?(h|hrs?|hours?|m|mins?|minutes?)\b)/,m=>({rating:String([0,60,70,75,80,85,90,95].filter(x=>x<=+m[2]).pop()||0)})],
  [/^((critically )?acclaimed|critics('?s?)? (loved|love|choice|darlings?|favou?rites?)|(what |that )?(the )?critics (loved|like|liked|love)|award winning|goty|game of the year|critically)\b/,()=>({critics:'85'})],
  [/^(great|excellent|amazing|highly rated|top rated|the best|best|masterpieces?|brilliant)\b/,()=>({rating:'90'})],
  [/^(a )?few minutes\b/,()=>({time:'30'})],
  [/^(long|hard|rough) day\b/,()=>({energy:'dead'})],
  [/^(all (night|day|evening|weekend)|(the )?whole (night|day|evening|weekend))\b/,()=>({time:'night'})],
  [/^((the |this |a )?weekend( long)?( games?)?)\b/,()=>({length:'weekend'})],
  [/^(quick|bite ?sized|tiny|fast)\b/,()=>({time:'30'})],[/^short (on|of) time\b/,()=>({time:'60'})],[/^(short|small) (sessions?|sittings?|bursts?|rounds?|match(es)?|runs?|breaks?)\b/,()=>({time:'60'})],
  [/^long(?= (?:(?!(?:for|with|in|on|and|but)\b)[\w']+ ){1,3}(?:sessions?|sittings?|flights?|trips?|journeys?|rides?)\b)/,()=>({time:'night'})],[/^long (sessions?|sittings?|nights?|evenings?|flights?|trips?|journeys?|rides?|breaks?|holidays?)\b/,()=>({time:'night'})],[/^long weekend\b/,()=>({length:'weekend'})],
  [/^(short|bite size)( games?| ones?)?\b/,(m,set)=>set.length?{}:{length:'evening'}],[/^(long haul|long)( games?| ones?)?\b/,(m,set)=>set.length?{}:{length:'long'}],
  [/^small(?: games?| ones?|(?=$|[,.]))/,(m,set)=>set.length?{}:{length:'evening'}],[/^(big|huge|deep|epic)(?: games?| ones?|(?=$|[,.]))/,(m,set)=>set.length?{}:{length:'long'}],
  [/^(with (my |the |some )?(friends?|crew|lads|boys|girls|squad|mates|others|people)|multi ?player|co ?op|coop|together|friends)\b(?! campaign)/,()=>({company:'friends'})],
  [/^(alone|solo|by myself|on my own|single ?player|just me|offline|at sea)\b/,()=>({company:'solo'})],
  [/^(controller|gamepad|pad|sofa|couch|tv)\b(?! co)/,()=>({device:'controller'})],[/^(steam ?deck|deck|handheld|in bed|bed)\b/,()=>({device:'handheld'})],[/^(keyboard( and mouse)?|mouse|desk|kbm)\b/,()=>({device:'kbm'})],
  [/^((so |dead |very )?(tired(?! of)|exhausted|sleepy|wiped|knackered|drained)|low energy|brain ?dead|running on empty|hungover)\b/,()=>({energy:'dead'})],
  [/^(focused|focussed|locked in|(wide )?awake|sharp|energetic|a challenge|challenging|challenge)\b/,()=>({energy:'locked'})],
  [/^(surprise me|wildcard|unexpected|random)\b/,()=>({risk:'wildcard'})],[/^(safe( bet| pick)?|sure thing)\b/,()=>({risk:'safe'})],[/^(whatever|chaos)\b/,()=>({risk:'chaos'})],
  [/^(favou?rites?|favs?)\b/,()=>({favs:true})],[/^pinned\b/,()=>({pins:true})]
];

const NAMES=GAMES.map(g=>({g,n:plain(g.name).replace(/[.,']/g,'')}));
/* A tag or mood that covers at least as many words as a half-matched title wins: "survival", "grand strategy", "a story". */
function namesATag(words,n){
  const w=/^(a|an|the|some)$/.test(words[0])&&words.length>1?words.slice(1):words,skip=words.length-w.length,t=tagAt(w),m=MOOD_WORDS.map(([re])=>w.join(' ').match(re)).find(Boolean);
  return Math.max(t?.used||0,m?m[0].trim().split(' ').length:0)+skip>=n;
}
/* "like dark souls and short": the longest run of words after "like" that names a game you own. */
function gameAt(words){
  for(let n=Math.min(7,words.length);n>0;n--){
    const phrase=words.slice(0,n).join(' ').replace(/[.,']/g,'');
    if(n===1&&(phrase.length<3||SKIP.has(phrase)))return null;
    const hits=NAMES.filter(x=>x.n===phrase||x.n.startsWith(phrase+' ')||x.n.startsWith(phrase+':')||x.n==='the '+phrase||x.n.startsWith('the '+phrase+' '));
    if(hits.length&&!hits.some(x=>x.n===phrase||x.n==='the '+phrase)&&namesATag(words,n))continue;
    if(hits.length){hits.sort((a,b)=>(b.n===phrase)-(a.n===phrase)||b.g.hours-a.g.hours||a.n.length-b.n.length);return {game:hits[0].g,used:n}}
  }
  return null;
}
function tagAt(words){
  for(let n=Math.min(4,words.length);n>0;n--){
    const key=words.slice(0,n).map(w=>singular(w.replace(/[.,]/g,''))).join('');
    if(Object.hasOwn(ALIASES,key))return {tag:ALIASES[key],used:n};
    if(TAG_BY_KEY.has(key)&&!(n===1&&SKIP.has(words[0])))return {tag:TAG_BY_KEY.get(key),used:n};
  }
  return null;
}

/* Turkish requests are turned into the English words above first. "x gibi" and "x olmasın" come after their noun. */
const TURKISH=[
  [/\bcok oyunculu\b/g,'multiplayer'],
  [/\b(?:(?:bir|tek|1) (?:aksam|gece|gun|oturus)|\d+(?:\.\d+)? saat)(?:da|de|ta|te) bitme(?:yen|sin|z)\b/g,'longer than one evening'],[/\b(?:bir|tek|1) (?:aksam|gece|gun|oturus)(?:da|de|ta|lik|luk)(?: (?:bit\w*|suren))?\b|\bbu (?:aksam|gece) bit\w*/g,'one evening'],[/\bhafta ?sonu(?:nda|na|luk|nu)?(?: (?:bit\w*|icin))?\b/g,'weekend'],
  [/\b(\d+(?:\.\d+)?) saat(?:ten|den) (?:az|kisa) (?:oynadi\w*)\b/g,'under $1 hours played'],
  [/\b(?:en fazla |en cok |en az )?(\d+(?:\.\d+)?) saat(?:im|imiz)\b(?: (?:var|kaldi))?|\b(?:en fazla |en cok |en az )?(\d+(?:\.\d+)?) saat(?:lik|ten az|ten fazla)?(?: (?:bir|bos|kadar))* (?:(?:vakt|vakit|zaman)\w*|sure(?:m|miz)?)\b(?: (?:var|kaldi))?/g,(_,a,b)=>`i have ${a||b} hours`],
  [/\bkisa (?:bir |bos )*(?:vaktim|zamanim|surem)\b/g,'short session'],[/\buzun (?:uzun )?oyna\w*/g,'long session'],[/\b(\d+) ?\+ saat(?:lik)?\b/g,'at least $1 hours long'],[/\b(\d+(?:\.\d+)?) saatin altinda(?: (?:bit\w*|suren|olan))?\b/g,'at most $1 hours long'],[/\b(\d+(?:\.\d+)?) saatin ustunde(?: (?:suren|olan))?\b/g,'at least $1 hours long'],
  [/\b(?:en az|minimum) (\d+(?:\.\d+)?) saat(?:lik)?(?: sur\w*)?\b/g,'at least $1 hours long'],[/\b(?:en fazla|en cok|maksimum|max) (\d+(?:\.\d+)?) saat(?:lik)?( sur\w*)?\b|\b(\d+(?:\.\d+)?) saat(?:lik)? (?:max|maksimum)\b/g,(_,a,b,c)=>`at most ${a||c} hours${b?' long':''}`],
  [/\b(\d+(?:\.\d+)?) saat(?:te|de|lik)?(?: surede)? (?:bit\w*|sur(?:en|sun|ecek))\b/g,'$1 hours long'],[/\b(\d+(?:\.\d+)?) saat(?:ten|den) (?:kisa|az)(?: (?:suren|bit\w*))?\b/g,'at most $1 hours long'],[/\b(\d+) saat(?:ten|den) (?:uzun|fazla)(?: suren)?\b/g,'at least $1 hours long'],
  [/\b(\d+) saatlik\b/g,'$1 hours long'],[/\bkisa sure(?:de|n|li)?(?: bit\w*)?\b/g,'short'],[/\buzun (?:soluklu|sureli|suren)\b/g,'long'],[/\bkisa oturum\w*\b/g,'short session'],[/\b(?:vaktim|zamanim|surem|biten|bitsin|bitecek|sursun|ne oynasam|ne oynayayim|ne oynayalim|mi|mu|lazim|gerek)\b/g,'something'],
  [/\byarim saat(im|lik)?\b/g,'half an hour'],[/\b(bir|1) saat(im|lik)?\b/g,'an hour'],[/\b(iki|uc) saat(im|lik)?\b/g,'two hours'],[/\b(\d+) saat(im|lik)?\b/g,'$1 hours'],[/\b(\d+) (dakika|dk)(m|lik)?\b/g,'$1 minutes'],[/\b((butun|tum) (gece|aksam|gun)|gece boyu)\b/g,'all night'],
  [/\b(hic )?(oynamadigim|acmadigim|denemedigim)\b/g,'never played'],[/\b(arkadas(lar)?(im)?(la|larla|lar)?|arkadaslarimla|beraber|birlikte)( oyna\w*)?\b/g,'with friends'],[/\b(tek basima|yalniz|tek kisilik)\b/g,'alone'],
  [/\b(cok )?(yorgunum|yorgun|bitkinim|uykum var)\b/g,'tired'],[/\bacik dunya\b/g,'open world'],[/\bhayatta kalma\b/g,'survival'],[/\b(elestirmenlerin (sevdigi|begendigi)|odullu)\b/g,'critically acclaimed'],
  [/\bkorku\w*\b/g,'horror'],[/\bkisa\b/g,'short'],[/\buzun\b/g,'long'],[/\b(hikaye|hikayeli|senaryolu)\b/g,'story'],[/\bstrateji\b/g,'strategy'],[/\b(rahat|sakin|rahatlatici|dinlendirici)\b/g,'chill'],[/\b(kesif|kesfetmeli)\b/g,'exploration'],[/\bzor\b/g,'punishing'],[/\bkolay\b/g,'easy'],[/\brekabetci\b/g,'competitive'],[/\bortacag\b/g,'medieval'],
  [/\bzombi(li)?\b/g,'zombies'],[/\buzay\b/g,'space'],[/\byaris\b/g,'racing'],[/\b(araba|arabali)\b/g,'driving'],[/\bbulmaca\b/g,'puzzle'],[/\bkomik\b/g,'funny'],[/\bkorsan(li)?\b/g,'pirates'],[/\bnisanci\b/g,'shooter'],[/\bsavas\b/g,'war'],[/\bgizlilik\b/g,'stealth'],[/\biyi puanli\b/g,'highly rated'],
  [/\b(oyun(u|lar|lari)?|bir ?sey(ler)?|istiyorum|isterim|olsun|bana|ama|ve|icin|bu|bir|aksam|gece|gun|cok|biraz|var|oynamak|oynayalim|oneri|oner|ver)\b/g,'something'],
];
const SAYI={bir:1,iki:2,uc:3,dort:4,bes:5,alti:6,yedi:7,sekiz:8,dokuz:9,on:10,yirmi:20,otuz:30,kirk:40,elli:50,yuz:100};
function english(s){
  if(!/\b(hafta ?sonu\w*|(bir|tek|bu) (aksam|gece|gun|oturus)\w*|biten|gibi|olmasin|surmesin|gecmesin|sevmem|istemem|istemiyorum|haric|oyun\w*|istiyorum|saat\w*|dakika\w*|korku\w*|kisa|uzun|hikaye\w*|strateji|sakin|rahat|yorgun\w*|arkadas\w*|oynamadigim|yalniz|tek basima|tek kisilik|bir ?sey\w*|olsun|uzay|komik|korsan\w*|savas|yaris|zombi(li)?|ortacag|bulmaca|nisanci|tarzi|benzeri|acik dunya|hayatta kalma|gizlilik|rekabetci|kesif|butun gece|gece boyu|yarim saat|iyi puanli|odullu|kolay|beraber|birlikte|cok oyunculu)\b/.test(s))return s;
  s=s.replace(/([^,]+?) (gibi|tarzi|benzeri)\b/g,(all,c)=>{const w=c.trim().split(' ');for(let i=0;i<w.length;i++)if(gameAt(w.slice(i))?.used===w.length-i)return ` ${w.slice(0,i).join(' ')}, like ${w.slice(i).join(' ')},`;return all});
  s=s.replace(/(\d),(\d) saat/g,'$1.$2 saat').replace(/\b(on|yirmi|otuz|kirk|elli) (bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz)(?= (?:bucuk )?saat)/g,(_,a,b)=>SAYI[a]+SAYI[b]).replace(/\b(bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on|yirmi|otuz|kirk|elli|yuz)(?= (?:bucuk )?saat)/g,w=>SAYI[w]).replace(/\b(\d+) bucuk saat/g,'$1.5 saat').replace(/\b(\d+) saat (\d+) (?:dakika|dk)(m|miz)?\b/g,(_,h,m,mine)=>`${+(+h+m/60).toFixed(2)} saat${mine?'im':''}`);
  s=s.replace(/\b(\d+(?:\.\d+)?) saat(?:ten|den) (?:fazla|uzun) oyna(?:mak ist\w*|yamam|mam|mayacagim|mayalim)\b|\ben az (\d+(?:\.\d+)?) saat oyna\w*(?: ist\w*)?/g,(_,a,b)=>`${a||b} saatim var`).replace(/\b(\d+) saat (?:ustu|uzeri)\b/g,'en az $1 saatlik').replace(/\b(\d+) saat alti\b/g,'en fazla $1 saatlik').replace(/\b(\d+(?:\.\d+)?) saatlik(?= (?:\w+ ){0,2}(?:oturum|seans|yolcul|ucus|mola))/g,'$1 saatim var').replace(/\b(?:oturum|seans|yolcul)\w*/g,'');
  const no='(?:olmasin|olmayan|istemiyorum|istemem|sevmiyorum|sevmem|haric|degil|surmesin|surmeyen|surmeyecek)';
  s=s.replace(new RegExp(String.raw`\b(acik dunya|hayatta kalma|cok oyunculu|\w+) (?:ve|veya|ya da) (?=(?:cok )?(?:uzun|kisa)(?: oyun\w*)? ${no})`,'g'),'$1 olmasin, ').replace(new RegExp(String.raw`\b(\d+(?:\.\d+)?) saat(?:ten|den|i)?(?: (?:fazla|uzun|cok))? (?:${no.slice(3)}|\b(\d+(?:\.\d+)?) saati gec(?:mesin|meyen)`,'g'),(_,a,b)=>`at most ${a||b} hours long`)
    .replace(new RegExp(String.raw`\b(?:cok |fazla |asiri |o kadar )*(uzun|kisa)(?: (?:bir|soluklu|sureli|suren|oyun\w*|bir ?sey\w*))*(?: (?!${no})(acik dunya|hayatta kalma|cok oyunculu|\w+)(?: oyun\w*| bir ?sey\w*)?)? ${no}\b`,'g'),(_,w,noun)=>`, no ${w==='uzun'?'long':'short'},${noun?' '+noun:''}`);
  s=s.replace(/((acik dunya|hayatta kalma|cok oyunculu|\S+)( ve \S+)?)( oyun\w*| bir ?sey\w*| bir sey)? (olmasin|olmayan|istemiyorum|istemem|sevmiyorum|sevmem|haric|degil)\b/g,(_,n)=>`, no ${n.replace(' ve ',' or ')},`);
  for(const [re,to] of TURKISH)s=s.replace(re,to);return s.replace(/(something ?)+/g,'something ').replace(/^[ ,]+/,'').replace(/ ,/g,',').replace(/\s+/g,' ').trim();
}

/* Rewrites the many ways of saying a span of time into the few that the rules below read. */
const NUMBERS={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twelve:12,fifteen:15,twenty:20,thirty:30,forty:40,fifty:50};
const TO_FINISH=String.raw`(?:(?:about|around|under|less than|at most|a|an|one|the|this|single|few|couple|of|\d+(?:\.\d+)?)(?: |(?=[a-z])))+(?:hours?|hrs?|h|evenings?|nights?|sitting|days?|weekend|weeks?)\b`;
function tidy(s){
  return s.replace(/\ban hour and a half\b/g,'1.5 hours').replace(/\b([a-z]+|\d+) and a half (?=hours?\b)/g,(all,w)=>NUMBERS[w]||+w?`${NUMBERS[w]||w}.5 `:all).replace(/\b(two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|fifty)(?= hours?\b)/g,w=>NUMBERS[w])
    .replace(/\b(?:doesn'?t|won'?t|didn'?t|wouldn'?t|does not|will not) (?:take|last|need|require)(?: (?:me|you|us|up|like|about|around))* (\d+(?:\.\d+)?) ?\+? ?(?:h|hrs?|hours?)\b\+?(?: (?:long|to (?:beat|finish|complete)))?/g,'not over $1 hours long')
    .replace(/\b(\d+) ?(?:h|hrs?|hours?)(?: and)? (\d+) ?(?:m|mins?|minutes?)\b/g,(_,h,m)=>`${+(+h+m/60).toFixed(2)} hours`)
    .replace(/\b(?:doesn'?t|won'?t|wouldn'?t|shouldn'?t|can'?t|cannot|haven'?t|does not|will not|should not)(?: (?:have|need) to)?(?: (?:take|be|last|run|got|go on))*(?: for)?(?= (?:(?:too|very|so|that|overly) )*(?:long|huge)\b| (?:more than|longer than|over) (?:\d|an? |one ))/g,'not')
    .replace(new RegExp(String.raw`\b(?:finish|beat(?! '?em\b)|complete|get through) ((?:(?!(?:i|it|them|started|already|in|within)\b)[^\s,]+ ){1,5})(?:in|within) (?=${TO_FINISH})`,'g'),'$1beat in ')
    .replace(/\b(?:i have|i've got|i've|ive got|have|got|with) (?:(?:the|a|this|whole|entire|free|long|all) )*weekend(?: (?:off|free|to myself|ahead))*\b/g,'all weekend').replace(/(\d ?(?:h|hrs?|hours?)(?: free)?) (?:this|on the|over the|at the) weekend\b/g,'$1')
    .replace(/\bno long (?:sessions?|sittings?|nights?)\b|\bshort(?=(?: \w+){1,2} (?:runs|matches|rounds|bursts|sessions)\b)/g,'short session').replace(/\bno short (?:sessions?|sittings?)\b/g,'long session');
}
export function parse(text){
  const set={},terms=[],unknown=[];let s=tidy(english(plain(text))),not=false,used=false;
  const ending=/\b(finish\w*|beat\w*|complet\w*|done|get through|wrap up|over|clear)\b/.test(s);
  const term=t=>{if(!terms.some(x=>x.type===t.type&&x.id===t.id))terms.push({...t,not})};
  while(s){
    if(/^[,.]/.test(s)){not=false;s=s.replace(/^[,. ]+/,'');continue}
    if(not&&used&&/^(with|on|for|please|just|only|something|anything|some|i|i'm|im|i'd|give|show|find|want|tonight|instead|let's|lets)\b/.test(s))not=false;
    let m=s.match(/^(something |anything |games? |more )?(like|similar to|in the style of|reminds me of) /);
    if(m){const hit=gameAt(s.slice(m[0].length).replace(/,.*$/,'').split(' '));if(hit){term({type:'like',id:hit.game.appid});s=s.slice(m[0].length).split(' ').slice(hit.used).join(' ');not=false;continue}}
    if((m=s.match(/^(rated )?(under|below|less than) [1-9]\d ?%( rating| rated)?/))){unknown.push(m[0]);s=s.slice(m[0].length).trim();continue} // there is no upper limit to set
    if((m=s.match(/^(?:longer|more) than (?:an?|one|a single|the) (?:evening|night|sitting|day)\b/))){unknown.push(m[0]);s=s.slice(m[0].length).trim();continue} // no lower limit to set below 25 hours
    let done=false;
    const lead=tagAt(s.split(' ')),longer=m=>lead?.tag&&lead.used>1&&lead.used>m[0].trim().split(' ').length;
    const past=not&&s.match(/^(?:over|above|more than|longer than|past) /),timed=!not?duration(s,set,ending):past?duration(s.replace(past[0],'at most '),set,ending):null;
    if(timed){Object.assign(set,timed.set);if(not)used=true;s=s.slice(timed.used+(past?past[0].length-'at most '.length:0)).trim();continue}
    if(!not)for(const [re,fn] of PHRASES){m=s.match(re);const got=m&&m[0]&&!longer(m)&&fn(m,set);if(got){Object.assign(set,got);s=s.slice(m[0].length).trim();done=true;break}}
    if(done)continue;
    if((m=s.match(/^(not|no|without|nothing|anything but|except|non|isn't|isnt|avoid|hate|(don't|dont|do not)(?! (know|mind|care(?! about)))|never(?! (get|done|mind))|(sick|tired|bored) of) /))){not=true;used=false;s=s.slice(m[0].length);continue}
    if(not&&(m=s.match(/^(multi ?player|co ?op|friends|pvp|online)\b/))){set.company='solo';used=true;s=s.slice(m[0].length).trim();continue}
    if(not&&!(lead?.tag&&lead.used>1)&&(m=s.match(/^(?:too |very |so |that |overly |super )*(?:(long|huge|big|epic|endless)|short)(?: games?| ones?)?(?=$|[,.]| (?:but|and|or|please|with|for|on|tonight)\b)/))){if(m[1]?set.length!=='evening':!set.length)set.length=m[1]?'weekend':'long';used=true;s=s.slice(m[0].length).trim();continue}
    for(const [re,mood] of MOOD_WORDS){m=s.match(re);if(!m||longer(m))continue;used=true;if(!not&&!set.mood)set.mood=mood;else if(set.mood!==mood||not)term({type:'mood',id:mood});s=s.slice(m[0].length).trim();done=true;break}
    if(done)continue;
    const words=s.split(' '),tag=tagAt(words);
    if(tag){used=true;if(tag.tag)term({type:'tag',id:tag.tag});const comma=/[,.]$/.test(words[tag.used-1]);s=words.slice(tag.used).join(' ');if(comma)not=false;continue}
    const w=words.shift(),bare=w.replace(/[,.]+$/,'');if(/[,.]$/.test(w))not=false;
    if(bare&&!SKIP.has(bare)&&!/^\d+$/.test(bare)){unknown.push(bare);used=true};
    if(bare==='but')not=false;
    s=words.join(' ');
  }
  return {set,terms,unknown:[...new Set(unknown)]};
}
export function termLabel(t){
  const name=t.type==='like'?`like ${GAMES.find(g=>g.appid===t.id)?.name||'?'}`:t.type==='mood'?MOODS[t.id].toLowerCase():t.id.trim();
  return t.not?`not ${name}`:name;
}
