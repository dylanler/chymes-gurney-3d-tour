import type {Light} from './apartment'

// All sound starts on the sound button's user gesture. Shared filtered noise
// beds give the city and the ceiling fan a different distance and texture.
export class Ambience {
  private context?:AudioContext
  private master?:GainNode
  private traffic?:GainNode
  private chimes?:number
  private enabled=false
  private preset:Light='gold'
  private inside=false

  private create(){
    const ctx=this.context=new AudioContext()
    const master=this.master=ctx.createGain()
    master.gain.value=0
    master.connect(ctx.destination)
    const noise=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate)
    const data=noise.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=2*Math.random()-1
    const wind=(hz:number,level:number,rate:number)=>{
      const source=ctx.createBufferSource()
      source.buffer=noise
      source.loop=true
      const filter=ctx.createBiquadFilter()
      filter.type='lowpass'
      filter.frequency.value=hz
      filter.Q.value=-3
      const gain=ctx.createGain()
      gain.gain.value=level
      const mod=ctx.createOscillator()
      mod.frequency.value=rate
      const width=ctx.createGain()
      width.gain.value=hz*.34
      mod.connect(width).connect(filter.frequency)
      mod.start()
      source.connect(filter).connect(gain).connect(master)
      source.start(0,Math.random()*5)
      return gain
    }
    this.traffic=wind(185,.6,.083)
    wind(1180,.047,.17)
    wind(72,.32,.39)
  }
  private play=()=>{
    if(!this.context||!this.master)return
    const ctx=this.context
    const night=this.preset==='night'
    const chirp=Math.random()<(night?.75:.38)
    const hz=chirp?(night?3570:2150):[392,440,523.25,587.33,659.25][Math.floor(Math.random()*5)]
    const pan=Math.random()*1.5-.75
    for(const j of [0,1,2]){
      const t=ctx.currentTime+j*(chirp?.145:.008)
      const note=ctx.createOscillator()
      const gain=ctx.createGain(),direction=ctx.createStereoPanner()
      direction.pan.value=pan
      const base=chirp?hz:hz*[1,2.005,3.97][j]
      note.frequency.setValueAtTime(base,t)
      if(chirp)note.frequency.exponentialRampToValueAtTime(base*(night?1.035:1.26),t+.08)
      const level=(chirp?.009:.023)/(1+.6*j)*(this.inside?.66:1)
      gain.gain.setValueAtTime(.00001,t)
      gain.gain.exponentialRampToValueAtTime(level,t+.014)
      const end=t+(chirp?.11:3.3-j*.89)
      gain.gain.exponentialRampToValueAtTime(.00001,end)
      note.connect(gain).connect(direction).connect(this.master)
      note.start(t)
      note.stop(end+.05)
    }
    this.chimes=window.setTimeout(this.play,2500+Math.random()*6600)
  }
  update(light:Light,inside:boolean){
    this.preset=light
    this.inside=inside
    if(!this.context||!this.master||!this.traffic)return
    const ctx=this.context
    this.traffic.gain.setTargetAtTime(inside?.23:.54,ctx.currentTime,.22)
    const audible=this.enabled&&!document.hidden&&!document.querySelector('#film[open]')
    this.master.gain.setTargetAtTime(audible?.52:0,ctx.currentTime,.1)
    clearTimeout(this.chimes)
    if(audible)this.chimes=window.setTimeout(this.play,1100)
  }
  async toggle(){
    if(!this.context)this.create()
    await this.context!.resume()
    this.enabled=!this.enabled
    this.update(this.preset,this.inside)
    return this.enabled
  }
}
