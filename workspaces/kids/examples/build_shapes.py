"""Original gentle shape-matching board, with persistent same-color pieces."""
from pathlib import Path
import json
HERE=Path(__file__).resolve().parent
colors=['#de967e','#88adcc','#e5c26c']
names=['circle','square','triangle']
def shape(i,fill,stroke):
    base={'fill':fill,'stroke':stroke,'stroke_width':.025}
    if i==0:return dict(base,kind='ellipse',x=.15,y=.15,w=.7,h=.7)
    if i==1:return dict(base,kind='rect',x=.15,y=.15,w=.7,h=.7)
    return dict(base,kind='polygon',points=[[.5,.12],[.10,.84],[.90,.84]])
art={'board':{'asset':'canvas','shapes':[
    {'kind':'rect','x':0,'y':.72,'w':1,'h':.28,'fill':'#e4dccb'},
    {'kind':'roundrect','x':.27,'y':.28,'w':.67,'h':.43,'radius':.035,'fill':'#d3b69a','stroke':'#b78f71','stroke_width':.006},
    {'kind':'roundrect','x':.29,'y':.30,'w':.63,'h':.36,'radius':.022,'fill':'#f8eee0'},
]}}
for i,n in enumerate(names):
    art[n]={'asset':'vector','shapes':[shape(i,colors[i],'#785e52')]}
    art[n+'-slot']={'asset':'vector','shapes':[shape(i,'#e9dbca','#ae9783')]}
art['board-review']={'asset':'canvas','shapes':art['board']['shapes']+[{'kind':'text','x':.40+i*.20,'y':.59,'text':n.capitalize(),'font_size':.032,'fill':'#514b3b'} for i,n in enumerate(names)]}
scenes=[]
for step in range(4):
    items=[{'ref':'board-review' if step==3 else 'board'}]
    for i,n in enumerate(names):
        x=.40+i*.20
        items.append({'ref':n+'-slot','x':x,'y':.40,'size':.20})
    for i,n in enumerate(names):
        x=.40+i*.20
        y=.40 if i<step else .59
        item={'ref':n,'x':x,'y':y,'size':.18}
        if i==step and step<3:item['keyframes']=[{'t':0,'y':.59},{'t':2.1,'y':.59},{'t':4.15,'y':.40}]
        items.append(item)
    pose=[{'t':0,'pose':'notice' if step else 'curious'},{'t':2.0,'pose':'reach' if step<3 else 'delighted'},{'t':4,'pose':'notice' if step<3 else 'goodbye'}]
    items.append({'asset':'mascot','name':'Bunny','x':.145,'y':.57,'size':.27,'acting':pose})
    text=[
      ('Find the circle','Can you find the circle? Round goes here.','hook'),
      ('Find the square','Four equal sides, four square corners. It fits here.','build'),
      ('Find the triangle','A triangle has three sides. Match it here.','payoff'),
      ('All three fit!','Circle, square, triangle. We matched them all!','closing')
    ][step]
    first,second=text[1].split('. ',1) if '. ' in text[1] else text[1].split('? ',1) if '? ' in text[1] else (text[1],'')
    cues=[{'start':.1,'end':2.05,'text':first+('?' if '?' in text[1] else '.')},{'start':2.2,'end':5.1,'text':second}] if second else []
    scenes.append({'captions':cues,'headline':text[0],'narration':text[1],'arc_role':text[2],'duration':6,'layout':'world','visual_style':'storybook','shot_type':'mixed','presenter':False,'world':{'background':'#e4efe7','frame_format':'square','items':items,'camera':[{'t':0,'zoom':1}],'intent':'Match the same colored shape to its outline, retain previous matches; no repeated fades.'}})
story={'title':'Bunny matches shapes','description':'Original adult-reviewed shape-matching lesson for ages 3–5. Match circle, square and triangle in order, then review.','format':'square','age_group':'3-5','content_mode':'learn','bookends':True,'artwork':art,'scenes':scenes}
if __name__=='__main__':(HERE/'little-shapes.json').write_text(json.dumps(story,indent=2,ensure_ascii=False)+'\n')
