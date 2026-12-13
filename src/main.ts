import './style.css'
import {
  createIcons, ArrowLeft, ArrowRight, ArrowUpRight, Bath, BedDouble, Box, Camera,
  ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, Expand, Footprints, Images,
  MapPin, Maximize, Minus, Moon, PanelsTopLeft, Pause, Play, Plus, RotateCcw,
  Route, Scan, Share2, Sun, Sunset, Mouse, VolumeX, Volume2, X
} from 'lucide'
import {Ambience} from './ambience'
import {Viewer} from './viewer'
import {rooms,roomOrder,type Room} from './rooms'
import type {Light,Mode} from './apartment'

const icons={ArrowLeft,ArrowRight,ArrowUpRight,Bath,BedDouble,Box,Camera,ChevronDown,
  ChevronLeft,ChevronRight,ChevronUp,Copy,Expand,Footprints,Images,MapPin,
  Maximize,Minus,Moon,PanelsTopLeft,Pause,Play,Plus,RotateCcw,Route,Scan,
  Share2,Sun,Sunset,Mouse,VolumeX,Volume2,X}
const $=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!
const all=(selector:string)=>[...document.querySelectorAll<HTMLElement>(selector)]
const room=(id:string)=>rooms.find(r=>r.id===id)!
const body=document.body
const rail=$('#rail')
const film=$<HTMLVideoElement>('video')
const thumb=(id:string)=>'/thumbs/'+id+'.webp'
const photos=['living','dining','kitchen','master']
const url=new URL(location.href)
let current=room(url.searchParams.get('room')||'living')||room('living')
let mode:Mode='doll'
let light:Light='day'
const angleButton=$<HTMLButtonElement>('#angle')
let alternate=false
let guide=false
let paused=false
let elapsed=0
let photo=0
let viewer:Viewer|undefined

$('#amenities').append($('.facts').cloneNode(true))
$('#pins').innerHTML=rooms.map(r=>
  `<button data-id="${r.id}" class="pin ${['bath','ensuite','yard','foyer'].includes(r.id)?'minor':''}" aria-label="Enter ${r.title}"><span>${r.title}</span><b></b></button>`
).join('')
$('#zones').innerHTML=rooms.map(r=>
  `<path data-id="${r.id}" d="${r.path}"><title>${r.title}</title></path>`
).join('')
rail.innerHTML=['overview',...roomOrder].map(id=>{
  const title=id==='overview'?'Overview':room(id).title
  return `<button class="thumb" data-id="${id}" aria-label="${title}"><img src="${thumb(id)}" alt=""><span>${title}</span></button>`
}).join('')
createIcons({icons})
const ambience=new Ambience()
const sound=$<HTMLButtonElement>('#sound')
const mix=()=>ambience.update(light,mode==='walk')
document.addEventListener('visibilitychange',mix)
sound.onclick=async()=>{
  try{
    const enabled=await ambience.toggle()
    sound.title=enabled?'Mute ambient sound':'Enable ambient sound'
    sound.setAttribute('aria-pressed',String(enabled))
    sound.innerHTML=enabled?'<i data-lucide="volume-2"></i>':'<i data-lucide="volume-x"></i>'
    createIcons({icons:{Volume2,VolumeX},root:sound})
  }catch{
    sound.disabled=true
    sound.title='Sound unavailable'
  }
}

function select(r:Room,second=false){
  current=r
  alternate=second && !!r.alternate
  angleButton.hidden=!r.alternate
  if(r.alternate){
    const label=alternate?'Return to the first angle':r.alternate.label
    angleButton.title=label
    angleButton.setAttribute('aria-label',label)
    $('#angle span').textContent=alternate?'2 / 2':'1 / 2'
  }
  $('.room-info h2').textContent=r.title
  $('.room-info p').textContent=r.caption
  $('#step').textContent=(rooms.indexOf(r)+1)+' / '+rooms.length
  for(const node of all('[data-id]')){
    node.classList.toggle('selected',node.dataset.id===(mode==='doll'?'overview':r.id))
  }
  const active=$('.thumb.selected')
  if(active){
    const left=active.offsetLeft-(rail.clientWidth-active.offsetWidth)/2
    rail.scrollTo({left,behavior:'smooth'})
  }
}
function show(m:Mode,r=current,second=false){
  mode=m
  body.dataset.mode=m
  for(const button of all('#modes button'))button.setAttribute('aria-pressed',String(button.dataset.mode===mode))
  select(r,second)
  viewer?.setMode(mode,r,alternate)
  mix()
}
function illuminate(l:Light){
  light=l
  body.dataset.light=l
  for(const button of all('#lights button'))button.setAttribute('aria-pressed',String(button.dataset.light===l))
  viewer?.setLight(l)
  mix()
}
function togglePause(state:boolean){
  if(!guide||paused===state)return
  paused=state
  const btn=$('#pause')
  btn.innerHTML=paused?'<i data-lucide="play"></i>':'<i data-lucide="pause"></i>'
  btn.setAttribute('aria-label',paused?'Resume guided tour':'Pause guided tour')
  createIcons({icons:{Play,Pause},root:btn})
}
function stopGuide(){
  togglePause(false)
  body.classList.remove('guiding')
  guide=false
}
function advance(n:number){
  elapsed=0
  const index=rooms.indexOf(current)+n
  if(index===rooms.length){stopGuide();show('doll');return}
  show('walk',rooms[(index+rooms.length)%rooms.length])
}
$('#start').onclick=()=>{
  guide=true
  paused=false
  elapsed=0
  body.classList.add('guiding')
  show('walk',rooms[0])
  let last=performance.now()
  const step=(now:number)=>{
    if(!guide)return
    const dt=Math.min(1500,Math.max(0,now-last))
    last=now
    if(!paused){
      elapsed+=dt
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)viewer?.guide(dt/1000)
      if(elapsed>6200)advance(1)
    }
    $('.progress').style.width=(elapsed/62)+'%'
    if(guide)requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
angleButton.onclick=()=>{
  togglePause(true)
  show('walk',current,!alternate)
}
$('#stop').onclick=()=>{stopGuide();show('doll')}
$('#pause').onclick=()=>togglePause(!paused)
$('#prev').onclick=()=>advance(-1)
$('#next').onclick=()=>advance(1)

all('button[data-mode]').forEach(btn=>btn.onclick=()=>{
  stopGuide()
  show(btn.dataset.mode as Mode)
})
all('[data-id]').forEach(btn=>btn.onclick=()=>{
  stopGuide()
  if(btn.dataset.id==='overview')show('doll')
  else show('walk',room(btn.dataset.id!))
})
all('#lights button').forEach(btn=>btn.onclick=()=>illuminate(btn.dataset.light as Light))
$('#in').onclick=()=>viewer?.changeZoom(1.22)
$('#out').onclick=()=>viewer?.changeZoom(1/1.22)
$('#reset').onclick=$('#compass').onclick=()=>viewer?.reset()
$('#expand').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen()
  else if(document.fullscreenEnabled)await document.documentElement.requestFullscreen()
  else body.classList.toggle('focus')
}
document.addEventListener('fullscreenchange',()=>{
  const label=document.fullscreenElement?'Exit fullscreen':'Fullscreen'
  $('#expand').setAttribute('aria-label',label)
  $('#expand').title=label
})
all('.pad button').forEach(btn=>{
  btn.onpointerdown=e=>{
    btn.setPointerCapture(e.pointerId)
    viewer?.move(btn.dataset.key!,true)
  }
  btn.onlostpointercapture=()=>viewer?.move(btn.dataset.key!,false)
})
function railButtons(){
  const max=rail.scrollWidth-rail.clientWidth
  $('#back').classList.toggle('hidden',rail.scrollLeft<=1)
  $('#more').classList.toggle('hidden',rail.scrollLeft>=max-1)
}
$('#back').onclick=()=>rail.scrollBy({left:-rail.clientWidth*.65,behavior:'smooth'})
$('#more').onclick=()=>rail.scrollBy({left:rail.clientWidth*.65,behavior:'smooth'})
rail.addEventListener('scroll',railButtons)
new ResizeObserver(()=>{
  const space=rail.clientWidth-12
  const cards=Math.min(10,Math.max(4,Math.floor((space+11)/145)))
  rail.style.setProperty('--card-size', ((space-11*(cards-1))/cards-.12)+'px')
  railButtons()
}).observe(rail)

function gallery(i:number){
  photo=(i+photos.length)%photos.length
  const r=room(photos[photo])
  const img=$<HTMLImageElement>('#still')
  img.src='/renders/'+r.id+'.png'
  img.alt=r.title+' architectural render'
  $('#photo-name').textContent=r.title
  $('#count').textContent=photo+1+' / '+photos.length
}
$('#next-photo').onclick=()=>gallery(photo+1)
$('#previous-photo').onclick=()=>gallery(photo-1)
all('[data-open]').forEach(btn=>btn.onclick=()=>{
  togglePause(true)
  const id=btn.dataset.open!
  const dialog=$<HTMLDialogElement>('#'+id)
  if(id==='photos')gallery(Math.max(0,photos.indexOf(current.id)))
  if(id==='share'){
    const link=new URL(location.href)
    link.search=new URLSearchParams({view:mode,room:current.id,light}).toString()
    if(alternate)link.searchParams.set('angle','2')
    $<HTMLInputElement>('#share input').value=link.href
    $('#copy').textContent='Copy link'
  }
  dialog.showModal()
  mix()
  if(id==='film')film.play().catch(()=>{})
})
all('dialog').forEach(d=>{
  const dialog=d as HTMLDialogElement
  dialog.querySelector<HTMLButtonElement>('.close')!.onclick=()=>dialog.close()
  dialog.onclose=()=>{film.pause();mix()}
  dialog.onclick=e=>{
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  }
})
$('#copy').onclick=async()=>{
  const input=$<HTMLInputElement>('#share input')
  try {
    await navigator.clipboard.writeText(input.value)
    $('#copy').textContent='Link copied'
  }catch{
    input.select()
    $('#copy').textContent=document.execCommand('copy')?'Link copied':'Select and copy the link'
  }
}
window.addEventListener('keydown',e=>{
  if($<HTMLDialogElement>('#photos').open&&['ArrowLeft','ArrowRight'].includes(e.key)){
    gallery(photo+(e.key==='ArrowLeft'?-1:1))
  } else if(e.key==='Escape'&&!document.querySelector('dialog[open]')){
    stopGuide(); show('doll')
  }
})
async function start(){
  try{
    viewer=new Viewer($('#scene'),select,()=>togglePause(true))
    const m=url.searchParams.get('view'),l=url.searchParams.get('light')
    show(m==='walk'||m==='plan'?m:'doll',current,m==='walk'&&url.searchParams.get('angle')==='2')
    illuminate(l==='gold'||l==='night'?l:'day')
    await viewer.init()
    $('#loading').remove()
    body.classList.add('ready')
  }catch(e){
    console.error(e)
    $('#loading').innerHTML='<span>3D could not load. Try a WebGL 2 browser or watch the film.</span>'
    body.classList.add('unavailable')
  }
}
start()
