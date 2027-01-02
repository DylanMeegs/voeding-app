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
/* Vast bovenaan het dagboek, onder de datum: groot wat je aan calorieën over hebt, daaronder de drie macro's met wat je at, je doel en het verschil. */
const mini=(v,open)=>`<div class="mini">${['kcal','prot','carb','fat'].map(k=>{const r=over4(k,v[k],open),d=Math.round(goal(k))-Math.round(v[k]),a=f(Math.abs(d),0),kc=k==='kcal',n=k==='carb'?'Koolh.':MKORT[k];return`<button data-a="mac" data-k="${k}" aria-label="${MKORT[k]}: ${f(v[k],0)} van ${f(goal(k),0)}${munit(k)}, ${r.t}. Bekijk waar het uit komt."><span class="kop">${kc?`<b class="${r.c||''}">${!d?'Precies je doel':`${a} kcal ${d<0?'te veel':open?'over':'te weinig'}`}</b><i>${f(v[k],0)} van ${f(goal(k),0)}</i>`:`<i>${n}</i><b>${f(v[k],0)}<small> / ${f(goal(k),0)} g</small></b><em class="${r.c||''}">${!d?'precies goed':d<0?`${a} g te veel`:open?`nog ${a} g`:`${a} g te weinig`}</em>`}</span>${mbar(k,v[k])}</button>`}).join('')}</div>`;

/* ---------- Eetmomenten ---------- */
const gi=n=>`<svg class="gi" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const MICO={ontbijt:'ontbijt',lunch:'lunch',avond:'avond',snack:'snack',sport:'halter',bed:'maan',cron:'agenda'};
const mealKind=m=>{const n=m.name||'';return m.id==='cron'?'cron':isIntra(m)||/training|workout|\bgym\b|sport/i.test(n)?'sport':/ontbijt|breakfast|ochtend/i.test(n)?'ontbijt':/lunch|middag/i.test(n)?'lunch':/\bbed|slapen|nacht/i.test(n)?'bed':/avond|diner|dinner/i.test(n)?'avond':'snack'};
const macSpans=v=>[['prot','eiwit'],['carb','koolh.'],['fat','vet']].map(([k,l])=>`<span class="d-${k}"><b>${f(v[k],0)}</b> g ${l}</span>`).join('');
const mealLine=v=>`<p class="mline">${macSpans(v)}</p>`;

/* ---------- Plaatje per soort eten ----------
   De eerste regel die past, wint. Specifieke namen staan daarom boven algemene. */
const FICO=[
['hamburger',/burger(?!brood)(?!.*(kruiden|saus))/],['hamburger',/hot ?dog(?! bun)/],['pizza',/pizz/],['droplet',/olijven|olives/],['egg',/eieren\b/],['wheat',/sweetcorn/],['zap',/ultra (white|rosa|fiesta|peach|gold)|ultra, european|workout stack/],['pill',/\bzinc\b/],['sandwich',/\bwasa\b/],['candy',/hagelmix/],
['drumstick',/kipnugget|kiphaas|chicken wing/],['egg',/^(ei|egg)\b/],['wheat',/bloem\b|\bflour|volkorenmeel|zetmeel|starch|flatbread mix/],
['droplet',/olijf|olive|(?<!levert)olie\b|\boil\b/],['milk',/chocolademelk/],['coffee',/thee\b/],
['sandwich',/sourdough|flatbread|pistolet|kaiser|\bbun\b|broodje(?! ?(kip|gezond))|bolletjes/],['cookie',/rijstwafel|rice cakes?\b|rice cracker|corn (cakes|cracker|wafer)|cracotte/],
['cup-soda',/milkshake/],['zap',/preworkout|pre pro|crank/],['pill',/\bmulti\b|athlete stack|caffeine|hydroload|isotonic/],
['soup',/\b(saus|sauce|jam)\b|saus\b|chilisaus|ketchup|salsa|sriracha|sri racha/],
['wheat',/\boats?\b|havermout|froot loops|frosties|kellogg/],['bowl-chopsticks',/krb|kibble|gyros|bibimbap|poke bowl|taco/],['candy',/bueno|eiwitreep|\bbars?\b|flapjack|barres/],
['pill',/vitamin|multi ?vit|supplement|capsule|omega|visolie|fish oil|levertraan|magnesium|\bzink|creatin|tablet|\bd3\b|ashwa|melaton|calcium \d|elektrolyt|electrolyt/],
['zap',/energy ?drink|energydrank|monster|red ?bull|pre ?-?workout|\bpump\b/],
['cup-soda',/whey|eiwitpoeder|protein powder|isolate|isolaat|caseine|casein|shake|\bcola\b|coke|fanta|sprite|frisdrank|\bsoda\b|limonade|sportdrank|isotone|aquarius|smoothie/],
['cup-soda',/sinaasappelsap|appelsap|\bsap\b|juice/],
['coffee',/koffie|coffee|espresso|cappuccino|latte/],['coffee',/\bthee\b|\btea\b|matcha/],['glass-water',/^water\b|mineral water|bronwater/],
['beer',/\bbier\b|\bbeer\b|pils/],['wine',/\bwijn\b|\bwine\b|prosecco|champagne/],['martini',/sterke drank|cocktail|whisk|vodka|\brum\b|\bgin\b/],
['pizza',/pizza/],['hamburger',/hamburger|cheeseburger|burger/],['sandwich',/wrap|tortilla|burrito|shoarma|d[oö]ner|kapsalon/],['fish',/sushi/],['soup',/soep|soup|stamppot|curry|stoof|chili|bouillon/],
['ice-cream-cone',/\bijs\b|roomijs|ice cream|\bijsje/],['cake-slice',/pannenkoek|pancake/],['cake-slice',/wafel|waffle/],
['cookie',/rijstwafel|rice cake|maiswafel/],
['candy',/chocola|cacao|cocoa|hagelslag|bonbon|\breep\b|\bbar\b|brownie|nutella|hazelnootpasta|\bchoco/],
['cookie',/koek|cookie|biscuit|specul|biscoff|stroopwafels?\b|kruidnoten|kruidnoot|pepernoot|pepernoten|oreo|lady fingers|haverkick|prince/],['cake-slice',/taart|\bgebak\b|cake|tiramisu|cheesecake|mousse|muffin|oliebol|stol\b|donut/],
['candy',/snoep|candy|winegum|haribo|gummi|drop\b|zuurtje|marshmallow|skittles|swedish fish|lolly|toffee|drop(mix|pen|toppers|fruit)|dropp|marshm/],
['nut',/pindakaas|peanut|pinda|amandelpasta|almond butter|noten|nuts|amandel|almond|walnut|walnoot|cashew|pistach|pecan|hazelnoot/],
['sprout',/chiazaad|lijnzaad|sesam|pitten|\bseeds?\b|tahin/],
['popcorn',/popcorn/],['bean',/chips|crisps|cheetos|lay.s\b|nibb/],['popcorn',/friet|frites|fries|patat/],
['sprout',/keukenzout|\bsalt\b|zout\b|xanthan|kaneel|cinnamon|peper\b|pepper, black|kruiden|spice|seasoning|paprikapoeder|knoflookpoeder|bakpoeder/],
['soup',/saus|sauce|ketchup|mayonaise|mayo|mosterd|mustard|sriracha|pesto|dressing|tomatenpuree|sambal|tomatenblokjes|passata/],
['droplet',/honing|honey|stroop|syrup|siroop|\bjam\b|suiker|sugar|agave/],
['droplet',/olijf|olive|\bolie\b|\boil\b/],['droplet',/boter|butter|margarine/],
['avocado',/avocado/],
['wheat',/havermout|havervlok|\boats?\b|oatmeal|muesli|granola|cornflakes|cruesli|smacks|cereal|ontbijtgran|weetabix|brinta/],
['egg',/\bei\b|\beieren\b|\beggs?\b|roerei|omelet|eiwit van ei|eidooier/],
['drumstick',/\bkip|chicken|kalkoen|turkey|kippen|drumstick|nugget/],
['ham',/spek|bacon|ham\b|salami|chorizo/],['hamburger',/worst|sausage|knak|hotdog/],
['beef',/rund|beef|biefstuk|steak|gehakt|varken|pork|karbonade|lam|lever|vlees|bulgogi|rollade|gourmet/],
['shrimp',/garnaal|garnalen|shrimp|mossel|prawn/],['fish',/zalm|salmon|tonijn|tuna|makreel|haring|sardine|kabeljauw|koolvis|tilapia|\bvis|\bfish\b|\bcod\b/],
['cheese',/kaas|camembert|cheese|mozzarella|feta|cheddar|parmez|brie|emmentaler|ricotta|cottage|h[uü]ttenk/],
['milk',/melk|milk|yoghurt|yogurt|skyr|kwark|quark|karnemelk|slagroom|\bcream\b|zure room|pudding|kefir|sojadrink|amandeldrink|vla\b/],
['sandwich',/brood|bread|toast|bagel|croissant|beschuit|cracker|kn[aä]cke|pita|baguette|\bbun\b|sourdough|desem|bolletje/],
['bowl-chopsticks',/pasta|spaghetti|fusilli|penne|macaroni|noodle|noedel|mie\b|lasagne|gnocchi|bami/],
['bowl-chopsticks',/rijst|\brice\b|couscous|quinoa|bulgur|nasi|risotto/],
['bean',/zoete aardappel|sweet potato/],['bean',/aardappel|potato|krieltjes|gratin/],
['wheat',/\bmais|\bcorn\b/],['vegan',/broccoli|bloemkool|cauliflower|spruit|kool\b/],['carrot',/wortel|carrot/],['salad',/komkommer|cucumber|courgette|zucchini|augurk/],['apple',/tomaat|tomato|tomaatjes/],['salad',/paprika|capsicum|bell pepper/],['salad',/aubergine/],['vegan',/champignon|mushroom|paddenst/],['salad',/\bui\b|\bonion|\bprei\b|\buien/],['salad',/knoflook|garlic/],['salad',/pompoen|pumpkin/],
['leafy-green',/spinazie|spinach|\bsla\b|lettuce|rucola|andijvie|witlof|boerenkool|kale|peterselie|zuurkool|asperge|selderij/],
['salad',/salade|salad|groente|vegetable|bietjes|radijs/],
['bean',/bonen|beans|linzen|lentil|kikkererwt|chickpea|hummus|edamame|tofu|tempeh|erwten|\bpeas\b/],
['banana',/bana/],['cherry',/aardbei|strawberr/],['grape',/bessen|berr|bramen|framb/],['citrus',/kiwi/],['grape',/druif|druiven|grape(?!fruit)|rozijn|raisin/],['citrus',/sinaasappel|orange|mandarijn|grapefruit/],['citrus',/citroen|lemon|limoen|lime/],['apple',/mango/],['apple',/ananas|pineapple/],['citrus',/watermeloen|watermelon/],['citrus',/meloen|melon/],['apple',/\bpeer|\bpear/],['cherry',/perzik|peach|nectarine|abrikoo|abrikoz|apricot/],['cherry',/kers\b|kersen|cherry|cherries|pruim/],['cherry',/dadel|\bdates?\b/],['nut',/kokos|coconut/],['apple',/appel|\bapple|fruit/],
['wheat',/bloem\b|flour|volkorenmeel|zetmeel|starch/],['utensils',/./]];
const icoSeen=new Map();
const foodIco=x=>{if(!x)return'circle-question-mark';const n=norm(x.n+' '+(x.b||''));if(!icoSeen.has(n))icoSeen.set(n,x.sup?'pill':(FICO.find(([,r])=>r.test(norm(x.n)))||FICO.at(-1))[0]);return icoSeen.get(n)};
const ico=e=>`<i class="fi" aria-hidden="true">${gi(e)}</i>`;
/* Van een maaltijd laten we het onderdeel met de meeste calorieën zien. */
const groupIco=G=>{const b=[...G].sort((a,b)=>kcalOf(b)-kcalOf(a))[0];return b?foodIco(food(b.f)):'utensils'};
/* Onderste menu. */
const NAVI={home:'trend',diary:'dagboek',foods:'apple'};
const navIco=id=>gi(NAVI[id]||'apple');
