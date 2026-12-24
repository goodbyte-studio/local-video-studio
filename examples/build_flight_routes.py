"""Rebuild original schematic Mercator/globe demo (no downloaded map data).
Numerical routes use spherical great-circle and rhumb-line approximations.
Run from any directory: python examples/build_flight_routes.py
"""
import copy,json,math,hashlib,re
from pathlib import Path

LA=(34.0522,-118.2437)
LONDON=(51.5074,-0.1278)
R=6371.0
SOURCE="https://www.usgs.gov/media/videos/great-circle"
MERCATOR="https://pubs.usgs.gov/pp/1395/report.pdf#page=51"
BG="#101f31"; OCEAN="#1b384b"; LAND="#547a79"; GRID="#355465"; GOLD="#f4c66d"; PALE="#e6eeec"; GREY="#97aeb6"

def xyz(lat,lon):
    a,b=map(math.radians,(lat,lon))
    return math.cos(a)*math.cos(b),math.cos(a)*math.sin(b),math.sin(a)

def great_circle(a,b,n=33):
    u,v=xyz(*a),xyz(*b)
    omega=math.acos(max(-1,min(1,sum(x*y for x,y in zip(u,v)))))
    out=[]
    for i in range(n):
        t=i/(n-1);p=[(math.sin((1-t)*omega)*x+math.sin(t*omega)*y)/math.sin(omega) for x,y in zip(u,v)]
        out.append((math.degrees(math.atan2(p[2],math.hypot(*p[:2]))),math.degrees(math.atan2(p[1],p[0]))))
    return out,omega*R

def mercator_y(lat):
    return math.log(math.tan(math.pi/4+math.radians(lat)/2))

def rhumb(a,b):
    pa,pb=map(math.radians,(a[0],b[0]));dy=mercator_y(b[0])-mercator_y(a[0]);q=(pb-pa)/dy if abs(dy)>1e-12 else math.cos(pa)
    dl=math.radians((b[1]-a[1]+180)%360-180)
    return R*math.hypot(pb-pa,q*dl)

ROUTE,DIST=great_circle(LA,LONDON)
RHUMB=rhumb(LA,LONDON)
LON0,LON1=-139,12
LAT0,LAT1=20,76
MAPW=.88
MAPH=MAPW*(mercator_y(LAT1)-mercator_y(LAT0))/math.radians(LON1-LON0)
MAPTOP=.5-MAPH/2

def mapxy(lat,lon):
    lat=max(LAT0,min(LAT1,lat));lon=max(LON0,min(LON1,lon))
    return [.06+MAPW*(lon-LON0)/(LON1-LON0),MAPTOP+MAPH*(mercator_y(LAT1)-mercator_y(lat))/(mercator_y(LAT1)-mercator_y(LAT0))]

def line(points,stroke=GRID,w=.004,kind="line"):
    return dict(kind=kind,points=points,stroke=stroke,stroke_width=w,fill="none")

def rect(x,y,w,h,fill,stroke="none",r=.022):
    return dict(kind="roundrect",x=x,y=y,w=w,h=h,fill=fill,stroke=stroke,stroke_width=.004,radius=r)

def ell(x,y,w,h,fill,stroke="none",sw=.008):
    return dict(kind="ellipse",x=x,y=y,w=w,h=h,fill=fill,stroke=stroke,stroke_width=sw)

def label(x,y,text,fill=PALE,size=.05):
    return dict(kind="text",x=x,y=y,text=text,fill=fill,font_size=size)

def polygon(points,fill=LAND):
    return dict(kind="polygon",points=points,fill=fill,stroke="#779e96",stroke_width=.004)

def layer(name,shapes,x=.43,y=.51,size=1.19,**opts):
    return dict(name=name,asset="vector",x=x,y=y,size=size,shapes=shapes,**opts)

# Intentionally simplified, hand-authored regional coastline silhouettes (not navigation data).
coasts=[
 [(-139,76),(-115,76),(-102,74),(-94,71),(-85,70),(-75,63),(-65,60),(-59,55),(-54,51),(-62,47),(-70,45),(-76,39),(-81,32),(-80,25),(-87,26),(-90,30),(-98,27),(-105,22),(-113,28),(-117,33),(-124,43),(-128,52),(-139,59)],
 [(-58,76),(-25,76),(-20,70),(-24,65),(-36,60),(-48,61),(-55,66)],
 [(-12,36),(-8,42),(-3,43),(0,46),(6,49),(5,54),(10,58),(12,63),(12,76),(12,36)],
 [(-8,50),(-5,50),(-3,53),(-5,58),(-3,59),(0,57),(1,53),(0,51),(-4,50)],
 [(-25,64),(-21,63),(-15,65),(-18,67),(-23,67)]
]
map_shapes=[rect(.06,MAPTOP,MAPW,MAPH,OCEAN,"#6f9095")]
for lon in range(-120,1,30):
    map_shapes.append(line([mapxy(LAT0,lon),mapxy(LAT1,lon)]))
for lat in (30,40,50,60,70):
    map_shapes.append(line([mapxy(lat,LON0),mapxy(lat,LON1)]))
map_shapes.extend(polygon([mapxy(lat,lon) for lon,lat in p]) for p in coasts)
# Mark city coordinates precisely, and keep labels away from the route.
a,b=mapxy(*LA),mapxy(*LONDON)
markers=[ell(a[0]-.009,a[1]-.009,.018,.018,GOLD,BG,.006),ell(b[0]-.009,b[1]-.009,.018,.018,GOLD,BG,.006),
         label(a[0]+.09,a[1]+.045,"Los Angeles",PALE,.035),label(b[0]-.045,b[1]+.041,"London",PALE,.035)]
map_base=layer("Mercator regional schematic",map_shapes)
map_markers=layer("City markers",markers)
gold_route=layer("Great-circle route on Mercator", [line([mapxy(*p) for p in ROUTE],GOLD,.009,"path")])
straight=layer("Straight Mercator comparison",[line([a,b],GREY,.007,"path")])

def trace(layer_,start,end):
    out=dict(copy.deepcopy(layer_),reveal=0,keyframes=[dict(t=start,reveal=0),dict(t=end,reveal=1)])
    for shape in out["shapes"]:
        if shape["kind"]=="path":shape.update(tip_radius=.011,tip_color="#fff1bb" if shape["stroke"]==GOLD else "#e6eeec")
    return out

def distance_panel():
    shapes=[rect(.02,.02,.96,.92,"#253f50"),label(.5,.13,"DISTANCE",GOLD,.07),
            label(.5,.28,"Great circle",PALE,.06),label(.5,.40,f"{round(DIST/100)*100:,} km",GOLD,.115),
            label(.5,.59,"Constant bearing",PALE,.055),label(.5,.72,f"{round(RHUMB/100)*100:,} km",GREY,.115),
            label(.5,.88,"Spherical estimate",PALE,.045)]
    return layer("Distance comparison",shapes,x=.845,y=.5,size=.42)

def panel(title,lines,detail=None):
    shapes=[rect(.02,.02,.96,.92,"#253f50"),label(.5,.15,title,GOLD,.065)]
    for i,(txt,col) in enumerate(lines):shapes.append(label(.5,.33+.18*i,txt,col,.09 if len(txt)<10 else .06))
    if detail:shapes.append(label(.5,.85,detail,GREY,.045))
    return layer("Editorial side panel",shapes,x=.84,y=.50,size=.40)

# Orthographic illustrative globe, north Atlantic facing, using the same geodesic points.
CLAT,CLON=map(math.radians,(36,-62))
def ortho(lat,lon):
    lat,lon=map(math.radians,(lat,lon));delta=lon-CLON
    x=math.cos(lat)*math.sin(delta);y=math.cos(CLAT)*math.sin(lat)-math.sin(CLAT)*math.cos(lat)*math.cos(delta)
    z=math.sin(CLAT)*math.sin(lat)+math.cos(CLAT)*math.cos(lat)*math.cos(delta)
    return [.5+.43*x,.5-.43*y],z

def grid_segments(points):
    out=[];current=[]
    for pt in points:
        xy,z=ortho(*pt)
        if z>=0:current.append(xy)
        elif current:
            if len(current)>1:out.append(current)
            current=[]
    if len(current)>1:out.append(current)
    return out

globe_shapes=[ell(.07,.07,.86,.86,OCEAN,"#a3bdc2",.006),ell(.10,.10,.80,.80,"#244a5b")]
for lat in (-60,-30,0,30,60):
    for seg in grid_segments([(lat,lon) for lon in range(-180,181,10)]):
        globe_shapes.append(line(seg,GRID,.005))
for lon in range(-150,61,30):
    for seg in grid_segments([(lat,lon) for lat in range(-90,91,6)]):
        globe_shapes.append(line(seg,GRID,.005))
# Schematic continents only where all vertices are on visible hemisphere.
for coast in coasts:
    pts=[ortho(lat,lon) for lon,lat in coast]
    if all(z>=0 for _,z in pts):globe_shapes.append(polygon([p for p,_ in pts]))
globe_base=layer("Orthographic globe",globe_shapes,x=.43,y=.52,size=.90)
ga,gb=[ortho(*city)[0] for city in (LA,LONDON)]
groute=layer("Great-circle arc on sphere",[line([ortho(*p)[0] for p in ROUTE],GOLD,.011,"path")],x=.43,y=.52,size=.90)
gmarkers=layer("Same two cities",[ell(ga[0]-.011,ga[1]-.011,.022,.022,GOLD,BG,.006),ell(gb[0]-.011,gb[1]-.011,.022,.022,GOLD,BG,.006),label(ga[0]+.05,ga[1]+.062,"Los Angeles",PALE,.044),label(gb[0]-.03,gb[1]+.06,"London",PALE,.044)],x=.43,y=.52,size=.90)
canvas=dict(name="Editorial background",asset="canvas",shapes=[dict(kind="rect",x=0,y=0,w=1,h=1,fill=BG),dict(kind="ellipse",x=.7,y=-.15,w=.55,h=1.2,fill="#152838")])

def shot(title,narration,duration,role,items,source,reason):
    return dict(headline=title,narration=narration,duration=duration,arc_role=role,layout="world",shot_type="b-roll",presenter=False,citation=source,visual_style="editorial",world=dict(background=BG,intent=reason,items=[canvas]+items,camera=[dict(t=0,x=.5,y=.5,zoom=1)]))

story={"title":"Why flight paths curve on maps","description":"Original code-native map illustration. Idealized spherical routes from Los Angeles to London, not actual flight paths or navigation data. Distances rounded to nearest 100 km. Source: USGS great circle and Mercator projection manual.","format":"wide","bookends":True,"scenes":[
 shot("Why does this flight bend north?","Ever notice how flights from Los Angeles to London curve north on a flat map?",7,"hook",[map_base,trace(gold_route,1,5.8),map_markers,panel("VIEW", [("Mercator",PALE),("map",PALE)],"Schematic coastlines")],MERCATOR,"Trace the ideal great-circle route between the marked cities in the Mercator view."),
 shot("The shortest path on a sphere","Earth is round. The shortest route along its surface follows a great circle. It curves with the planet.",8,"build",[globe_base,trace(groute,2,6.6),gmarkers,panel("SHORTEST PATH",[("Great",PALE),("circle",PALE)],"Spherical model")],SOURCE,"Show the same ideal route on the round Earth; draw the great-circle arc as the concept is explained."),
 shot("The flat map changes the shape","On a Mercator map, the great circle looks curved. A straight line here follows a constant bearing instead.",9,"payoff",[map_base,gold_route,trace(straight,4.6,7.7),map_markers,panel("ROUTES",[("Great circle",GOLD),("Constant bearing",GREY)],"Same endpoints")],MERCATOR,"Compare two different surface routes on the same projection, tracing the constant-bearing line."),
 shot("A curve is not always a detour","In this example the curved route is shorter. A curve on a map is not necessarily a detour.",6,"closing",[map_base,gold_route,straight,map_markers,distance_panel()],MERCATOR,"Preserve comparison and resolve with computed approximate distances; not a real flight plan.")
]}
def shared(story_):
    """Keep each unique drawing once, with stable references across scenes."""
    out=copy.deepcopy(story_);art={};seen={}
    for scene in out["scenes"]:
        scene["world"]["frame_format"]=out["format"]
        for i,original in enumerate(scene["world"]["items"]):
            item=copy.deepcopy(original);scene["world"]["items"][i]=item
            shapes=item.pop("shapes")
            definition={"asset":item["asset"],"shapes":shapes}
            digest=hashlib.sha256(json.dumps(definition,sort_keys=True,separators=(",",":")).encode()).hexdigest()
            if digest not in seen:
                name=(re.sub(r"[^a-z0-9]+","-",item["name"].lower()).strip("-")[:42]+"-"+digest[:10])
                art[name]=definition;seen[digest]=name
            item["ref"]=seen[digest]
    out["artwork"]=art
    return out

def portrait(story_):
    """Intentional vertical hierarchy; preserve exact map, routes and label geometry."""
    out=copy.deepcopy(story_);out["format"]="short"
    out["description"] += " Portrait reframe with the same original geographic drawings."
    for i,s in enumerate(out["scenes"]):
        items=s["world"]["items"]
        for item in items[1:-1]:
            item["x"]=.5;item["y"]=.36 if i==1 else .37
            item["size"]=.82 if i==1 else 1.04
        panel=items[-1]
        names=[("MAP VIEW","Mercator projection","Hand-drawn schematic"),
               ("ON THE SPHERE","Great circle","The shortest surface route"),
               ("SAME ENDPOINTS","Great circle","Constant bearing"),
               ("DISTANCE",f"{round(DIST/100)*100:,} km",f"{round(RHUMB/100)*100:,} km")]
        title,top,bottom=names[i]
        shapes=[rect(.035,.28,.93,.44,"#253f50"),label(.5,.35,title,GOLD,.045)]
        if i==3:
            shapes+= [label(.28,.44,"Great circle",PALE,.035),label(.72,.44,"Constant bearing",PALE,.035),
                       label(.28,.53,top,GOLD,.072),label(.72,.53,bottom,GREY,.072),label(.5,.66,"Approximate spherical model",PALE,.035)]
        elif i==2:
            shapes += [line([[.12,.46],[.23,.46]],GOLD,.012),label(.60,.46,top,GOLD,.06),
                       line([[.12,.6],[.23,.6]],GREY,.012),label(.60,.6,bottom,GREY,.055)]
        else:
            shapes += [label(.5,.49,top,PALE,.072),label(.5,.63,bottom,GREY,.043)]
        items[-1]=layer("Portrait editorial panel",shapes,x=.5,y=.67,size=.94)
    return out

if __name__=="__main__":
    for name,project in [("flight-routes",shared(story)),("flight-routes-portrait",shared(portrait(story)))]:
        Path(__file__).with_name(name+".json").write_text(json.dumps(project,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"Great circle {DIST:.0f} km; constant bearing {RHUMB:.0f} km")
