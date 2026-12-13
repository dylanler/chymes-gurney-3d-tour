import { surface, randomSource } from './finishes'

const tau=Math.PI*2
type Pen=CanvasRenderingContext2D

function rosette(c:Pen,petals:number,r:number,colors:string[]){
  for(let j=0;j<petals;j++){
    c.rotate(tau/petals)
    c.fillStyle=colors[j%colors.length]
    c.beginPath()
    c.moveTo(0,0)
    c.bezierCurveTo(-r*.26,-r*.39,-r*.36,-r*.61,0,-r)
    c.bezierCurveTo(r*.36,-r*.61,r*.26,-r*.39,0,0)
    c.fill()
    c.stroke()
    c.beginPath()
    c.moveTo(0,0)
    c.lineTo(0,-r*.66)
    c.stroke()
    for(let i=0;i<3;i++){
      c.beginPath()
      c.arc(0,-r*(.78+i*.062),r*.016,0,tau)
      c.fillStyle=c.strokeStyle
      c.fill()
    }
  }
  c.beginPath()
  c.arc(0,0,r*.12,0,tau)
  c.fillStyle=c.strokeStyle
  c.fill()
}

// A repeat of flowers, diamonds and gold threads for the runners and cushions.
export function songket(russet=false){
  return surface(512,c=>{
    const gold='#e8be76'
    c.fillStyle=russet?'#9b4129':'#0d4145'
    c.fillRect(0,0,512,512)
    c.strokeStyle=gold
    for(let row=0;row<5;row++){
      for(let col=0;col<5;col++){
        c.save()
        c.translate(col*128,row*128)
        if((col+row)%2===0){
          c.lineWidth=2
          c.rotate(tau/8)
          c.strokeRect(-84,-84,168,168)
          c.setLineDash([3,4])
          c.strokeRect(-77,-77,154,154)
          c.setLineDash([])
          rosette(c,8,77,russet?['#ba6132','#793325']:['#246660','#102d37'])
          rosette(c,8,38,[gold])
        }else rosette(c,4,23,[gold])
        c.restore()
      }
    }
    c.globalAlpha=.13
    for(let i=0;i<512;i+=2){
      c.fillStyle=i%4?'black':'white'
      c.fillRect(0,i,512,1)
      c.fillRect(i,0,1,512)
    }
  })
}

export function peranakan(){
  return surface(512,c=>{
    c.fillStyle='#fff2d5'
    c.fillRect(0,0,512,512)
    c.strokeStyle='#184150'
    c.lineWidth=9
    c.strokeRect(0,0,512,512)
    c.lineWidth=4
    c.strokeRect(20,20,472,472)
    for(let i=0;i<4;i++){
      c.translate(512,0)
      c.rotate(tau/4)
      rosette(c,8,160,['#247c7a','#98bcad'])
      c.fillStyle='#15494c'
      c.beginPath()
      c.arc(256,72,30,0,tau)
      c.fill()
    }
    c.translate(256,256)
    c.rotate(tau/16)
    rosette(c,8,236,['#286469','#4e9e96'])
    c.rotate(tau/16)
    rosette(c,8,148,['#c67744','#ffca62'])
    rosette(c,8,68,['#1d5b67'])
  })
}

// Block prints for the apartment, with offset paper grain and cut palm fronds.
export function print(index:number){
  return surface(768,c=>{
    const rand=randomSource(67+index)
    const palette=['#1a5351','#c45c35','#194550','#a54d2c']
    const ink=palette[index%4]
    c.fillStyle='#f7e9cb'
    c.fillRect(0,0,768,768)
    c.fillStyle=ink
    c.fillRect(54,54,660,660)
    c.fillStyle=index%2?'#ffcd75':'#f59655'
    c.beginPath()
    c.arc(425,304,198,0,tau)
    c.fill()
    c.save()
    c.beginPath()
    c.rect(54,54,660,660)
    c.clip()
    for(let j=0;j<3;j++){
      c.fillStyle=['#b49466','#29645e','#143b40'][j]
      c.beginPath()
      c.moveTo(0,730)
      c.bezierCurveTo(80,85+j*158,490,620-j*42,768,265+j*132)
      c.lineTo(768,768)
      c.lineTo(0,768)
      c.fill()
    }
    c.fillStyle='#ffe2a0'
    if(index===0){
      for(const x of [340,437]){
        for(let k=0;k<6;k++){
          c.fillRect(x-36+4*k,495-42*k,72-8*k,236-k*30)
        }
        c.fillRect(x-3,200,6,150)
      }
      c.fillRect(340,393,97,9)
    }
    for(let i=0;i<3;i++){
      c.save()
      c.translate(i===0?80:692,605)
      c.rotate([.65,-.75,-.22][i]+rand()*.28)
      c.scale(.9,.59+rand()*.36)
      c.fillStyle=['#122f31','#87a071','#265e50'][i]
      for(let k=0;k<16;k++){
        const y=-k*31,len=Math.sin((k+1)*.19)*147
        for(const s of [-1,1]){
          c.beginPath()
          c.moveTo(0,y+80)
          c.quadraticCurveTo(s*len*.53,y-40,s*len,y-51)
          c.quadraticCurveTo(s*len*.33,y+47,0,y+80)
          c.fill()
        }
      }
      c.restore()
    }
    c.restore()
    c.fillStyle='#f9e3aa'
    c.fillRect(54,594,660,120)
    c.fillStyle='#193630'
    c.textAlign='center'
    c.font='bold 45px Georgia, serif'
    c.fillText(['KUALA LUMPUR','BUNGA RAYA','TAMAN NEGARA','MALAYSIA'][index],384,671)
    c.globalAlpha=.095
    for(let i=0;i<60000;i++){
      c.fillStyle=rand()<.5?'#201704':'#fff'
      c.fillRect(rand()*768,rand()*768,2,2)
    }
  })
}
