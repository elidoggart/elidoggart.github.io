// Indy slugs matched to the regional snow report. Older report URLs often
// use a former name. Omit an association if no report can be verified.
const regions={
  connecticut:{'powder-ridge-0':'powder-ridge-park','mohawk-mountain':'mohawk-mountain'},
  'new-hampshire':{'pats-peak':'pats-peak','ragged-mountain':'ragged-mountain-resort',
    'tenney-mountain':'tenney-mountain','whaleback-mountain':'whaleback-mountain',
    'king-pine':'king-pine','dartmouth-skiway':'dartmouth-skiway','waterville-valley-resort':'waterville-valley',
    'black-mountain-ski-area':'black-mountain','cannon-mountain':'cannon-mountain'},
  massachusetts:{'berkshire-east-mountain-resort':'berkshire-east','bousquet-mountain-0':'bousquet-ski-area'},
  vermont:{'magic-mountain':'magic-mountain','saskadena-six-ski-area':'suicide-six','burke-mountain':'burke-mountain',
    'bolton-valley-resort':'bolton-valley','smugglers-notch-resort':'smugglers-notch-resort','jay-peak-resort':'jay-peak'},
  maine:{'lost-valley':'lost-valley','mt-abram':'mt-abram-ski-resort','black-mountain-of-maine':'black-mountain-of-maine',
    'camden-snow-bowl':'camden-snow-bowl','saddleback-mountain':'saddleback-inc','big-moose':'big-squaw-mountain-ski-resort'},
  'new-york':{'catamount-mountain-resort':'catamount-ski-ride-area','west-mountain':'west-mountain','maple-ski-ridge':'maple-ski-ridge',
    'gore-mountain':'gore-mountain','belleayre-mountain':'belleayre','whiteface-mountain':'whiteface-mountain-resort',
    'titus-mountain':'titus-mountain','snow-ridge':'snow-ridge','greek-peak-mountain-resort':'greek-peak','dry-hill-ski-area':'dry-hill-ski-area',
    'hunt-hollow-ski-club':'hunt-hollow-ski-club','swain-resort':'swain','buffalo-ski-club':'buffalo-ski-club-ski-area','peek-n-peak':'peekn-peak'},
  pennsylvania:{'ski-big-bear':'big-bear','shawnee-mountain-ski-area':'shawnee-mountain-ski-area','montage-mountain':'montage-mountain',
    'spring-mountain-adventures':'spring-mountain-ski-area','bear-creek':'bear-creek-mountain-resort','ski-sawmill':'ski-sawmill',
    'tussey-mountain':'tussey-mountain','blue-knob-all-season-resort':'blue-knob'},
  quebec:{'destination-owls-head':'owls-head','mont-sutton':'mont-sutton','massif-du-sud':'massif-du-sud','mont-blanc':'mont-blanc',
    'camp-fortune':'camp-fortune','centre-vorlage':'vorlage'},
  ontario:{'calabogie-peaks-resort':'calabogie-peaks','loch-lomond':'loch-lomond'},
  virginia:{'bryce-resort':'bryce-resort','massanutten-resort':'massanutten','wintergreen':'wintergreen-resort'},
  maryland:{wisp:'wisp'},
  'west-virginia':{'canaan-valley':'canaan-valley-resort','winterplace-ski-resort':'winterplace-ski-resort'},
  'north-carolina':{'hatley-pointe':'wolf-ridge-ski-resort','cataloochee-ski-area':'cataloochee-ski-area'},
  tennessee:{'ober-mountain':'ober-gatlinburg-ski-resort'},
  michigan:{'treetops-resort':'treetops-resort','nubs-nob-0':'nubs-nob-ski-area','schuss-mountain-at-shanty-creek':'shanty-creek',
    'mt-holiday':'mount-holiday-ski-area','crystal-mountain':'crystal-mountain','marquette-mountain':'marquette-mountain',
    'norway-mountain':'norway-mountain','pine-mountain':'pine-mountain','mont-ripley-ski-area':'mont-ripley','big-powderhorn':'big-powderhorn-mountain'},
  wisconsin:{'sunburst-ski-area':'sunburst','tyrol-basin-ski-and-snowboard':'tyrol-basin',
    'whitecap-mountains-resort':'whitecap-mountain','bruce-mound-winter-sports-area':'bruce-mound'},
  illinois:{'chestnut-mountain-resort':'chestnut-mountain-resort'}
};
export const reportPaths=Object.fromEntries(Object.entries(regions).flatMap(([region,entries])=>
  Object.entries(entries).map(([slug,key])=>[slug,region+'/'+key])));
