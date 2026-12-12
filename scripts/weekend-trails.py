"""Offline OpenStreetMap trail lengths for the weekend planner.

With osmium and shapely installed, put Geofabrik's New England state .osm.pbf
files in a scratch directory and run this script with that directory as argument.
Cache only trail geometry in scratch. Publish the resulting small ODbL table.
"""
import json
import math
import re
import sys
from pathlib import Path
import osmium
import shapely as shp

ROOT = Path(__file__).resolve().parents[1] / 'tools/weekend'
STATES = ('new-hampshire','vermont','connecticut','rhode-island','maine','massachusetts')
blocked = {'no','private','customers','use_sidepath'}
paved = {'paved','asphalt','concrete','paving_stones','concrete:plates','sett'}

def extract(file, dest):
    """Read each way once, including membership of designated route relations."""
    routes = {}
    for rel in osmium.FileProcessor(file, osmium.osm.RELATION).with_filter(
            osmium.filter.TagFilter(('route','mtb'),('route','ski'),('route','hiking'))):
        kind = rel.tags['route']
        if kind == 'ski' and rel.tags.get('piste:type') not in ('skitour','backcountry'):
            continue
        for m in rel.members:
            if m.type == 'w':
                routes.setdefault(m.ref,set()).add(kind)
    data = osmium.FileProcessor(file).with_locations('flex_mem').with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter('highway','piste:type','mtb:scale'))
    with dest.open('w') as out:
        for w in data:
            tags = w.tags
            classes = routes.get(w.id, ())
            h = tags.get('highway')
            trail = h in ('path','track','footway','bridleway','steps','cycleway')
            if not trail and not classes and 'piste:type' not in tags:
                continue
            if tags.get('area') == 'yes' or tags.get('access') in blocked:
                continue
            soft = tags.get('surface') not in paved
            bike = tags.get('bicycle')
            foot = tags.get('foot')
            single = h in ('path','bridleway') and soft
            signed = 'mtb' in classes or 'mtb:scale' in tags or tags.get('mtb') in ('yes','designated')
            bike_way = bike not in blocked and tags.get('mtb') not in blocked and (
                signed or (trail and soft and h!='steps' and bike in ('yes','designated','permissive')))
            hike_way = foot not in blocked and ('hiking' in classes or single or
                (h in ('footway','steps') and soft and tags.get('footway') not in ('crossing','sidewalk')) or
                (h=='track' and soft and foot in ('yes','designated','permissive')))
            ski_way = 'ski' in classes or tags.get('piste:grooming')=='backcountry' or tags.get('piste:type') in ('skitour','backcountry') or (
                trail and re.search(r'\bski trail\b',tags.get('name',''),re.I) and not tags.get('piste:type'))
            kinds = (1 if hike_way else 0) | (2 if bike_way else 0) | (4 if ski_way else 0)
            if not kinds:
                continue
            coords = [(n.lon,n.lat) for n in w.nodes if n.location.valid()]
            if len(coords)==len(w.nodes) and len(coords)>1:
                print(json.dumps([w.id,kinds,coords],separators=(',',':')),file=out)

def cache(folder, states):
    for state in states:
        source = folder/(state+'.osm.pbf')
        dest = folder/(state+'.trails.jsonl')
        if not dest.exists():
            print('Indexing',state,flush=True)
            tmp = dest.with_suffix('.partial')
            extract(source,tmp)
            tmp.replace(dest)
        yield dest

if __name__=='__main__' and len(sys.argv)>2:
    list(cache(Path(sys.argv[1]),sys.argv[2:]))

# Approximate trail-system extents, not property or access boundaries. Points
# follow the ridgeline's approaches. Roads and adjacent ranges are excluded.
HIKES = {
 'Franconia Ridge':[(-71.693,44.17),(-71.692,44.132),(-71.69,44.096),(-71.663,44.076),(-71.596,44.059),(-71.576,44.091),(-71.589,44.15),(-71.622,44.181),(-71.68,44.204)],
 'Presidential Range':[(-71.421,44.22),(-71.372,44.245),(-71.379,44.306),(-71.352,44.35),(-71.295,44.378),(-71.203,44.382),(-71.209,44.31),(-71.256,44.257),(-71.228,44.211),(-71.305,44.153),(-71.376,44.174)],
 'Crawford Notch':[(-71.424,44.233),(-71.4,44.23),(-71.344,44.163),(-71.276,44.137),(-71.318,44.105),(-71.395,44.137)],
 'Chocorua · Sandwich Range':[(-71.48,43.992),(-71.398,44.003),(-71.242,43.999),(-71.2,43.923),(-71.303,43.86),(-71.454,43.909)],
 'Talcott Mountain':(-72.819,41.796,-72.788,41.834),
 'Appalachian Trail · Bear Mountain':(-73.481,41.996,-73.421,42.052),
 'Appalachian Trail · Kent':(-73.534,41.661,-73.481,41.735),
 'Pachaug State Forest':(-71.926,41.529,-71.795,41.671),
 'Mount Cardigan':(-71.953,43.615,-71.869,43.68),
 'Camel’s Hump':(-72.952,44.263,-72.828,44.359),
 'Mount Mansfield':(-72.878,44.484,-72.778,44.577),
 'Lincoln Gap · Long Trail':(-72.974,44.087,-72.899,44.151),
 'Long Trail · Route 9':(-73.134,42.882,-73.032,43.001),
 'Worcester Range':(-72.697,44.342,-72.536,44.481),
 'Bigelow Preserve':(-70.36,45.101,-70.13,45.193)
}
TOURS={
 'Mount Cardigan':(-71.94,43.625,-71.873,43.671),
 'Dutch Hill':(-73.019,42.835,-72.984,42.863),
 'Brandon Gap':(-72.98,43.782,-72.913,43.848),
 'Braintree Mountain Forest':(-72.786,43.86,-72.707,43.919),
 'Cooley-Jericho Glade':(-71.83,44.137,-71.759,44.19),
 'Maple Villa Glade':(-71.206,44.057,-71.132,44.104),
 'Bolton Valley Backcountry':(-72.863,44.374,-72.791,44.469)
}

def size(coords):
    """Local equirectangular lengths at the latitude of each segment, in miles."""
    return sum(math.hypot((a-x)*math.cos(math.radians((b+y)/2)),b-y)*69.0934
               for (a,b),(x,y) in zip(coords,coords[1:]))

def miles(lines):
    return sum(size(x.coords) for x in shp.get_parts(lines) if x.geom_type=='LineString')

def load_index(files):
    ways={}
    for file in files:
        with file.open() as f:
            for line in f:
                uid,bits,coords=json.loads(line)
                ways[uid]=(bits,coords)
    tags,coords=zip(*ways.values())
    return tags,shp.STRtree([shp.LineString(p) for p in coords])

def measure(index,area,flag):
    tags,tree=index
    geometry=shp.box(*area) if isinstance(area,tuple) else shp.Polygon(area)
    ids=[i for i in tree.query(geometry) if tags[i]&flag]
    if not ids:return 0
    lines=shp.intersection(tree.geometries.take(ids),geometry)
    if flag==1:
        # Drop isolated walks in parking areas and towns. A mountain trail
        # should belong to at least a mile of contiguous paths.
        unique=shp.get_parts(lines)
        graph=shp.STRtree(unique)
        seen=set()
        result=0
        for i in range(len(unique)):
            if i in seen:continue
            pending=[i]
            component={i}
            while pending:
                more=set(graph.query(unique.take(pending),predicate='intersects')[1])-component
                component.update(more)
                pending=list(more)
            seen.update(component)
            length=miles(unique.take(list(component)))
            if length>=1:result+=length
        return result
    return miles(lines)

def riding(index,lat,lon):
    # Only explicitly mapped bike trails. Traverse the nearest network across
    # short road crossings. Exclude unbounded components and isolated fragments.
    tags,tree=index
    zone=shp.box(lon-.105,lat-.077,lon+.105,lat+.077)
    ids=[i for i in tree.query(zone) if tags[i]&2]
    if not ids:return 0
    paths=tree.geometries.take(ids)
    scale=math.cos(math.radians(lat))*69.0934
    def project(x,y):
        return (x-lon)*scale,(y-lat)*69.0934
    local=shp.transform(paths,project,interleaved=False)
    graph=shp.STRtree(local)
    seen=set(graph.query(shp.Point(0,0),predicate='dwithin',distance=.28))
    pending=list(seen)
    while pending:
        next_ids=set(graph.query(local.take(pending),predicate='dwithin',distance=.025)[1])-seen
        seen.update(next_ids)
        pending=list(next_ids)
    if not seen:return 0
    component=local.take(list(seen))
    if max(abs(v) for v in shp.total_bounds(component))>4.95:return 0
    return sum(shp.length(component))

def build(files):
    index=load_index(files)
    estimates={}
    for activity,areas,flag in [('pack',HIKES,1),('touring',TOURS,4)]:
        for name,area in areas.items():
            length=measure(index,area,flag)
            if length>=1:
                estimates[activity+'-'+name]=round(length,1)
    for name,town,lat,lon,*_ in json.loads((ROOT/'lib/biking.json').read_text()):
        length=riding(index,lat,lon)
        if length>=1:
            estimates['bike-'+name]=round(length,1)
    return estimates

if __name__=='__main__' and len(sys.argv)==2:
    measurements=build(list(cache(Path(sys.argv[1]),STATES)))
    table={'attribution':'© OpenStreetMap contributors · ODbL 1.0',
           'url':'https://www.openstreetmap.org/copyright',
           'miles':dict(sorted(measurements.items()))}
    (ROOT/'trail-estimates.json').write_text(json.dumps(table,indent=2,ensure_ascii=False)+'\n')
