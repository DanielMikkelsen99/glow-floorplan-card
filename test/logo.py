import math
ang=math.radians(30); s=0.58; k=math.sqrt(1-s*s)
c,sn=math.cos(ang),math.sin(ang)
SC=1.0; OX=0; OY=0
def P(x,y,z=0):
    x-=120;y-=120
    return (OX+SC*(x*c-y*sn), OY+SC*((x*sn+y*c)*s-z*k))
def poly(pts,**a):
    attrs=' '.join(f'{k.replace("_","-")}="{v}"' for k,v in a.items())
    return f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x,y in pts)}" {attrs}/>'
H=34; T=7
rooms=[((0,0,130,130),'#ffb347'),((130,0,240,130),'#9b6bff'),((0,130,100,240),'#38c6ff'),((100,130,240,240),None)]
# fit: centre the projected house in the tile
pts=[P(x,y,z) for x in (0,240) for y in (0,240) for z in (-14,34)]
minx=min(p[0] for p in pts);maxx=max(p[0] for p in pts);miny=min(p[1] for p in pts);maxy=max(p[1] for p in pts)
SC=390/(maxx-minx); OX=256-SC*(minx+maxx)/2; OY=262-SC*(miny+maxy)/2
out=[]
out.append('''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2140"/><stop offset="1" stop-color="#0c0f1d"/></linearGradient>
<filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16"/></filter>
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>''')
for i,(r,col) in enumerate(rooms):
    if not col: continue
    x0,y0,x1,y1=r; cx,cy=P((x0+x1)/2,(y0+y1)/2)
    out.append(f'<radialGradient id="g{i}" gradientUnits="userSpaceOnUse" cx="{cx:.1f}" cy="{cy:.1f}" r="{110*SC:.0f}"><stop offset="0" stop-color="{col}" stop-opacity="1"/><stop offset="0.6" stop-color="{col}" stop-opacity="0.55"/><stop offset="1" stop-color="{col}" stop-opacity="0.35"/></radialGradient>')
out.append('</defs>')
out.append('<rect x="0" y="0" width="512" height="512" rx="112" fill="url(#bg)"/>')
# halo glow under the house
for i,(r,col) in enumerate(rooms):
    if not col: continue
    x0,y0,x1,y1=r
    out.append(poly([P(x0,y0),P(x1,y0),P(x1,y1),P(x0,y1)],fill=col,opacity="0.85",filter="url(#blur)"))
# base slab sides (front faces: +x side and +y side visible)
D=14
out.append(poly([P(240,0,0),P(240,240,0),P(240,240,-D),P(240,0,-D)],fill="#2a3150"))
out.append(poly([P(0,240,0),P(240,240,0),P(240,240,-D),P(0,240,-D)],fill="#20263f"))
# floors
for i,(r,col) in enumerate(rooms):
    x0,y0,x1,y1=r
    pts=[P(x0,y0),P(x1,y0),P(x1,y1),P(x0,y1)]
    out.append(poly(pts,fill="#2b3252"))
    if col: out.append(poly(pts,fill=f"url(#g{i})"))
# walls as prisms: list of (x0,y0,x1,y1) footprints
walls=[(0,0,240,T),(0,0,T,240),(130-T/2,0,130+T/2,95),(130-T/2,118,130+T/2,240),(0,130-T/2,60,130+T/2),(82,130-T/2,240,130+T/2),(100-T/2,130,100+T/2,240),(240-T,0,240,240),(0,240-T,240,240)]
def wall(x0,y0,x1,y1):
    s=[]
    # visible sides: +x face and +y face (viewer at +x,+y)
    s.append(poly([P(x1,y0,0),P(x1,y1,0),P(x1,y1,H),P(x1,y0,H)],fill="#c9d0e6"))
    s.append(poly([P(x0,y1,0),P(x1,y1,0),P(x1,y1,H),P(x0,y1,H)],fill="#aab3cf"))
    s.append(poly([P(x0,y0,H),P(x1,y0,H),P(x1,y1,H),P(x0,y1,H)],fill="#ffffff"))
    return ''.join(s)
# paint back to front by depth of far corner
walls.sort(key=lambda w: (w[2]*sn+w[3]*c, w[0]*sn+w[1]*c))
for w in walls: out.append(wall(*w))
# soft bloom of each lit room over the walls
for i,(r,col) in enumerate(rooms):
    if not col: continue
    x0,y0,x1,y1=r; x,y=P((x0+x1)/2,(y0+y1)/2,10)
    out.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{55*SC:.0f}" ry="{32*SC:.0f}" fill="{col}" opacity="0.35" filter="url(#blur)" style="mix-blend-mode:screen"/>')
# lamp dots
for i,(r,col) in enumerate(rooms):
    if not col: continue
    x0,y0,x1,y1=r; x,y=P((x0+x1)/2,(y0+y1)/2)
    out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="13" fill="{col}" filter="url(#blur)" opacity="0.9"/><circle cx="{x:.1f}" cy="{y:.1f}" r="5.5" fill="#fff"/>')
out.append('</svg>')
open('logo.svg','w').write('\n'.join(out))
