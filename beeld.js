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
/* Vast bovenaan het dagboek, onder de datum: per macro wat er nog over is, de balk en gegeten / doel. */
const mini=(v,open)=>`<div class="mini">${['kcal','prot','carb','fat'].map(k=>{const r=over4(k,v[k],open),d=Math.round(goal(k))-Math.round(v[k]),n=k==='kcal'?'Kcal':k==='carb'?'Koolh.':MKORT[k];return`<button data-a="mac" data-k="${k}" aria-label="${MKORT[k]}: ${f(v[k],0)} van ${f(goal(k),0)}${munit(k)}, ${r.t}. Bekijk waar het uit komt."><span><i class="dot b-${k}"></i>${n}</span><b class="${r.c||''}">${d<0?'+'+f(-d,0):(open?'nog ':'−')+f(d,0)}</b>${mbar(k,v[k])}<small>${f(v[k],0)} / ${f(goal(k),0)}</small></button>`}).join('')}</div>`;

/* ---------- Eetmomenten ---------- */
const gi=n=>`<svg class="gi" aria-hidden="true"><use href="#i-${n}"/></svg>`,tegel=(n,c)=>`<span class="it" style="--c:${c}">${gi(n)}</span>`;
const MICO={ontbijt:'ontbijt',lunch:'lunch',avond:'avond',snack:'appel',sport:'halter',bed:'maan',cron:'agenda'};
const mealKind=m=>{const n=m.name||'';return m.id==='cron'?'cron':isIntra(m)||/training|workout|\bgym\b|sport/i.test(n)?'sport':/ontbijt|breakfast|ochtend/i.test(n)?'ontbijt':/lunch|middag/i.test(n)?'lunch':/\bbed|slapen|nacht/i.test(n)?'bed':/avond|diner|dinner/i.test(n)?'avond':'snack'};
const mealBadge=k=>`<span class="mbadge" aria-hidden="true">${gi(MICO[k])}</span>`;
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
const NAVI={home:'trend',diary:'dagboek',foods:'appel'};
const navIco=id=>gi(NAVI[id]||'appel');
