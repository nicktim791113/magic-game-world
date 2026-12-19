(() => {
  'use strict';
  const prefsKey='kingdomKitchenAudio';
  const musicUrl='./assets/sounds/royal_garden.mp3';
  const voiceUrl='./assets/sounds/chef_tw.mp3';
  // Seconds in the Taiwan Mandarin voice track. Short breaks isolate neighboring prompts.
  const cues={
    welcome: [0.08,0.9623],
    wash: [1.2235,1.764],
    peel: [3.1688,2.0264],
    leaf: [5.3764,1.3305],
    berry: [6.8882,0.9172],
    slice: [7.9866,1.1605],
    orange: [9.3284,1.3947],
    corn: [10.9043,1.2725],
    pot: [12.3581,1.1277],
    bowl: [13.667,1.118],
    juice: [14.9663,0.8675],
    pour: [16.015,0.8494],
    stir: [17.0457,1.2035],
    ladle: [18.4304,0.8458],
    serve: [19.4575,1.003],
    reward: [20.6417,0.9258],
    book: [21.7488,0.9096]
  };
  window.KitchenSound=class {
    constructor(){
      let prefs;
      try{prefs=JSON.parse(localStorage.getItem(prefsKey));}catch{}
      this.mute=!!prefs?.mute;
      this.bgmMute=!!prefs?.bgmMute;
      this.voiceMute=!!(prefs?.voiceMute??prefs?.mute);
      this.token=0;
      this.seen=new Set();
      this.retryAfter=0;
      document.addEventListener('visibilitychange',()=>{
        if(document.hidden){
          this.stopSpeech();
          this.ctx?.suspend().catch(()=>{});
        }else if(this.ctx)this.unlock();
      });
    }
    save(){
      const {mute,bgmMute,voiceMute}=this;
      try{localStorage.setItem(prefsKey,JSON.stringify({mute,bgmMute,voiceMute}));}catch{}
    }
    unlock(){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio||document.hidden||(this.mute&&this.bgmMute&&this.voiceMute))return;
      if(!this.ctx){
        try{this.ctx=new Audio();}catch{return;}
        this.music=this.ctx.createGain();
        this.music.connect(this.ctx.destination);
        this.music.gain.value=0;
        this.effects=this.ctx.createGain();
        this.effects.connect(this.ctx.destination);
        this.effects.gain.value=this.mute?0:.91;
        this.foley=new KitchenFoley(this.ctx,this.effects);
      }
      if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{});
      if(!this.bgmMute&&!this.loop&&!this.loading&&performance.now()>=this.retryAfter)this.startMusic();
      if(!this.voiceMute&&!this.voices){
        this.voices=this.decode(voiceUrl).catch(()=>{this.voices=null;return null;});
      }
    }
    async decode(url){
      const response=await fetch(url);
      if(!response.ok)throw Error('Audio unavailable');
      return this.ctx.decodeAudioData(await response.arrayBuffer());
    }
    async startMusic(){
      this.loading=true;
      try{
        const buffer=await this.decode(musicUrl);
        const src=this.ctx.createBufferSource();
        src.buffer=buffer;src.loop=true;
        src.connect(this.music);src.start();
        this.loop=src;
        this.level(.34);
      }catch{this.retryAfter=performance.now()+18000;}
      finally{this.loading=false;}
    }
    level(fade=.088){
      if(!this.music)return;
      const v=this.bgmMute?0:this.voice ? .066 : .23;
      this.music.gain.setTargetAtTime(v,this.ctx.currentTime,fade);
    }
    toggleMute(){
      this.mute=!this.mute;this.save();this.unlock();
      this.effects?.gain.setTargetAtTime(this.mute?0:.91,this.ctx.currentTime,.014);
      if(!this.mute)this.effect('tap');
    }
    toggleBgm(){
      this.bgmMute=!this.bgmMute;this.save();this.retryAfter=0;
      this.unlock();this.level();
    }
    toggleVoice(){
      this.voiceMute=!this.voiceMute;this.save();this.unlock();
      if(this.voiceMute)this.stopSpeech();else this.speak(this.lastCue||'welcome',true);
    }
    stopSpeech(){
      this.token++;
      if(!this.voice)return;
      const {source,gain}=this.voice;
      this.voice=null;
      gain.gain.setTargetAtTime(0,this.ctx.currentTime,.014);
      source.stop(this.ctx.currentTime+.068);
      this.level();
    }
    async speak(id,force=false){
      this.stopSpeech();
      this.lastCue=id;
      if(this.voiceMute||document.hidden||!this.voices||!cues[id])return;
      // No repeated instructions while washing several ingredients in one dish.
      if(id==='welcome')this.seen.clear();
      if(!force&&this.seen.has(id)&&id!=='reward')return;
      const token=this.token;
      const buffer=await this.voices;
      if(!buffer||token!==this.token||document.hidden)return;
      this.seen.add(id);
      const [offset,duration]=cues[id],when=this.ctx.currentTime+.105;
      const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
      source.buffer=buffer;source.connect(gain);gain.connect(this.ctx.destination);
      gain.gain.value=.82;
      this.voice={source,gain};this.level(.04);
      source.onended=()=>{
        gain.disconnect();source.disconnect();
        if(this.voice?.source===source){this.voice=null;this.level(.19);}
      };
      source.start(when,offset,duration+.045);
    }
    effect(name,strength=1){
      if(!this.mute&&!document.hidden)this.foley?.effect(name,strength);
    }
  };
})();
