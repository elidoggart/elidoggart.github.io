import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
  // Exercise the local catalog without depending on weather, map or routing services.
  await page.route('https://**/*',route=>route.abort());
  await page.route('**/tools/weekend/open.json',route=>route.fulfill({json:{
    checked:new Date().toISOString(),
    runs:{'vermont/mount-snow':{runs:[3,18]},'vermont/stratton-mountain':{runs:[4,12]}},
    closed:{'vermont/okemo-mountain-resort':{reason:'Closed',projected:null}}
  }}));
  await page.goto('/tools/weekend/');
  await expect(page.getByRole('button',{name:'Find places'})).toBeEnabled({timeout:12000});
});

test('outdoor selections survive switching to Saved and Indoors, and can be cleared or restored',async({page})=>{
  const sports=page.getByRole('group',{name:'Outdoor sports'});
  const selected=sports.locator('.sport[aria-pressed=true]');
  const sport=name=>sports.getByRole('button',{name,exact:true});
  const results=page.locator('.list .subtitle');
  const kinds=async()=>[...new Set((await results.allTextContents()).map(s=>s.split('·')[0].trim()))].sort();
  await expect(sports.getByRole('checkbox')).toHaveCount(0);
  await expect(selected).toHaveCount(5);
  const sort=page.getByRole('combobox',{name:'Sort results'});
  await expect(sort).toHaveValue('best');
  const days=await page.locator('.columns .day-strip button').allTextContents();
  expect(days.length).toBeGreaterThan(0);
  await expect(sort.locator('option')).toHaveText(['Best match',...days,'Best weather','Shortest drive']);
  const total=await results.count();
  expect(total).toBeGreaterThan(5);
  await sort.selectOption('0');
  await expect(page.locator('.columns .day-strip button').first()).toHaveAttribute('aria-pressed','true');
  await expect(results).toHaveCount(total);
  await sort.selectOption('best');
  await sports.getByRole('button',{name:'Deselect all'}).click();
  await expect(selected).toHaveCount(0);
  await expect(page.locator('.no-sports')).toBeVisible();
  await expect(results).toHaveCount(0);
  await sport('Rock climbing').press('Space');
  await sport('Mountain biking').click();
  await expect(sport('Mountain biking')).toHaveCSS('color','rgb(199, 49, 54)');
  await expect(sport('Hiking')).toHaveCSS('color','rgb(35, 36, 33)');
  expect(await kinds()).toEqual(['Mountain biking','Rock climbing']);
  await page.locator('.sort select').selectOption('drive');
  expect(await results.filter({hasText:'Mountain biking'}).count()).toBeGreaterThan(15);
  await page.locator('.result .save').first().click();
  await page.locator('.saved-filter').click();
  await expect(results).toHaveCount(1);
  await expect(selected).toHaveCount(2);
  await page.locator('.saved-filter').click();
  await page.getByRole('button',{name:'Indoors',exact:true}).click();
  await page.getByRole('button',{name:'Indoor climbing',exact:true}).click();
  expect(await kinds()).toEqual(['Indoor climbing']);
  await page.getByRole('button',{name:'Outdoors',exact:true}).click();
  await expect(sort).toHaveValue('best');
  expect(await kinds()).toEqual(['Mountain biking','Rock climbing']);
  await sport('Mountain biking').click();
  expect(await kinds()).toEqual(['Rock climbing']);
  await sports.getByRole('button',{name:'Select all'}).click();
  await expect(selected).toHaveCount(5);
  expect(await kinds()).toHaveLength(5);
});

test('a published ski report recovers from an expired bundle without a page reload',async({page,request})=>{
  const base='https://www.elidoggart.com';
  const file=await request.get('/tools/weekend/open.json');
  expect(file.ok()).toBeTruthy();
  const now=Date.parse((await file.json()).checked)+72*3600000;
  await page.clock.setFixedTime(new Date(now));
  const routes=[];
  await page.route('https://router.project-osrm.org/**',route=>{
    routes.push(new URL(route.request().url()).pathname.split('/').at(-1).split(';'));
    return route.abort();
  });
  let offline=true;
  await page.route(base+'/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/tools/weekend/open.json')return offline?route.abort():route.fulfill({json:{
      checked:new Date(now).toISOString(),runs:{'vermont/mount-snow':{runs:[7,20]}}
    }});
    return route.fulfill({response:await request.get(path)});
  });
  await page.goto(base+'/tools/weekend/#ski');
  await expect(page.locator('.ski-panel')).toContainText('Current trail and lift reports are unavailable');
  await expect(page.locator('.ski-panel')).not.toContainText('0 open');
  await expect(page.locator('.directory-link')).toBeVisible();
  expect(routes).toHaveLength(0);
  offline=false;
  await page.getByRole('button',{name:'Find places'}).click();
  await expect(page.locator('.resort-open')).toHaveCount(1);
  await expect(page.locator('.resort-open')).toContainText('Mount Snow');
  await expect(page.locator('td.col-runs')).toContainText('7/20');
  expect(routes.map(points=>points.length)).toEqual([2]); // Origin and one resort
  await page.getByRole('button',{name:'Outdoors',exact:true}).click();
  await expect(page.locator('.result .subtitle').filter({hasText:'Hiking'}).first()).toBeVisible();
});

test('ski passes only filter downhill results and snow sorting works for both ski sports',async({page})=>{
  const sport=name=>page.getByRole('button',{name,exact:true});
  await page.getByRole('button',{name:'Deselect all'}).click();
  await sport('Downhill skiing').click();
  await sport('Backcountry skiing').click();
  await expect(page.locator('.ski-day')).toBeVisible();
  await page.locator('.sort select').selectOption('snow');
  await expect(page.locator('.sort select')).toHaveValue('snow');
  await sport('Hiking').click();
  await expect(page.locator('.sort select')).toHaveValue('best');
  await page.getByRole('button',{name:/^Ski pass/}).click();
  await page.getByRole('button',{name:'Epic',exact:true}).click();
  await expect(page.locator('.sports .sport[aria-pressed=true]')).toHaveCount(3);
  await expect(page.locator('.result .pass-name')).toHaveCount(2);
  await expect(page.locator('.result.closed')).toHaveCount(1);
  await expect(page.locator('.subtitle').filter({hasText:'Hiking'}).first()).toBeVisible();
  await sport('Downhill skiing').click();
  await expect(page.locator('.result .pass-name')).toHaveCount(0);
  await expect(page.locator('.result.closed')).toHaveCount(0);
  await page.getByRole('button',{name:'Ski report',exact:true}).click();
  await expect(page.locator('.resort-open')).toHaveCount(2);
  await page.getByRole('button',{name:'Outdoors',exact:true}).click();
  await expect(sport('Downhill skiing')).toHaveAttribute('aria-pressed','false');
  await expect(sport('Hiking')).toHaveAttribute('aria-pressed','true');
  await expect(sport('Backcountry skiing')).toHaveAttribute('aria-pressed','true');
});

test('hiking shows network miles, camping where documented, and the scoring guide at the bottom',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('Deselect all');
  await click('Hiking');
  await expect(page.getByRole('button',{name:'Backpacking',exact:true})).toHaveCount(0);
  const row=name=>page.locator('.list .result').filter({hasText:name});
  const day=row('Sleeping Giant'),camp=row('Green Mountain National Forest');
  await expect(day.locator('.trail-length')).toContainText('40 mi');
  await expect(day.locator('.camp-icon')).toHaveCount(0);
  await expect(camp.locator('.camp-icon')).toBeVisible();
  await expect(camp.locator('.entry')).toHaveAccessibleName(/Backcountry tent camping/);
  await camp.locator('.entry').click();
  await expect(page.locator('.mobile-map .camp-details')).toContainText('Stratton Pond');
  await expect(page.locator('.camp-details a')).toHaveAttribute('href',/appalachiantrail.org/);
  await expect(page.locator('.trail-details')).toContainText('350 mi');
  await expect(page.locator('.trail-details')).toContainText('Score uses 100 mi');
  await click('Close map');
  await page.locator('footer .scoring-info').click();
  const dialog=page.getByRole('dialog',{name:'How trips are scored'});
  await expect(dialog).toContainText('100 trail miles');
  await expect(dialog).toContainText('open runs per hour');
  await expect(dialog).toContainText('20 miles in 2 hours');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('a forecast quota error stops further requests and leaves the destination list usable',async({page})=>{
  let requests=0;
  await page.route('https://api.open-meteo.com/**',route=>{
    requests++;
    return route.fulfill({status:429,json:{reason:'Daily API request limit exceeded.'}});
  });
  await page.getByRole('button',{name:'Find places'}).click();
  await expect(page.locator('.forecast-status')).toContainText('request limit',{timeout:12000});
  expect(requests).toBe(1);
  await page.reload();
  await expect(page.locator('.forecast-status')).toContainText('request limit',{timeout:12000});
  expect(requests).toBe(1);
  await expect(page.locator('.entry').first()).toBeVisible();
});

test('forecasts and snow history are shared across tabs and reloads and low snow stays distinct from closures',async({page,context})=>{
  let forecasts=0;
  const go=()=>page.getByRole('button',{name:'Find places'});
  await page.route('https://api.open-meteo.com/**',route=>{
    const params=new URL(route.request().url()).searchParams;
    forecasts++;
    const start=Date.parse(params.get('start_date'))/1000;
    const end=Date.parse(params.get('end_date'))/1000+86400;
    if(params.has('daily')){
      const time=Array.from({length:(end-start)/86400},(_,i)=>new Date((start+i*86400)*1000).toISOString().slice(0,10));
      const daily={time,snowfall_sum:time.map(()=>1)};
      return route.fulfill({json:params.get('latitude').split(',').map(()=>({daily}))});
    }
    const time=Array.from({length:(end-start)/3600},(_,i)=>start+i*3600);
    const hourly={time};
    for(const key of params.get('hourly').split(','))hourly[key]=time.map(()=>key==='temperature_2m'?60:key==='snow_depth'?0.1:0);
    const json=params.get('latitude').split(',').map(()=>({hourly,timezone:'UTC'}));
    return route.fulfill({json});
  });
  await go().click();
  await expect(go()).toBeEnabled({timeout:12000});
  await expect(page.locator('.weather-chip').first()).toContainText('60°');
  expect(forecasts).toBeGreaterThan(0);
  const count=forecasts;
  await page.getByRole('button',{name:'Deselect all'}).click();
  await page.getByRole('button',{name:'Backcountry skiing',exact:true}).click();
  await expect(page.locator('.closed-divider')).toContainText('Low snow estimate');
  await expect(page.locator('.result.low-snow .title-cell strong').first()).toHaveCSS('text-decoration-line','line-through');
  await expect(page.locator('.result.closed')).toHaveCount(0);
  await expect(page.locator('.cover-depth').first()).toContainText('3.9');
  const other=await context.newPage();
  await other.route('https://**/*',route=>{
    if(new URL(route.request().url()).hostname==='api.open-meteo.com')forecasts++;
    return route.abort();
  });
  await other.goto('/tools/weekend/');
  await expect(other.getByRole('button',{name:'Find places'})).toBeEnabled({timeout:12000});
  await expect(other.locator('.weather-chip').first()).toContainText('60°');
  await other.close();
  await page.reload();
  await expect(go()).toBeEnabled({timeout:12000});
  await expect(page.locator('.weather-chip').first()).toContainText('60°');
  expect(forecasts).toEqual(count);
});

test('outdoor routes appear with source and driving rate, while touring shows mileage only',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('Deselect all');
  await click('Rock climbing');
  const area=page.locator('.list .result').filter({hasText:'Ragged Mountain'});
  await expect(area.locator('.entry')).toHaveAccessibleName(/48 top rope · 1 boulder/);
  await area.locator('.entry').click();
  const details=page.locator('.mobile-map .trail-details');
  await expect(details).toContainText('routes per drive hour');
  await expect(details.locator('a')).toHaveAttribute('href',/mountainproject.com.*ragged-mountain/);
  await click('Close map');
  await click('Rock climbing');
  await click('Backcountry skiing');
  await page.locator('.list .result .entry').first().click();
  await expect(details).toContainText('mi');
  await expect(details).not.toContainText('per drive hour');
  await click('Close map');
  await page.locator('footer .scoring-info').click();
  const dialog=page.getByRole('dialog',{name:'How trips are scored'});
  await expect(dialog).toContainText('100 climbing routes per hour');
  await expect(dialog).toContainText('Backcountry skiing uses weather and snow alone');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('sport dropdowns apply immediately and keep their selections across boards',async({page})=>{
  await page.setViewportSize({width:375,height:820});
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const row=name=>page.locator('.result').filter({hasText:name});
  await button('Deselect all').click();
  await button('Hiking').click();
  await button('Rock climbing').click();
  const climb=button(/^Climbing styles/),hike=button(/^Hiking options/);
  await climb.click();
  await expect(button('Top rope')).toHaveAttribute('aria-pressed','true');
  await expect(button('Bouldering')).toHaveAttribute('aria-pressed','true');
  await button('Top rope').click();
  await expect(row('Pinnacle Rock')).toHaveCount(0);
  await expect(row('Quincy Quarries').locator('.trail-length')).toHaveText('23 boulders');
  await expect(button('Bouldering')).toBeVisible();
  await button('Top rope').click();
  await expect(row('Pinnacle Rock')).toHaveCount(1);
  await button('Bouldering').click();
  await expect(row('Quincy Quarries').locator('.trail-length')).toHaveText('179 top rope');
  await page.keyboard.press('Escape');
  await expect(climb).toBeFocused();
  await expect(row('Sleeping Giant')).toHaveCount(1);
  await hike.click();
  await button('Backpacking').click();
  await expect(row('Sleeping Giant')).toHaveCount(0);
  await expect(row('Blue Hills Reservation')).toHaveCount(1);
  await expect(row('Green Mountain National Forest')).toHaveCount(1);
  await button('Indoors').click();
  await button('Outdoors').click();
  await expect(row('Sleeping Giant')).toHaveCount(0);
  await expect(row('Quincy Quarries').locator('.trail-length')).toHaveText('179 top rope');
  await hike.click();
  await button('Backpacking').click();
  await expect(row('Sleeping Giant')).toHaveCount(1);
  await climb.click();
  await button('Top rope').click();
  await expect(button('Rock climbing')).toHaveAttribute('aria-pressed','false');
  await button('Bouldering').click();
  await expect(page.locator('.sport-options:has(#climb-options) .sport')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('the expanded catalog shows separate crag styles, a single Farley and shared multi-sport areas',async({page})=>{
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('Deselect all');
  await click('Rock climbing');
  await page.locator('.howfar select').selectOption('500');
  await expect(page.getByRole('button',{name:'Find places'})).toBeEnabled({timeout:15000});
  const rows=name=>page.locator('.list .result').filter({hasText:name});
  await expect(rows('Farley Ledges')).toHaveCount(1);
  await expect(rows('Farley Ledges')).toContainText('≈ 400 total · Styles unknown');
  await rows('Farley Ledges').locator('.entry').click();
  await expect(page.locator('.details')).toContainText('Northfield Mountain');
  await expect(page.locator('.details')).toContainText('No routes-per-hour adjustment');
  await expect(rows('Pawtuckaway')).toContainText('86 top rope · 996 boulders');
  await expect(rows('Adirondacks')).toContainText('327 top rope · 574 boulders');
  await expect(rows('Whitehorse Ledge')).toHaveCount(1);
  await click('Mountain biking');
  await expect(rows('Lynn Woods')).toHaveCount(2);
  await expect(rows('Lake Placid / Wilmington')).toContainText('51 mi');
  await click('Backcountry skiing');
  await expect(rows('Gulf of Slides')).toHaveCount(1);
  await expect(rows('Mount Mansfield')).toHaveCount(1);
});

test('indoor hours follow selected dates, including closed venues and concerts',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-11T17:00:00Z'));
  await page.evaluate(()=>localStorage.setItem('eli-planner-interests',JSON.stringify({artists:'moe.',music:['Jazz'],gym:['Bouldering']})));
  await page.reload();
  const button=name=>page.getByRole('button',{name,exact:true});
  const row=name=>page.locator('.result').filter({hasText:name});
  const hours=page.getByRole('region',{name:'Opening hours'});
  await expect(button('Find places')).toBeEnabled();
  await button('Indoors').click();
  await button('Museums').click();
  await expect(page.locator('.calendar-note')).toHaveCount(0);
  await expect(row('Yale Peabody').locator('.row-hours')).toContainText('Sun 12pm–5pm');
  await expect(row('New England Air Museum').locator('.row-hours')).toContainText('Sat, Sun 9am–4pm');
  await button('My interests').click();
  await expect(button('Jazz')).toHaveAttribute('aria-pressed','true');
  await button('Engineering').click();
  await button('Groups of 10+').click();
  await button('Save interests').click();
  await expect(row('New England Air Museum').locator('.match')).toHaveText('95%');
  await button('Board games').click();
  await row('Elm City Games').locator('.entry').click();
  await expect(hours).toContainText('10am–midnight');
  await expect(hours).toContainText('private space');
  await expect(page.locator('.links a').last()).toHaveAttribute('href',/elmcitygames/);
  await expect(row('Boards & Brews').locator('.match')).toHaveText('95%');
  await button('Indoor climbing').click();
  await expect(row('Rock Climb Fairfield').locator('.row-hours')).toContainText('Sun 9am–6pm');
  await button('Concerts').click();
  await expect(page.locator('.result').first()).toBeVisible();
  await expect(page.locator('.row-hours,.venue-hours')).toHaveCount(0);
  await expect(page.locator('.show-time')).toBeVisible();
  await button('Board games').click();
  const selectDates=async days=>{
    await page.locator('#dates').click();
    await button('Clear').click();
    for(const day of days)await button(day).click();
    await button('Apply dates').click();
    await expect(button('Find places')).toBeEnabled();
  };
  await selectDates(['Monday, December 14']);
  await expect(row('Back Again')).toHaveClass(/closed/);
  await expect(page.locator('.closed-divider')).toContainText('Closed on selected dates');
  await row('Back Again').locator('.entry').click();
  await expect(hours.locator('dd')).toHaveText('Closed');
  await expect(page.locator('.details')).not.toContainText('Loading forecast');
  await selectDates(['Saturday, December 12','Monday, December 14','Wednesday, December 16','Friday, December 18','Saturday, December 19']);
  await expect(row('Back Again')).not.toHaveClass(/closed/);
  await expect(row('Back Again').locator('.row-hours')).toContainText('Mon 14 closed');
  await page.setViewportSize({width:375,height:812});
  await button('Museums').click();
  await expect(row('Yale Peabody').locator('.venue-subtitle')).toContainText('New Haven, CT');
  await row('Yale Peabody').locator('.entry').click();
  await expect(hours.locator('dd')).toHaveCount(5);
  await expect(hours.locator('dd').nth(1)).toHaveText('Closed');
  await button('Close map').click();
  await button('My interests').click();
  await expect(button('Save interests')).toBeInViewport();
  await button('Clear').click();
  await button('Save interests').click();
  await expect(row('Yale Peabody').locator('.match')).toHaveText('—');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('Festivals & Culture is an indoor filter with cached drives, no weather and editable local events',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-11T17:00:00Z'));
  const btn=name=>page.getByRole('button',{name,exact:true});
  const row=name=>page.locator('.result').filter({hasText:name});
  const routes=[],unrelated=[];
  await page.route('https://router.project-osrm.org/**',route=>{
    const points=new URL(route.request().url()).pathname.split('/').pop().split(';');
    routes.push(points);
    return route.fulfill({json:{code:'Ok',distances:[points.map(()=>45000)],durations:[points.map(()=>1800)],
      destinations:points.map(()=>({distance:0}))}});
  });
  await page.route(/api\.open-meteo\.com|\/tools\/weekend\/(concerts|open)\.json|waterfire\.org/,route=>{
    unrelated.push(route.request().url());
    return route.abort();
  });
  await page.goto('/tools/weekend/?review=1#festivals');
  await expect(btn('Indoors')).toHaveAttribute('aria-pressed','true');
  await expect(btn('Festivals & Culture')).toHaveAttribute('aria-pressed','true');
  const lantern=row('Lantern Lights');
  await expect(lantern).toHaveCount(1);
  await expect(lantern.locator('.subtitle')).toContainText('Dec 12 · Dec 13');
  await expect(lantern.locator('.drive')).toContainText('28 mi');
  await expect(page.locator('.calendar-note,.row-hours,.weather-cell,.match,.capacity')).toHaveCount(0);
  await btn('Find places').click();
  await expect(lantern).toHaveCount(1);
  await page.reload();
  await expect(lantern).toHaveCount(1);
  expect(routes.length).toBe(1);
  await btn('Add event').click();
  const form=page.locator('.festival-editor');
  await form.getByLabel('Event name').fill('My winter festival');
  await form.getByLabel('Town or coordinates').fill('Hartford, CT');
  await form.getByLabel('Repeat on these dates every year').check();
  await btn('Save event').click();
  await expect(row('My winter festival')).toHaveCount(1);
  await page.reload();
  await expect(row('My winter festival')).toHaveCount(1);
  await btn('My events (1)').click();
  await form.locator('.personal-list button').click();
  await form.getByLabel('Event name').fill('New title');
  await btn('Save event').click();
  await expect(row('New title')).toHaveCount(1);
  await btn('My events (1)').click();
  await form.locator('.personal-list button').click();
  await btn('Remove event').click();
  await btn('Confirm removal').click();
  await expect(row('New title')).toHaveCount(0);
  await page.locator('#dates').click();
  await btn('Clear').click();
  await btn('Thursday, December 31').click();
  await btn('Apply dates').click();
  await row('WaterFire · Starts at Sunset').locator('.entry').click();
  await expect(page.locator('.festival-detail')).toContainText('5–9 pm');
  await expect(page.locator('.festival-detail')).toContainText('Five braziers');
  await expect(page.getByRole('link',{name:'Official schedule'})).toHaveAttribute('href',/^https:\/\/waterfire.org\/events\//);
  await page.setViewportSize({width:375,height:812});
  await btn('Add event').click();
  expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
  await btn('Cancel').click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(unrelated).toEqual([]);
  await page.route('**/tools/weekend/concerts.json*',route=>route.fulfill({json:{days:[]}}));
  await btn('All indoors').click();
  await expect(row('WaterFire · Starts at Sunset')).toHaveCount(1);
  await expect(row('Yale Peabody')).toHaveCount(1);
  expect(unrelated).toEqual([]);
  await btn('Outdoors').click();
  await expect(row('WaterFire · Starts at Sunset')).toHaveCount(0);
  await expect(page.locator('.result').first()).toBeVisible();
});

test('only the concert views load regional shows and match tastes in the browser',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-11T17:00:00Z'));
  await page.evaluate(()=>localStorage.setItem('eli-planner-interests',JSON.stringify({artists:'The Astronomers'})));
  const requests=[];
  await page.route('**/tools/weekend/concerts.json*',route=>{
    const url=new URL(route.request().url());
    if(url.searchParams.has('listeners'))return route.fulfill({json:{listeners:{'jb-1':1000},next:null}});
    requests.push(url);
    const show={kind:'music',jambase:true,date:'2026-12-12',time:'8 pm',lat:41.31,lon:-72.92,
      id:'jb-1',name:'Winter show',artists:['The Astronomers'],hasTicket:true,url:'https://tickets.example/c/abc?ref=jb&url=a%2Fb',
      town:'New Haven, CT',venue:'Example theater',genre:'Rock'};
    const sunday={date:'2026-12-13',events:[],checked:Date.now(),stale:false};
    return route.fulfill({json:{artistStats:true,days:[{...sunday,date:show.date,stale:true,events:[show,
      {...show,id:'jb-2',name:'Distant show',lat:34,lon:-118}]},sunday]}});
  });
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Find places'})).toBeEnabled();
  expect(requests).toHaveLength(0);
  await click('Indoors');
  await click('Concerts');
  await expect(page.getByRole('link',{name:'Concert data by JamBase'})).toHaveAttribute('href','https://www.jambase.com/');
  await expect(page.locator('.calendar-note')).toContainText('Update unavailable');
  await expect(page.locator('.result')).toHaveCount(1);
  await expect(page.locator('.result')).toContainText('Winter show');
  await expect(page.locator('.result .match')).toHaveCount(0);
  await expect(page.locator('.result .capacity')).toHaveText('—');
  await expect(page.locator('.result .entry')).toHaveAccessibleName(/capacity unknown/);
  await expect(page.locator('.match-detail')).not.toContainText('% match');
  await expect(page.locator('.match-detail')).toContainText('1,000 unique ListenBrainz listeners');
  await expect(page.locator('.match-detail')).toContainText('Favorite artist');
  const checkLink=async (link,href)=>{
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href',href);
    await expect(link).toHaveAttribute('rel',/\bnofollow\b/);
  };
  const ticket='https://tickets.example/c/abc?ref=jb&url=a%2Fb';
  await checkLink(page.locator('.calendar-note a').first(),'https://www.jambase.com/');
  await checkLink(page.locator('.result .show-link'),ticket);
  await checkLink(page.locator('.links a').last(),ticket);
  await page.locator('.sort select').selectOption('drive');
  await click('My interests');
  await click('Rock');
  await click('Save interests');
  await page.setViewportSize({width:375,height:812});
  await checkLink(page.locator('.result .show-link'),ticket);
  await page.locator('.result .entry').click();
  const map=page.locator('.mobile-map');
  await checkLink(map.getByRole('link',{name:'Concert data by JamBase'}),'https://www.jambase.com/');
  await checkLink(map.locator('.links a').last(),ticket);
  expect(requests).toHaveLength(1);
  expect(Object.fromEntries(requests[0].searchParams)).toEqual({
    lat:'41.5',lon:'-72.5',limit:'200',dates:'2026-12-12,2026-12-13',calendars:'1'
  });
});

test('venue-only concerts carry their own attribution, time, room and availability on mobile',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-11T17:00:00Z'));
  await page.setViewportSize({width:375,height:812});
  const venue='https://www.passim.org/live-music/';
  await page.route('**/tools/weekend/concerts.json*',route=>{
    const show={kind:'music',calendar:venue,calendarChecked:Date.now(),date:'2026-12-12',
      lat:42.374,lon:-71.12,name:'Test concert at Club Passim',artists:['Group','Guest'],
      venue:'Club Passim',town:'Cambridge, MA',url:venue+'events/test-concert/'};
    return route.fulfill({json:{days:[{date:show.date,checked:Date.now(),calendarOnly:true,events:[
      {...show,id:'first',time:'5 pm',soldOut:true},{...show,id:'second',time:'8 pm'}
    ]}]}});
  });
  await page.reload();
  await page.getByRole('button',{name:'Indoors',exact:true}).click();
  const cards=page.locator('.result').filter({hasText:'Test concert'});
  const capacity=page.getByRole('button',{name:'Sort by Capacity'});
  await expect(capacity).toHaveText('Capacity');
  await expect(cards.first().locator('.capacity')).toHaveText('110');
  await expect(page.locator('.result .match')).toHaveCount(0);
  await expect(page.locator('.result').filter({hasText:'Yale Peabody'}).locator('.capacity')).toHaveText('—');
  await capacity.click();
  await expect(page.locator('.sort select')).toHaveValue('capacity');
  await page.getByRole('button',{name:'Concerts',exact:true}).click();
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText('8 pm');
  await expect(cards.last()).toContainText('Sold out');
  await expect(cards.first().locator('.capacity')).toHaveText('110');
  await page.getByRole('button',{name:'Sort by Capacity'}).click();
  await expect(page.locator('.sort select')).toHaveValue('capacity');
  await expect(cards.last()).toContainText('Sold out');
  await expect(page.locator('.calendar-note')).toContainText('Venue calendars');
  await expect(page.getByRole('link',{name:'Concert data by JamBase'})).toHaveCount(0);
  await cards.first().locator('.entry').click();
  const map=page.locator('.mobile-map');
  await expect(map.getByRole('link',{name:'Venue calendar',exact:true})).toHaveAttribute('href',venue);
  await expect(map).toContainText('Group · Guest');
  await expect(map).toContainText('110');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('three calendar months support mixed selections, future concerts and weather-free trips',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-11T17:00:00Z'));
  await page.setViewportSize({width:375,height:812});
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const picker=page.getByRole('dialog',{name:'Choose up to five days'});
  const find=page.getByRole('button',{name:'Find places'});
  const searches=[],forecasts=[];
  await page.route('**/tools/weekend/concerts.json*',route=>{
    const dates=new URL(route.request().url()).searchParams.get('dates').split(',');
    searches.push(dates);
    return route.fulfill({json:{days:dates.map(date=>({date,checked:Date.now(),stale:false,events:[
      {id:'jb-'+date,kind:'music',date,time:'8 pm',jambase:true,lat:41.7,lon:-72.6,name:'March music',venue:'Webster Underground',
        town:'Hartford, CT',artists:['Band'],url:'https://www.jambase.com/show/example'}
    ]}))}});
  });
  await page.route('https://api.open-meteo.com/**',route=>{
    forecasts.push(new URL(route.request().url()).searchParams.get('end_date'));
    return route.abort();
  });
  await page.reload();
  await expect(find).toBeEnabled();
  await page.locator('#dates').click();
  await expect(picker.getByText('December 2026')).toBeVisible();
  await expect(picker.getByRole('button',{name:'Previous month'})).toBeDisabled();
  await click('Clear');
  await click('Saturday, December 26');
  for(let i=0;i<3;i++)await click('Next month');
  await expect(picker.getByText('March 2027')).toBeVisible();
  await expect(picker.getByRole('button',{name:'Next month'})).toBeDisabled();
  await expect(picker.getByRole('button',{name:'Friday, March 12'})).toBeDisabled();
  await click('Thursday, March 11');
  await expect(picker).toContainText('2 of 5 days selected');
  expect(await picker.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
  await click('Apply dates');
  await expect(find).toBeEnabled();
  await expect(page.locator('.future-dates')).toContainText('Only dates with forecasts');
  expect(forecasts.every(d=>d<='2026-12-26')).toBeTruthy();
  forecasts.length=0;
  await page.locator('#dates').click();
  await click('Remove Dec 26');
  await click('Apply dates');
  await expect(find).toBeEnabled();
  await expect(page.locator('.sort select')).toHaveValue('drive');
  await expect(page.locator('.future-dates')).toContainText('Showing places by driving distance');
  await expect(page.locator('.weather-cell')).toHaveCount(0);
  await click('Ski report');
  await expect(page.locator('th.col-recent')).toHaveCount(0);
  await click('Indoors');
  await click('Concerts');
  await expect(page.locator('.result')).toContainText('March music');
  await expect(page.locator('.result .capacity')).toHaveText('350');
  await expect(page.locator('.result .entry')).toHaveAccessibleName(/venue capacity 350/);
  await page.locator('.result .entry').click();
  await expect(page.locator('.match-detail')).toContainText('Venue capacity · 350');
  await expect(page.locator('.match-detail')).not.toContainText('% match');
  expect(searches).toEqual([['2027-03-11']]);
  expect(forecasts).toEqual([]);
});
