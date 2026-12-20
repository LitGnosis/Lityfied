'use strict';
globalThis.ShadowRunnerSpatial = (() => {
  const vertex=`
    attribute vec3 position; attribute vec3 color;
    uniform mat4 projection; uniform mat4 view;
    varying vec3 tone; varying float depth;
    void main(){vec4 eye=view*vec4(position,1.0);gl_Position=projection*eye;tone=color;depth=-eye.z;}
  `;
  const fragment=`
    precision mediump float;
    varying vec3 tone; varying float depth;
    uniform vec3 fog;
    void main(){float dist=smoothstep(11.0,65.0,depth);gl_FragColor=vec4(mix(tone,fog,dist),1.0);}
  `;
  const lenses={
    grid:{sky:[.105,.073,.175],soil:[.089,.073,.145],rail:[.46,.35,.67],structure:[.29,.19,.43],light:[.96,.67,.35]},
    reservoir:{sky:[.066,.17,.209],soil:[.074,.147,.173],rail:[.33,.67,.73],structure:[.16,.38,.46],light:[.53,.95,.94]},
    garden:{sky:[.083,.18,.147],soil:[.101,.186,.139],rail:[.44,.67,.43],structure:[.22,.43,.29],light:[.97,.79,.43]},
    foundry:{sky:[.21,.10,.13],soil:[.22,.095,.11],rail:[.84,.46,.31],structure:[.45,.19,.20],light:[1,.55,.28]},
    dreamscape:{sky:[.13,.10,.28],soil:[.17,.14,.30],rail:[.76,.62,.96],structure:[.4,.31,.6],light:[.84,.69,1]},
    shattered:{sky:[.26,.12,.14],soil:[.24,.13,.16],rail:[.96,.55,.43],structure:[.52,.26,.29],light:[1,.72,.50]}
  };
  const unitCube=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
  const faces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]];
  const faceLight=[.57,.89,.65,.79,.38,1];
  const tri=(mesh,a,b,c,color,f=1)=>{for(const point of [a,b,c])mesh.push(point[0],point[1],point[2],color[0]*f,color[1]*f,color[2]*f);};
  const quad=(mesh,a,b,c,d,color,f)=>{tri(mesh,a,b,c,color,f);tri(mesh,a,c,d,color,f);};
  function cube(mesh,x,y,z,w,h,d,color){
    const p=unitCube.map(v=>[x+v[0]*w*.5,y+v[1]*h*.5,z+v[2]*d*.5]);
    faces.forEach(([a,b,c,e],i)=>quad(mesh,p[a],p[b],p[c],p[e],color,faceLight[i]));
  }
  function diamond(mesh,x,y,z,r,s,color){
    const top=[x,y+s,z], bottom=[x,y-s,z], rim=[[x-r,y,z],[x,y,z-r],[x+r,y,z],[x,y,z+r]];
    for(let i=0;i<4;i++){
      const a=rim[i],b=rim[(i+1)%4];
      tri(mesh,top,a,b,color,[.68,.81,1,.89][i]);tri(mesh,bottom,b,a,color,[.53,.69,.85,.72][i]);
    }
  }
  const xLane = lane => (lane-1)*2.75;
  const trackZ = (t,at) => 1.65-(at-t)*22;
  const trackColors = { block:[.74,.18,.48], jump:[.45,.98,.91], slide:[1,.58,.25], signal:[1,.79,.32], sweep:[.87,.34,.88] };
  const playerColors = {white:[.92,.88,1], purple:[.49,.29,.81], navy:[.20,.138,.39], cyan:[.62,.90,1], gold:[1,.77,.43]};
  const minus=(a,b)=>a.map((x,i)=>x-b[i]);
  const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const normalized=a=>{const n=Math.hypot(...a);return a.map(x=>x/n);};
  function lookAt(eye,target){
    const z=normalized(minus(eye,target)),x=normalized(cross([0,1,0],z)),y=cross(z,x);
    return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
  }
  function lens(aspect){
    const f=1/Math.tan(50*Math.PI/360),n=.14,F=120;
    return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(F+n)/(n-F),-1,0,0,2*F*n/(n-F),0]);
  }
  function world(district,light,rooftop){
    const m=[],y=rooftop?2.62:0;
    cube(m,0,-.18,-32,9.1,.32,86,light.soil);
    if(rooftop){
      cube(m,0,y-.18,-32,8.7,.28,86,light.structure);
      for(let j=0;j<12;j++){const z=-5.8*j;cube(m,-4.8,y*.45,z,.47,y,.56,light.rail);cube(m,4.8,y*.45,z,.47,y,.56,light.rail);}
    }
    for(const x of [-4.55,-1.375,1.375,4.55])cube(m,x,y+.02,-29,.085,.055,78,light.rail);
    if(district==='grid'){
      cube(m,-13,6.9,-31,.53,13.8,.55,light.rail);
      diamond(m,-13,14.3,-31,2.4,1.76,light.light);
      cube(m,-12.94,13.55,-30.92,3.72,.17,2.8,light.structure);
    }
    if(district==='reservoir'||district==='dreamscape')for(let i=0;i<29;i++){
      const x=((i*29)%47)-24,z=-10-(i*17)%69,y=5+(i*11)%14,r=i%5===0?.22:.09;
      diamond(m,x,y,z,r,r,light.light);
    }
    for(let i=0;i<13;i++){
      const z=-i*5.1-2;
      if(district==='foundry'){
        for(const side of [-1,1]){
          const x=side*(6.0+(i%3)*.45),h=4.2+(i%4)*.9;
          cube(m,x,h+2.2,z,2.0,4.3,1.85,light.structure);cube(m,x,h+2.7,z+.965,1.15,1.7,.12,light.light);
          cube(m,x,h+4.95,z,.17,2.15,.26,light.rail);
          diamond(m,x,h-.23,z,1.0,1.2,light.structure);
        }
      } else if(district==='garden'){
        for(const side of [-1,1]){
          const x=side*(6.3+(i%3)*.71);
          cube(m,x,.25,z,1.85,.52,1.54,light.structure);cube(m,x,1.76,z,.91,2.9,1.16,light.structure);
          cube(m,x,3.21,z,1.41,.42,1.46,light.rail);diamond(m,x,3.82,z,.58,.65,light.light);
          cube(m,x-side*.49,1.71,z+.60,.18,1.03,.10,light.light);
        }
      } else if(district==='reservoir'){
        cube(m,-8.7,-.15,z,7.6,.18,5.08,light.structure);cube(m,8.7,-.15,z,7.6,.18,5.08,light.structure);
        for(const side of [-1,1]){
          const x=side*5.18;
          cube(m,x,1.37,z,.45,2.85,.48,light.structure);cube(m,x,2.78,z,.65,.26,.68,light.light);
        }
      } else if(district==='dreamscape'||district==='shattered'){
        for(const side of [-1,1]){
          const x=side*(6.6+(i%5)*1.25),lift=district==='dreamscape'?3.1+(i%5)*1.1:.72+(i%4)*1.14;
          diamond(m,x,lift,z,1.7+(i%3)*.5,1.5+(i%4)*.7,light.structure);
          diamond(m,x-side*.91,lift+.81,z+.47,.49,.97,light.light);
        }
      } else {
        for(const side of [-1,1]){
          const x=side*(6.4+(i%5)*1.2),h=1.8+((i*11)%6)*.64;
          cube(m,x,h*.5,z,1.5,h,2.15,light.structure);
          cube(m,x-side*.45,h-.48,z+.8,.2,.22,.32,light.light);
        }
      }
    }
    return new Float32Array(m);
  }
  function frameMesh(){
    const data=new Float32Array(98304);let length=0;
    return {
      clear(){length=0;},
      push(x,y,z,r,g,b){data[length++]=x;data[length++]=y;data[length++]=z;data[length++]=r;data[length++]=g;data[length++]=b;},
      view(){return data.subarray(0,length);}
    };
  }
  function dynamic(state,m){
    const {time,rows,jump,sliding,shielded,lane,district,reduced,rooftop,chase,wallRun,guardianLook}=state;
    m.clear(); const x=xLane(lane)+(wallRun?(lane-1)*.46:0), lift=rooftop?2.62:0, py=jump*.029+lift+(wallRun?.55:0), p=lenses[district], hero=playerColors;
    for(let i=0;i<12;i++){
      const z=4.1-i*5.9+(reduced?0:(time*22)%5.9);
      if(z<=4.4)cube(m,0,lift+.008,z,8.75,.023,.062,p.rail);
    }
    const wobble=reduced?0:Math.sin(time*18)*.18;
    const squat=sliding?.49:1;
    cube(m,x-.27,.34*squat+py,1.67+wobble,.29,.68*squat,.35,hero.navy);
    cube(m,x+.27,.34*squat+py,1.67-wobble,.29,.68*squat,.35,hero.navy);
    cube(m,x,1.03*squat+py,1.72,.81,.79*squat,.57,hero.purple);
    cube(m,x-.56,.98*squat+py,1.71-wobble,.27,.67*squat,.31,hero.white);
    cube(m,x+.56,.98*squat+py,1.71+wobble,.27,.67*squat,.31,hero.white);
    diamond(m,x,1.65*squat+py,1.74,.44,.49*squat,hero.white);
    cube(m,x,1.62*squat+py,1.98,.56,.15,.12,guardianLook?hero.cyan:hero.navy);
    cube(m,x+.51,(1.15*squat+py),1.98,.22,.25,.23,hero.gold);
    if(shielded) for(let j=0;j<10;j++){
      const a=j*Math.PI/5;
      diamond(m,x+Math.cos(a)*1.11,1+py+Math.sin(a)*1.05,1.84,.10,.19,hero.cyan);
    }
    if(chase>.2){
      const z=7.1-chase*4.5;
      diamond(m,x*.45,lift+.78,z,.73,.85,[.84,.14,.32]);
      cube(m,x*.45,lift+.92,z+.45,.58,.16,.23,[1,.51,.55]);
    }
    for(const row of rows){
      if(row.resolved||row.at-time>2.45)continue;
      const z=trackZ(time,row.at);
      for(let lane=0;lane<3;lane++){
        const tile=row.tiles[lane];if(tile==='.')continue;
        let bx=xLane(lane);
        if(tile==='W'){cube(m,bx+(lane-1)*.60,lift+.91,z,.25,1.92,1.54,trackColors.sweep);cube(m,bx+(lane-1)*.44,lift+.32,z,1.4,.25,.39,trackColors.sweep);continue;}
        if(tile==='G'){cube(m,bx,lift+.034,z,2.55,.047,.94,[.031,.016,.042]);cube(m,bx,lift+.072,z+.44,2.58,.052,.072,trackColors.slide);continue;}
        if(tile==='P'&&row.platform){
          const a=row.platform,t=Math.max(0,Math.min(1,(2.35+time-row.at)/(2.35-a.lock)));
          const n=reduced?a.to:a.from+(a.to-a.from)*t;
          cube(m,xLane(n),lift+.07,z,2.38,.23,.91,trackColors.jump);
          cube(m,bx,lift+.03,z+.57,2.18,.035,.11,[.84,1,.98]);continue;
        }
        if(tile==='S'){diamond(m,bx,lift+1.0+(reduced?0:Math.sin(time*5+lane)*.18),z,.34,.49,row.pickup?[.83,.54,1]:trackColors.signal);continue;}
        if(tile==='J'){
          cube(m,bx,lift+.39,z,2.34,.22,.24,trackColors.jump);for(const d of [-.96,.96])cube(m,bx+d,lift+.20,z,.13,.4,.18,trackColors.jump);continue;
        }
        if(tile==='D'){
          cube(m,bx,lift+1.32,z,2.16,.38,.29,trackColors.slide);for(const d of [-1.11,1.11])cube(m,bx+d,lift+.77,z,.14,1.56,.30,trackColors.slide);continue;
        }
        if(tile==='M'&&row.drifter){
          const {from,to,lock}=row.drifter;
          const into=Math.max(0,Math.min(1,(2.35+time-row.at)/(2.35-lock))), ease=into*into*(3-2*into);
          bx=xLane(reduced?to:from+(to-from)*ease);
          cube(m,xLane(to),lift+.026,z,1.95,.045,.28,trackColors.sweep);
          diamond(m,bx,lift+1.05,z,.92,.86,trackColors.sweep);
          cube(m,bx,lift+1.07,z+.46,.65,.25,.83,hero.white);continue;
        }
        cube(m,bx,lift+.92,z,2.0,1.84,.72,trackColors.block);
        cube(m,bx,lift+1.31,z+.38,1.73,.11,.07,[.99,.60,.76]);
      }
    }
    return m.view();
  }
  function create(canvas,onLost){
    const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true,premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'low-power',failIfMajorPerformanceCaveat:false});
    if(!gl)return null;
    const shader=(type,source)=>{
      const item=gl.createShader(type);gl.shaderSource(item,source);gl.compileShader(item);
      if(!gl.getShaderParameter(item,gl.COMPILE_STATUS)){gl.deleteShader(item);throw new Error('Renderer shaders unavailable');}
      return item;
    };
    const vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment),program=gl.createProgram();
    gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
    gl.deleteShader(vs);gl.deleteShader(fs);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);throw new Error('Renderer program unavailable');}
    const back=gl.createBuffer(),moving=gl.createBuffer(),pos=gl.getAttribLocation(program,'position'),color=gl.getAttribLocation(program,'color');
    const fog=gl.getUniformLocation(program,'fog'),projection=gl.getUniformLocation(program,'projection'),view=gl.getUniformLocation(program,'view');
    const camera=lookAt([0,5.55,10.9],[0,.75,-7.7]), rooftopCamera=lookAt([0,8.17,10.9],[0,3.37,-7.7]);let prevDistrict='',staticCount=0,width=0,height=0,lost=false,measured=0;
    const frameData=frameMesh();
    const observe=typeof ResizeObserver==='function' ? new ResizeObserver(entries=>{
      const w=entries[0]?.contentRect.width;if(w>0)measured=w;
    }):null;
    observe?.observe(canvas);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;observe?.disconnect();onLost();});
    canvas.addEventListener('webglcontextrestored',()=>{lost=true;onLost();});
    const send=(buffer,count)=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(color,3,gl.FLOAT,false,24,12);
      gl.drawArrays(gl.TRIANGLES,0,count);
    };
    return {
      render(state){
        if(lost||gl.isContextLost())return false;
        const scale=Math.min(1.35,globalThis.devicePixelRatio||1);
        const w=Math.max(300,Math.min(680,Math.round((measured||canvas.clientWidth)*scale))), h=Math.round(w*410/480);
        gl.useProgram(program);
        if(w!==width||h!==height){
          canvas.width=width=w;canvas.height=height=h;gl.viewport(0,0,w,h);gl.uniformMatrix4fv(projection,false,lens(w/h));
        }
        const light=lenses[state.district];
        const districtKey=state.district+(state.rooftop?'/roof':'/street');
        if(prevDistrict!==districtKey){
          prevDistrict=districtKey;const geometry=world(state.district,light,state.rooftop);staticCount=geometry.length/6;
          gl.bindBuffer(gl.ARRAY_BUFFER,back);gl.bufferData(gl.ARRAY_BUFFER,geometry,gl.STATIC_DRAW);
        }
        gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
        gl.clearColor(...light.sky,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(color);
        gl.uniform3fv(fog,light.sky);gl.uniformMatrix4fv(view,false,state.rooftop?rooftopCamera:camera);
        send(back,staticCount);
        const frame=dynamic(state,frameData);
        gl.bindBuffer(gl.ARRAY_BUFFER,moving);gl.bufferData(gl.ARRAY_BUFFER,frame,gl.DYNAMIC_DRAW);
        send(moving,frame.length/6);
        return true;
      }
    };
  }
  return Object.freeze({create});
})();
