'use strict';
/* ---------- Beeld: kleuren per macro, eetmoment en soort eten ----------
   Elke macro heeft overal dezelfde kleur (app.css: --c-kcal, --c-prot, --c-carb, --c-fat). Of je goed zit, staat er in woorden bij,
   met een oranje of rood label als het opvalt. Kleur is dus nooit de enige aanwijzing. */
const MKORT={kcal:'Calorieën',prot:'Eiwit',carb:'Koolhydraten',fat:'Vet'};
const munit=k=>k==='kcal'?' kcal':' g';
/* Wat er nog over is, of hoeveel je ernaast zat. open = de dag loopt nog of is niet volledig ingevuld. */
function over4(k,v,open){
  const d=Math.round(goal(k))-Math.round(v),t=tonePlan(k,v,open),bad=t==='mid'||t==='bad',a=f(Math.abs(d),0)+(k==='kcal'?'':' g');
  if(!d)return{t:'precies goed'};
  if(d>0)return open?{t:'nog '+a}:bad?{t:a+' te weinig',c:t}:{t:'−'+a};
  return bad?{t:a+' te veel',c:t}:{t:'+'+a};
}
/* Boven je doel loopt de balk vol en laat een streepje zien waar je doel lag. */
const mbar=(k,v)=>{const r=v/goal(k)||0;return`<span class="bar b-${k}"><i style="width:${Math.min(100,Math.max(0,r*100)).toFixed(1)}%"></i>${r>1.02?`<u style="left:${(100/r).toFixed(1)}%"></u>`:''}</span>`};
const bars=(v,open)=>`<div class="mb">${['kcal','prot','carb','fat'].map(k=>{const r=over4(k,v[k],open),p=f(v[k]/goal(k)*100||0,0);return`<button class="mb-${k}" data-a="mac" data-k="${k}" aria-label="${MKORT[k]}: ${f(v[k],0)} van ${f(goal(k),0)}${munit(k)}, ${p}%, ${r.t}. Bekijk waar het uit komt."><span class="ml"><b>${MKORT[k]}</b><span class="mv">${f(v[k],0)}<small> / ${f(goal(k),0)}${k==='kcal'?'':' g'}</small></span><span class="mr">${r.c?`<em class="st ${r.c}">${r.t}</em>`:`<span class="mp">${p}%</span><em>${r.t}</em>`}</span></span>${mbar(k,v[k])}</button>`}).join('')}</div>`;
/* Smalle balk die bovenaan verschijnt zodra de grote balken uit beeld zijn. */
const mini=(v,open)=>`<div class="mini"><div>${['kcal','prot','carb','fat'].map(k=>{const d=Math.round(goal(k))-Math.round(v[k]),n=k==='kcal'?'Kcal':k==='carb'?'Koolh.':MKORT[k];return`<button data-a="mac" data-k="${k}" aria-label="${MKORT[k]}: ${f(Math.abs(d),0)}${munit(k)} ${d<0?'boven':'onder'} je doel"><span><i class="dot b-${k}"></i>${n}</span><b>${d<0?'+'+f(-d,0):(open?'nog ':'−')+f(d,0)}</b>${mbar(k,v[k])}</button>`}).join('')}</div></div>`;
function miniShow(){const m=$('.mini'),s=$('.sum');if(m&&s)m.classList.toggle('on',s.getBoundingClientRect().bottom<8)}
addEventListener('scroll',miniShow,{passive:true});

/* ---------- Eetmomenten ---------- */
const MICO={
ontbijt:'<path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 4v4M4.5 9.5l2 2M19.5 9.5l-2 2M9.5 6.5L12 4l2.5 2.5"/>',
lunch:'<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
avond:'<path d="M7 3v7a2.5 2.5 0 0 1-5 0V3M4.5 12.5V21M4.5 3v6M19 21v-7h-3.5V8c0-3 1.5-5 3.5-5z" transform="translate(1.2 0)"/>',
snack:'<path d="M12 7.5c-1.8-1.7-6.8-1.6-6.8 4.2 0 4.6 3 8.8 5 8.8.8 0 1.1-.4 1.8-.4s1 .4 1.8.4c2 0 5-4.2 5-8.8 0-5.8-5-5.9-6.8-4.200zM12 7.500c0-2.2 1-3.8 3-4.5"/>',
sport:'<path d="M3 9.500v5M6 7v10M18 7v10M21 9.500v5M6 12h12"/>',
bed:'<path d="M20 14.500A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.500z"/>',
cron:'<path d="M4 5h16v15H4zM4 10h16M8 3v4M16 3v4"/>'
};
const mealKind=m=>{const n=m.name||'';return m.id==='cron'?'cron':isIntra(m)||/training|workout|\bgym\b|sport/i.test(n)?'sport':/ontbijt|breakfast|ochtend/i.test(n)?'ontbijt':/lunch|middag/i.test(n)?'lunch':/\bbed|slapen|nacht/i.test(n)?'bed':/avond|diner|dinner/i.test(n)?'avond':'snack'};
const mealBadge=k=>`<span class="mbadge" aria-hidden="true"><svg viewBox="0 0 24 24">${MICO[k]}</svg></span>`;
const mealLine=v=>`<p class="mline">${[['prot','eiwit'],['carb','koolh.'],['fat','vet']].map(([k,l])=>`<span class="d-${k}"><b>${f(v[k],0)}</b> g ${l}</span>`).join('')}</p>`;

/* ---------- Plaatje per soort eten ----------
   De eerste regel die past, wint. Specifieke namen staan daarom boven algemene. */
const FICO=[
['🍔',/burger(?!brood)(?!.*(kruiden|saus))/],['🌭',/hot ?dog(?! bun)/],['🍕',/pizz/],['🫒',/olijven|olives/],['🥚',/eieren\b/],['🌽',/sweetcorn/],['⚡',/ultra (white|rosa|fiesta|peach|gold)|ultra, european|workout stack/],['💊',/\bzinc\b/],['🍞',/\bwasa\b/],['🍫',/hagelmix/],
['🍗',/kipnugget|kiphaas|chicken wing/],['🥚',/^(ei|egg)\b/],['🌾',/bloem\b|\bflour|volkorenmeel|zetmeel|starch|flatbread mix/],
['🫒',/olijf|olive|(?<!levert)olie\b|\boil\b/],['🥛',/chocolademelk/],['🍵',/thee\b/],
['🍞',/sourdough|flatbread|pistolet|kaiser|\bbun\b|broodje(?! ?(kip|gezond))|bolletjes/],['🍘',/rijstwafel|rice cakes?\b|rice cracker|corn (cakes|cracker|wafer)|cracotte/],
['🥤',/milkshake/],['⚡',/preworkout|pre pro|crank/],['💊',/\bmulti\b|athlete stack|caffeine|hydroload|isotonic/],
['🥫',/\b(saus|sauce|jam)\b|saus\b|chilisaus|ketchup|salsa|sriracha|sri racha/],
['🥣',/\boats?\b|havermout|froot loops|frosties|kellogg/],['🌮',/krb|kibble|gyros|bibimbap|poke bowl|taco/],['🍫',/bueno|eiwitreep|\bbars?\b|flapjack|barres/],
['💊',/vitamin|multi ?vit|supplement|capsule|omega|visolie|fish oil|levertraan|magnesium|\bzink|creatin|tablet|\bd3\b|ashwa|melaton|calcium \d|elektrolyt|electrolyt/],
['⚡',/energy ?drink|energydrank|monster|red ?bull|pre ?-?workout|\bpump\b/],
['🥤',/whey|eiwitpoeder|protein powder|isolate|isolaat|caseine|casein|shake|\bcola\b|coke|fanta|sprite|frisdrank|\bsoda\b|limonade|sportdrank|isotone|aquarius|smoothie/],
['🧃',/sinaasappelsap|appelsap|\bsap\b|juice/],
['☕',/koffie|coffee|espresso|cappuccino|latte/],['🍵',/\bthee\b|\btea\b|matcha/],['💧',/^water\b|mineral water|bronwater/],
['🍺',/\bbier\b|\bbeer\b|pils/],['🍷',/\bwijn\b|\bwine\b|prosecco|champagne/],['🥃',/sterke drank|cocktail|whisk|vodka|\brum\b|\bgin\b/],
['🍕',/pizza/],['🍔',/hamburger|cheeseburger|burger/],['🌯',/wrap|tortilla|burrito|shoarma|d[oö]ner|kapsalon/],['🍣',/sushi/],['🍲',/soep|soup|stamppot|curry|stoof|chili|bouillon/],
['🍦',/\bijs\b|roomijs|ice cream|\bijsje/],['🥞',/pannenkoek|pancake/],['🧇',/wafel|waffle/],
['🍘',/rijstwafel|rice cake|maiswafel/],
['🍫',/chocola|cacao|cocoa|hagelslag|bonbon|\breep\b|\bbar\b|brownie|nutella|hazelnootpasta|\bchoco/],
['🍪',/koek|cookie|biscuit|specul|biscoff|stroopwafels?\b|kruidnoten|kruidnoot|pepernoot|pepernoten|oreo|lady fingers|haverkick|prince/],['🍰',/taart|\bgebak\b|cake|tiramisu|cheesecake|mousse|muffin|oliebol|stol\b|donut/],
['🍬',/snoep|candy|winegum|haribo|gummi|drop\b|zuurtje|marshmallow|skittles|swedish fish|lolly|toffee|drop(mix|pen|toppers|fruit)|dropp|marshm/],
['🥜',/pindakaas|peanut|pinda|amandelpasta|almond butter|noten|nuts|amandel|almond|walnut|walnoot|cashew|pistach|pecan|hazelnoot/],
['🌱',/chiazaad|lijnzaad|sesam|pitten|\bseeds?\b|tahin/],
['🍿',/popcorn/],['🥔',/chips|crisps|cheetos|lay.s\b|nibb/],['🍟',/friet|frites|fries|patat/],
['🧂',/keukenzout|\bsalt\b|zout\b|xanthan|kaneel|cinnamon|peper\b|pepper, black|kruiden|spice|seasoning|paprikapoeder|knoflookpoeder|bakpoeder/],
['🥫',/saus|sauce|ketchup|mayonaise|mayo|mosterd|mustard|sriracha|pesto|dressing|tomatenpuree|sambal|tomatenblokjes|passata/],
['🍯',/honing|honey|stroop|syrup|siroop|\bjam\b|suiker|sugar|agave/],
['🫒',/olijf|olive|\bolie\b|\boil\b/],['🧈',/boter|butter|margarine/],
['🥑',/avocado/],
['🥣',/havermout|havervlok|\boats?\b|oatmeal|muesli|granola|cornflakes|cruesli|smacks|cereal|ontbijtgran|weetabix|brinta/],
['🥚',/\bei\b|\beieren\b|\beggs?\b|roerei|omelet|eiwit van ei|eidooier/],
['🍗',/\bkip|chicken|kalkoen|turkey|kippen|drumstick|nugget/],
['🥓',/spek|bacon|ham\b|salami|chorizo/],['🌭',/worst|sausage|knak|hotdog/],
['🥩',/rund|beef|biefstuk|steak|gehakt|varken|pork|karbonade|lam|lever|vlees|bulgogi|rollade|gourmet/],
['🍤',/garnaal|garnalen|shrimp|mossel|prawn/],['🐟',/zalm|salmon|tonijn|tuna|makreel|haring|sardine|kabeljauw|koolvis|tilapia|\bvis|\bfish\b|\bcod\b/],
['🧀',/kaas|camembert|cheese|mozzarella|feta|cheddar|parmez|brie|emmentaler|ricotta|cottage|h[uü]ttenk/],
['🥛',/melk|milk|yoghurt|yogurt|skyr|kwark|quark|karnemelk|slagroom|\bcream\b|zure room|pudding|kefir|sojadrink|amandeldrink|vla\b/],
['🍞',/brood|bread|toast|bagel|croissant|beschuit|cracker|kn[aä]cke|pita|baguette|\bbun\b|sourdough|desem|bolletje/],
['🍝',/pasta|spaghetti|fusilli|penne|macaroni|noodle|noedel|mie\b|lasagne|gnocchi|bami/],
['🍚',/rijst|\brice\b|couscous|quinoa|bulgur|nasi|risotto/],
['🍠',/zoete aardappel|sweet potato/],['🥔',/aardappel|potato|krieltjes|gratin/],
['🌽',/\bmais|\bcorn\b/],['🥦',/broccoli|bloemkool|cauliflower|spruit|kool\b/],['🥕',/wortel|carrot/],['🥒',/komkommer|cucumber|courgette|zucchini|augurk/],['🍅',/tomaat|tomato|tomaatjes/],['🫑',/paprika|capsicum|bell pepper/],['🍆',/aubergine/],['🍄',/champignon|mushroom|paddenst/],['🧅',/\bui\b|\bonion|\bprei\b|\buien/],['🧄',/knoflook|garlic/],['🎃',/pompoen|pumpkin/],
['🥬',/spinazie|spinach|\bsla\b|lettuce|rucola|andijvie|witlof|boerenkool|kale|peterselie|zuurkool|asperge|selderij/],
['🥗',/salade|salad|groente|vegetable|bietjes|radijs/],
['🫘',/bonen|beans|linzen|lentil|kikkererwt|chickpea|hummus|edamame|tofu|tempeh|erwten|\bpeas\b/],
['🍌',/bana/],['🍓',/aardbei|strawberr/],['🫐',/bessen|berr|bramen|framb/],['🥝',/kiwi/],['🍇',/druif|druiven|grape(?!fruit)|rozijn|raisin/],['🍊',/sinaasappel|orange|mandarijn|grapefruit/],['🍋',/citroen|lemon|limoen|lime/],['🥭',/mango/],['🍍',/ananas|pineapple/],['🍉',/watermeloen|watermelon/],['🍈',/meloen|melon/],['🍐',/\bpeer|\bpear/],['🍑',/perzik|peach|nectarine|abrikoo|abrikoz|apricot/],['🍒',/kers\b|kersen|cherry|cherries|pruim/],['🌴',/dadel|\bdates?\b/],['🥥',/kokos|coconut/],['🍎',/appel|\bapple|fruit/],
['🌾',/bloem\b|flour|volkorenmeel|zetmeel|starch/],['🍴',/./]];
const icoSeen=new Map();
const foodIco=x=>{if(!x)return'❔';const n=norm(x.n+' '+(x.b||''));if(!icoSeen.has(n))icoSeen.set(n,x.sup?'💊':(FICO.find(([,r])=>r.test(norm(x.n)))||FICO.at(-1))[0]);return icoSeen.get(n)};
const ico=e=>`<i class="fi" aria-hidden="true">${e}</i>`;
/* Van een maaltijd laten we het onderdeel met de meeste calorieën zien. */
const groupIco=G=>{const b=[...G].sort((a,b)=>kcalOf(b)-kcalOf(a))[0];return b?foodIco(food(b.f)):'🍴'};
/* Onderste menu. */
const NAVI={home:'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',diary:'<path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8.5 3v18M12 8h4M12 12h4"/>',foods:'<path d="M12 7.500c-1.800-1.700-6.800-1.600-6.800 4.200 0 4.600 3 8.800 5 8.800.8 0 1.100-.4 1.800-.4s1 .4 1.800.4c2 0 5-4.200 5-8.800 0-5.800-5-5.900-6.800-4.200zM12 7.500c0-2.200 1-3.800 3-4.500"/>'};
const navIco=id=>`<svg viewBox="0 0 24 24" aria-hidden="true">${NAVI[id]||NAVI.foods}</svg>`;
