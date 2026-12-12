"""Build the Boston area directory from a local copy of the OpenSkiData CSV.

Download https://tiles.openskimap.org/csv/ski_areas.csv to .local/ski-areas.csv
at most once per day. The exported extract is published separately under ODbL.
"""
import csv
import json
import math
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).resolve().parents[1]

def miles(lat, lon):
    a,b,c,d = map(math.radians, [lat, lon, 42.3601, -71.0589])
    return 7917.6*math.asin(math.sqrt(math.sin((a-c)/2)**2+math.cos(a)*math.cos(c)*math.sin((b-d)/2)**2))

# Duplicate names of the same hill, ski touring zones, or non-alpine sites.
skip = {
    'Adanac', 'Club de ski de Beauce', 'Snow Snake Ski & Golf', 'Shanty Creek Resorts',
    'Cloudmont Ski Resort', 'Canaan Valley Ski Resort', 'Seaver Hill', 'Tuckerman Ravine',
    'Hawksnest Snow Tubing','Seacoast Snowpark', 'A venir', 'Ski de fond Mont-Tremblant',
    'Sugarloaf Outdoor Center', 'Ski de montagne', 'Vertigo Aventures', 'Touring - Refuge Coyote',
    'Les montagnes bleues du Tableau', 'Centre d’excellence acrobatique de Val Saint-Côme',
    'Parc régional de la Forêt Ouareau, secteur Grande-Ourse', 'Montagne Grande-Coulée – Parc des Appalaches'
}
areas = {}
with (root/'.local/ski-areas.csv').open(encoding='utf-8') as fh:
    for row in csv.DictReader(fh):
        if row['status']!='operating' or row['has_downhill']!='yes' or not row['lat'] or not row['lng']:
            continue
        lat,lon = round(float(row['lat']),5),round(float(row['lng']),5)
        if miles(lat,lon)>1000:
            continue
        name=row['name'].split(';')[0].strip()
        if not name or name in skip or name.lower().startswith(('fqme','hors-piste')):
            continue
        region=row['regions'].split(';')[0]
        town=row['localities'].split(';')[0]
        key=(region,name)
        url=next((s for s in row['websites'].split(';') if s.startswith('https://')),row['openskimap'])
        item=[name,region,town,lat,lon,url]
        # Prefer the resort website over an earlier map link for the same hill.
        previous = areas[key][-1] if key in areas else None
        if not previous or urlsplit(previous).hostname == 'openskimap.org':
            areas[key]=item
if len(areas)<400:
    raise ValueError('Check the input format and extent')
out=root/'tools/weekend/mountains.json'
out.write_text('[\n'+',\n'.join(json.dumps(areas[k],ensure_ascii=False,separators=(',',':')) for k in sorted(areas))+'\n]\n',encoding='utf-8')
print(len(areas),'downhill areas in the Boston radius')
