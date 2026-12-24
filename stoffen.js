'use strict';
/* Voedingsstoffen. d = advies per dag (Gezondheidsraad/EFSA via Voedingscentrum 05-2025), m = bovengrens per dag om onder te blijven,
   ul = veilige bovengrens (nw: geen waarschuwing, want uit groente en volkoren is veel niet schadelijk), c = NEVO-codes, o = naam bij Open Food Facts met omrekening vanuit gram. */
const STOF=[
{k:'kcal',n:'Calorieën',u:'kcal',g:'macro',c:'ENERCC'},
{k:'prot',n:'Eiwit',u:'g',g:'macro',c:'PROT',o:['proteins',1]},
{k:'carb',n:'Koolhydraten',u:'g',g:'macro',c:'CHO',o:['carbohydrates',1]},
{k:'sug',n:'waarvan suikers',u:'g',g:'macro',c:'SUGAR',o:['sugars',1]},
{k:'fat',n:'Vet',u:'g',g:'macro',c:'FAT',o:['fat',1]},
{k:'sat',n:'waarvan verzadigd',u:'g',g:'macro',c:'FASAT',o:['saturated-fat',1],m:s=>s.kcal*.1/9},
{k:'fib',n:'Vezels',u:'g',g:'macro',c:'FIBT',o:['fiber',1],d:s=>s.sex==='v'?30:40},
/* Zoutgrens: eigen keuze van 8 g per dag vanwege sport. De algemene richtlijn is hooguit 6 g (2400 mg natrium). */
{k:'na',n:'Zout',u:'g',x:.0025,q:'natrium in mg',g:'macro',c:'NA',o:['sodium',1e3],m:()=>3200},
{k:'mono',n:'Enkelvoudig onverzadigd',u:'g',g:'vet',c:'FAMSCIS',o:['monounsaturated-fat',1]},
{k:'poly',n:'Meervoudig onverzadigd',u:'g',g:'vet',c:'FAPU',o:['polyunsaturated-fat',1]},
{k:'trans',n:'Transvet',u:'g',g:'vet',c:'FATRS',o:['trans-fat',1],m:s=>s.kcal*.01/9},
{k:'ala',n:'Plantaardige omega 3 (ALA)',u:'g',g:'vet',c:'F18:3CN3',o:['alpha-linolenic-acid',1],d:s=>s.kcal*.01/9},
{k:'o3',n:'Omega 3 uit vis (EPA en DHA)',u:'g',g:'vet',calc:1,d:()=>.2},
{k:'epa',n:'EPA',hide:1,u:'g',g:'vet',c:'F20:5CN3',o:['eicosapentaenoic-acid',1]},
{k:'dha',n:'DHA',hide:1,u:'g',g:'vet',c:'F22:6CN3',o:['docosahexaenoic-acid',1]},
{k:'chol',n:'Cholesterol',u:'mg',g:'vet',c:'CHORL',o:['cholesterol',1e3]},
{k:'a',n:'Vitamine A',u:'µg',g:'vit',c:'VITA_RAE|VITARAE|VITA',o:['vitamin-a',1e6],d:s=>s.sex==='v'?690:800,ul:3000,nw:1},
{k:'b1',n:'Vitamine B1',u:'mg',g:'vit',c:'THIA',o:['vitamin-b1',1e3],d:s=>s.kcal*.0004184},
{k:'b2',n:'Vitamine B2',u:'mg',g:'vit',c:'RIBF',o:['vitamin-b2',1e3],d:()=>1.6},
{k:'b3',n:'Vitamine B3',u:'mg',g:'vit',c:'NIA',o:['vitamin-pp',1e3],d:s=>s.kcal*.0066944},
{k:'b5',n:'Vitamine B5',u:'mg',g:'vit',c:'PANTAC',o:['pantothenic-acid',1e3],d:()=>5},
{k:'b6',n:'Vitamine B6',u:'mg',g:'vit',c:'VITB6',o:['vitamin-b6',1e3],d:s=>s.sex!=='v'&&s.age>50?1.8:1.5,ul:12},
{k:'b11',n:'Foliumzuur (B11)',u:'µg',g:'vit',c:'FOL',o:['vitamin-b9',1e6],d:()=>300},
{k:'b12',n:'Vitamine B12',u:'µg',g:'vit',c:'VITB12',o:['vitamin-b12',1e6],d:()=>2.8},
{k:'c',n:'Vitamine C',u:'mg',g:'vit',c:'VITC',o:['vitamin-c',1e3],d:()=>75},
{k:'d',n:'Vitamine D',u:'µg',g:'vit',c:'VITD',o:['vitamin-d',1e6],d:s=>s.age>=70?20:10,ul:100},
{k:'e',n:'Vitamine E',u:'mg',g:'vit',c:'VITE',o:['vitamin-e',1e3],d:s=>s.sex==='v'?11:13,ul:300},
{k:'k1',n:'Vitamine K',u:'µg',g:'vit',c:'VITK1|VITK',o:['phylloquinone',1e6],d:()=>70},
{k:'cho',n:'Choline',u:'mg',g:'vit',c:'CHOLN',o:['choline',1e3],d:()=>400,ul:3500},
{k:'ca',n:'Calcium',u:'mg',g:'min',c:'CA',o:['calcium',1e3],d:s=>s.age>=70?1200:s.sex==='v'&&s.age>50?1100:s.age<25?1000:950,ul:2500},
{k:'fe',n:'IJzer',u:'mg',g:'min',c:'FE',o:['iron',1e3],d:s=>s.sex==='v'&&s.age<=50?16:11,ul:40},
{k:'mg',n:'Magnesium',u:'mg',g:'min',c:'MG',o:['magnesium',1e3],d:s=>s.sex==='v'?300:350},
{k:'k',n:'Kalium',u:'mg',g:'min',c:'K',o:['potassium',1e3],d:()=>3500},
{k:'p',n:'Fosfor',u:'mg',g:'min',c:'P',o:['phosphorus',1e3],d:()=>550},
{k:'zn',n:'Zink',u:'mg',g:'min',c:'ZN',o:['zinc',1e3],d:s=>s.sex==='v'?7:9,ul:25},
{k:'cu',n:'Koper',u:'mg',g:'min',c:'CU',o:['copper',1e3],d:()=>.9,ul:5},
{k:'mn',n:'Mangaan',u:'mg',g:'min',c:'MN',o:['manganese',1e3],d:()=>3,ul:8,nw:1},
{k:'se',n:'Selenium',u:'µg',g:'min',c:'SE',o:['selenium',1e6],d:()=>70,ul:255},
{k:'i',n:'Jodium',u:'µg',g:'min',c:'ID',o:['iodine',1e6],d:()=>150,ul:600},
{k:'caf',n:'Cafeïne',u:'mg',g:'rest',o:['caffeine',1e3],m:()=>400},
{k:'alc',n:'Alcohol',u:'g',g:'rest',c:'ALC',o:['alcohol',1],m:()=>10},
{k:'water',n:'Water uit eten en drinken',u:'g',g:'rest',c:'WATER',o:['water',1]}];
const SK=Object.fromEntries(STOF.map(s=>[s.k,s]));
const GROEP={macro:'Energie en macro’s',vet:'Vetten',vit:'Vitamines',min:'Mineralen',rest:'Overig'};
const MACRO=['kcal','prot','carb','sug','fat','sat','fib','na'];
/* Eigen indeling: welke stoffen horen bij welk doel. */
const SCORES=[
{id:'vit',n:'Vitamines',k:['a','b1','b2','b3','b5','b6','b11','b12','c','d','e','k1','cho'],main:1},
{id:'min',n:'Mineralen',k:['ca','fe','mg','k','p','zn','cu','mn','se','i'],main:1},
{id:'fib',n:'Vezels',k:['fib'],main:1},
{id:'prot',n:'Eiwit',k:['prot'],main:1},
{id:'lim',n:'Zout, vet en alcohol binnen de grens',k:['na','sat','alc'],main:1},
{id:'spier',n:'Spieren en herstel',k:['prot','kcal','mg','k','ca','d']},
{id:'hart',n:'Hart en vaten',k:['fib','sat','na','k','o3','ala']},
{id:'bot',n:'Botten',k:['ca','d','k1','mg','p','prot']},
{id:'weer',n:'Afweer',k:['c','d','a','zn','se','b6','b11','b12','fe','cu']},
{id:'ener',n:'Energie en bloed',k:['fe','b12','b11','b1','b2','b3','b5','b6','mg','cu']}];
/* Deze stoffen staan op een product; o3 wordt berekend. */
const OPP=STOF.filter(s=>!s.calc);
