'use strict';
// Draw each floating label locally using the device system font; no remote glyphs or textures.
if (window.AFRAME) {
  const T=window.AFRAME.THREE;
  window.AFRAME.registerComponent('glowville-label',{
    schema:{type:'string'},
    init(){
      const c=document.createElement('canvas');c.width=256;c.height=64;
      const ctx=c.getContext('2d');if(!ctx)return;
      ctx.fillStyle='#173b59';ctx.font='bold 36px system-ui, sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(this.data,128,32,244);
      this.tex=new T.CanvasTexture(c);this.geom=new T.PlaneGeometry(1.6,.4);
      this.mat=new T.MeshBasicMaterial({map:this.tex,transparent:true,depthWrite:false,side:T.DoubleSide});
      this.el.setObject3D('mesh',new T.Mesh(this.geom,this.mat));
    },
    remove(){this.el.removeObject3D('mesh');this.tex?.dispose();this.geom?.dispose();this.mat?.dispose();}
  });
}

const data=[['Lit','#ffc44d','You can try something new one little step at a time.'],['Bubbles','#7bd9e8','Check your bubble! Ask before touching someone. You can say no.'],['Breathe','#f7f9ff','Breathe in the light, blow out the storm.'],['Coiny','#ffbc42','Save a little, share when you choose, and ask a grown-up for help.'],['Sprout','#77d68c','Small things grow with time and care. Kind—never a doormat.']];
const $=s=>document.getElementById(s),seen=new Set();let timers=[];
function visit(i){seen.add(i);$('message').textContent=data[i][0]+': '+data[i][2];$('star').textContent='Friends visited: '+seen.size+' of 5'+(seen.size===5?' · You found everyone!':'')}
function add(tag,a){let e=document.createElement(tag);for(let [k,v] of Object.entries(a))e.setAttribute(k,v);$('islands').appendChild(e);return e}
data.forEach((d,i)=>{let b=document.createElement('button');b.textContent=d[0];b.onclick=()=>visit(i);$('friends').append(b);let x=(i-2)*2.2,z=-3-Math.abs(i-2)*.6;add('a-cylinder',{position:x+' -.2 '+z,radius:1,height:.5,color:'#78ca91'});add('a-cone',{position:x+' -.9 '+z,rotation:'180 0 0',radiusBottom:1,radiusTop:0,height:1.1,color:'#a98262'});let s=add('a-sphere',{class:'friend',position:x+' .95 '+z,radius:.57,color:d[1],animation:'property: position; to: '+x+' 1.15 '+z+'; dir: alternate; loop: true; dur: 1600; easing: easeInOutSine'});s.addEventListener('click',()=>visit(i));if(window.AFRAME)add('a-entity',{'glowville-label':d[0],position:x+' 1.8 '+z})});add('a-plane',{rotation:'-90 0 0',position:'0 -.6 2',width:14,height:12,color:'#9be1bd'});
function cancel(){timers.forEach(clearTimeout);timers=[];$('bubble').classList.remove('big');$('breathe').disabled=false}
$('breathe').onclick=()=>{cancel();$('breathe').disabled=true;let step=0;function tick(){if(step>=8){cancel();$('message').textContent='Nice work! Take normal breaths whenever you like.';return}let inhale=step<4;$('bubble').classList.toggle('big',inhale);$('message').textContent=(inhale?'Breathe in gently: ':'Breathe out gently: ')+(step%4+1);step++;timers.push(setTimeout(tick,1000))}tick()};$('again').onclick=()=>{cancel();seen.clear();$('star').textContent='Friends visited: 0 of 5';$('message').textContent='Meet the five friends!'};