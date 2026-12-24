"""Build a local catalogue from a stopped Bedrock database's sorted tables."""
from pathlib import Path as P
import struct,json,zlib,hashlib,cramjam,sys,collections
if len(sys.argv)!=4:raise SystemExit('index_structures.py DB MAP_INDEX_JSON NEW_OUTPUT_DIR')
root,index,out=map(P,sys.argv[1:])
if not root.is_dir() or not any(root.glob('*.ldb')):raise ValueError('No Bedrock tables')
idx=None if str(index)=='-' else json.loads(index.read_text('utf-8-sig'))
out.mkdir(parents=True,exist_ok=False)
def var(s,n):
 v=k=0
 while s[n]>=128:
  v|=(s[n]&127)<<k;n+=1;k+=7
 return v|(s[n]<<k),n+1
def block(f,h):
 off,n=var(h,0);size,_=var(h,n)
 f.seek(off);s=f.read(size+1);c=s[-1];s=s[:-1]
 if c==0:return s
 if c==1:return bytes(cramjam.snappy.decompress_raw(s))
 return zlib.decompress(s,-15 if c==4 else 15)
def entries(s):
 end=len(s)-4-4*int.from_bytes(s[-4:],'little')
 i=0;key=b''
 while i<end:
  share,i=var(s,i);rest,i=var(s,i);size,i=var(s,i)
  key=key[:share]+s[i:i+rest];i+=rest
  yield key,s[i:i+size]
  i+=size

def logs(path):
 part=bytearray()
 with path.open('rb') as f:
  while blockdata:=f.read(32768):
   i=0
   while i+7<=len(blockdata):
    _,n,t=struct.unpack_from('<IHB',blockdata,i);i+=7
    if not t:break
    assert t in (1,2,3,4) and i+n<=len(blockdata)
    if t in (1,2):part.clear()
    part.extend(blockdata[i:i+n]);i+=n
    if t in (1,4):yield bytes(part)
def field(s,i):
 n,i=var(s,i)
 return s[i:i+n],i+n
active=set()
lognum=prev=0
for s in logs(root/(root/'CURRENT').read_text().strip()):
 i=0
 while i<len(s):
  t,i=var(s,i)
  if t==1:_,i=field(s,i);continue
  v,i=var(s,i)
  if t==2:lognum=v
  elif t==9:prev=v
  elif t==5:_,i=field(s,i)
  elif t==6:num,i=var(s,i);active.discard(num)
  elif t==7:
   num,i=var(s,i);active.add(num)
   _,i=var(s,i);_,i=field(s,i);_,i=field(s,i)
  elif t not in (3,4):raise ValueError(t)
tables=[root/f'{n:06}.ldb' for n in sorted(active)]
wal={}
for path in root.glob('*.log'):
 if int(path.stem)<lognum and int(path.stem)!=prev:continue
 for batch in logs(path):
  seq,count=struct.unpack_from('<QI',batch);i=12
  for j in range(count):
   t=batch[i];i+=1
   key,i=field(batch,i)
   val=b''
   if t:val,i=field(batch,i)
   if key.startswith((b'structuretemplate_',b'map_')):
    tag=((seq+j)<<8)|t
    if tag>wal.get(key,(-1,))[0]:wal[key]=(tag,val)
  assert i==len(batch)
print('tables',len(tables),'wal keys',len(wal),flush=True)

found={};values={}
for key,(tag,val) in wal.items():
 if key.startswith(b'structuretemplate_'):
  name=key.decode();found[name]=(tag,len(val),'wal');values[name]=val
for file in tables:
 try:
  with file.open('rb') as f:
   f.seek(-48,2);foot=f.read()
   _,n=var(foot,0);_,n=var(foot,n)
   for k,v in entries(block(f,foot[n:])):
    if k[:-8]<b'struct':continue
    for key,val in entries(block(f,v)):
     if not key.startswith(b'structuretemplate_'):continue
     seq=int.from_bytes(key[-8:],'little')
     name=key[:-8].decode('utf8','replace')
     if seq>found.get(name,(-1,))[0]:found[name]=(seq,len(val),file.name);values[name]=val
    if k[:-8]>=b'strud':break
 except Exception as e:raise RuntimeError(file) from e
live={k:v for k,v in found.items() if v[1]}

print(collections.Counter(k[18:].split(':')[0] for k in live))
import amulet_nbt as nb
def unpack(key):return nb.load(values[key],compressed=False,little_endian=True,string_decoder=nb.utf8_escape_decoder).compound

records={};extra=[];missing=set()
for key in sorted(live):
 name=key[len('structuretemplate_'):]
 if b'map_uuid' not in values[key]:continue
 n=unpack(key);x,h,z=[int(t) for t in n['size']]
 st=n['structure'];pal=st['palette']['default'];cells=pal['block_position_data']
 if not cells:continue
 tiles={};facing=set()
 for k,c in cells.items():
  be=c.get('block_entity_data',{})
  uuid=be.get('Item',{}).get('tag',{}).get('map_uuid')
  if uuid is None:continue
  j=int(k);s=pal['block_palette'][int(st['block_indices'][0][j])]['states']
  facing.add(int(s.get('facing_direction',-1)))
  tiles[j]=[str(int(uuid)),float(be.get('ItemRotation',0))]
 if not tiles:continue
 if min(x,z)>1 or len(facing)!=1 or not facing.issubset({2,3,4,5}):
  extra.append([name,x,h,z,len(tiles)]);continue
 f=facing.pop();w=max(x,z)
 ordered=[tiles.get(i*h*z+j*z if x>1 else j*z+i) for j in reversed(range(h)) for i in (reversed(range(w)) if f in [2,5] else range(w))]
 if idx is not None:missing.update(a[0] for a in ordered if a and a[0] not in idx)
 records[name]=[w,h,f,ordered]
print(len(records),collections.Counter(n.split(':')[0] for n in records),len(extra),extra[:4],len(missing),len(set(t[0] for r in records.values() for t in r[3] if t)))
if not records:raise ValueError('No planar map structures')
print('dimensions',max(r[0] for r in records.values()),max(r[1] for r in records.values()),'gaps',sum(None in r[3] for r in records.values()),'rotations',collections.Counter(t[1] for r in records.values() for t in r[3] if t))
values.clear()
needed={a[0] for w in records.values() for a in w[3] if a}
tiles={};versions={}
def update(key,tag,val):
 i=key[4:].decode('ascii','ignore')
 if i not in needed or tag<=versions.get(i,-1):return
 versions[i]=tag
 tiles.pop(i,None)
 if not val:return
 colors=nb.load(val,compressed=False,little_endian=True).compound.get('colors')
 if colors is not None and len(colors)==65536:tiles[i]=colors.np_array.tobytes()
for key,(tag,val) in wal.items():
 if key.startswith(b'map_'):update(key,tag,val)
for file in tables:
 with file.open('rb') as f:
  f.seek(-48,2);foot=f.read()
  _,n=var(foot,0);_,n=var(foot,n)
  for k,v in entries(block(f,foot[n:])):
   if k[:-8]<b'map_':continue
   for key,val in entries(block(f,v)):
    if not key.startswith(b'map_'):continue
    update(key[:-8],int.from_bytes(key[-8:],'little'),val)
   if k[:-8]>=b'map\x60':break
print('verified pixel tiles',len(tiles),len(needed),flush=True)

from PIL import Image
import base64
def b64(v):return base64.b64encode(v).decode('ascii')
dest=out/'previews'
dest.mkdir()
thumbs=out/'thumbnails'
thumbs.mkdir()
data=[];files=set()
for name,(w,h,f,ordered) in records.items():
 key='s'+hashlib.sha256(name.encode()).hexdigest()[:16]
 n=sum(a is not None for a in ordered)
 ok=n and all(a is None or a[0] in tiles for a in ordered)
 count=sum(a is not None and a[0] in tiles for a in ordered)
 data.append([key,name,w,h,f,n,bool(ok),bool(count),n-count if count else 0])
 if not count:continue
 im=Image.new('RGBA',(w*128,h*128))
 for j,a in enumerate(ordered):
  if not a or a[0] not in tiles:continue
  t=Image.frombytes('RGBA',(128,128),tiles[a[0]])
  if a[1]:t=t.rotate(-a[1],resample=Image.Resampling.NEAREST)
  im.paste(t,(j%w*128,j//w*128))
 im.thumbnail((128,128),Image.Resampling.LANCZOS)
 bg=Image.new('RGB',(128,128),(47,49,53))
 bg.paste(im,((128-im.width)//2,(128-im.height)//2),im)
 q=bg.quantize(128,dither=Image.Dither.NONE)
 q.save(thumbs/('map_'+key+'.png'))
 if not ok:continue
 raw=bytes(q.getpalette()).ljust(768,b'\0')+q.tobytes()
 assert len(raw)==17152
 (dest/(key+'.pal')).write_text(b64(raw),encoding='ascii')
 files.add(key)
print('previews',len(files),'total',len(data),'missing examples',[d[1] for d in data if not d[6]][:6])
(out/'images16.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
