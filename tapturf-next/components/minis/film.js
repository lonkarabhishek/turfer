/**
 * TapTurf Minis: cartoon cricket, drawn on a 2D canvas at any time t. The site owner's own design (25 Dec 2026,
 * "TapTurf-Minis.html"): a cricket ball in a team cap, two shoes, two mitts and a handful of expressions; its
 * drawing code is kept as it was. `miniFilm` is the file's six, unchanged in look and timing; `miniStudio` gives the
 * same drawing a story for every kind of ball (lib/minis/story.ts builds a whole match from the scorecard).
 *
 * Fonts (public/minis/, SIL Open Font License, FONT-LICENSES.txt): Sans is Montserrat Bold, Bold is Poppins Bold
 * Italic, Narrow and Sport are Barlow Condensed Bold and Bold Italic. They must be loaded before drawing.
 */
/* eslint-disable */
'use strict';

function studio(ctx,makeCanvas,first){
 let match=first;
 const W=720,H=1280,pi=Math.PI,tau=pi*2,cos=Math.cos,sin=Math.sin;
 const ink='#081837',lime='#d3ff48',paper='#fffbea',ice='#d6fcff';
 const blue={c1:'#76edff',c2:'#2e9cfb',c3:'#1460eb',c4:'#123aaf',c5:'#171e70',cap:'#2053dc',logo:match.home[0],accent:'#e6fd68'};
 const red={c1:'#ffe282',c2:'#ff9738',c3:'#fe5723',c4:'#ca301c',c5:'#851431',cap:'#dc3219',logo:match.away[0],accent:'#ffef94'};
 // The batting side and the bowling side, by team colour: the six as drawn has blue batting.
 let BAT=blue,BOWL=red;
 let c=ctx,t=0;
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),mix=(a,b,x)=>a+x*(b-a),u=(a,b)=>clamp((t-a)/(b-a)), S=x=>x*x*(3-2*x),s=(a,b)=>S(u(a,b)),out=x=>1-(1-x)**3;
 function pop(a,d=.42){let q=u(a,a+d);return q==1?1:Math.max(0,1-Math.exp(-5.1*q)*cos(q*8.4))}
 function seeded(n){return ()=>((n=Math.imul(1664525,n)+1013904223|0)>>>0)/4294967296}
 const save=()=>c.save(),end=()=>c.restore(),tr=(x,y)=>c.translate(x,y),rt=a=>c.rotate(a),sz=(x,y=x)=>c.scale(x,y);
 function frame(x,y,k=1,a=0){save();tr(x,y);rt(a);sz(k)}
 function alpha(a){c.globalAlpha*=clamp(a)}
 function fill(f,b='',w=1,p){if(f){c.fillStyle=f;p?c.fill(p):c.fill()}if(b){c.strokeStyle=b;c.lineWidth=w;p?c.stroke(p):c.stroke()}}
 function path(d,f,b,w){fill(f,b,w,new Path2D(d))}
 function oval(x,y,rx,ry,f,b,w){c.beginPath();c.ellipse(x,y,Math.abs(rx),Math.abs(ry),0,0,tau);fill(f,b,w)}
 function dot(x,y,r,f,b,w){oval(x,y,r,r,f,b,w)}
 function box(x,y,w,h,f){c.fillStyle=f;c.fillRect(x,y,w,h)}
 function rr(x,y,w,h,r,f,b,z){r=Math.min(w/2,h/2,r);c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();fill(f,b,z)}
 function line(x,y,X,Y,f,w){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);fill(null,f,w)}
 function poly(arr,f,b,w){c.beginPath();c.moveTo(arr[0],arr[1]);for(let i=2;i<arr.length;i+=2)c.lineTo(arr[i],arr[i+1]);c.closePath();fill(f,b,w)}
 function grad(g,stops){stops.forEach((q,i)=>typeof q==='string'?g.addColorStop(i/(stops.length-1),q):g.addColorStop(...q));return g}
 function v(y,Y,...cl){return grad(c.createLinearGradient(0,y,0,Y),cl)}
 function h(x,X,...cl){return grad(c.createLinearGradient(x,0,X,0),cl)}
 function rad(x,y,r,...cl){return grad(c.createRadialGradient(x,y,0,x,y,r),cl)}
 function glow(x,y,r,col){dot(x,y,r,rad(x,y,r,col,col.slice(0,7)+'00'))}
 function text(str,x,y,size,color,face='Sans',align='center',width=1e4,border=null,lw=3){
   c.font='700 '+size+'px '+face+', sans-serif';c.textAlign=align;c.textBaseline='alphabetic';
   if(border){c.strokeStyle=border;c.lineWidth=lw;c.strokeText(str,x,y,width)}
   c.fillStyle=color;c.fillText(str,x,y,width)
 }
 function star(x,y,r,col,a=0){frame(x,y,r,a);path('M0 -1 Q.1 -.1 .83 0 Q.12 .1 0 1 Q-.1 .1 -.83 0 Q-.1 -.1 0 -1',col);end()}
 function shadow(x,y,rx,a=1){save();tr(x,y);sz(rx,rx*.205);alpha(a);dot(0,0,1,rad(0,0,1,'#08223ac9','#08223a77','#08223a00'));end()}
 function setup(){c.lineCap='round';c.lineJoin='round'}
 function scenery(wide){
   let rand=seeded(2981);
   box(0,0,W,H,v(0,825,'#091339','#18346a','#635390','#f49588'));
   for(let i=0;i<82;i++)dot(rand()*W,rand()*435,rand()*1.55+.5,'#deffff9a');
   glow(360,402,430,'#8090fe6e');
   // Hills and the Nashik skyline
   for(let z=0;z<2;z++){
     let f=z?'#1b2958':'#3b3a71',x=-50;
     while(x<W){let wd=36+rand()*77,y=(wide?330:458)+rand()*119+z*57;
       box(x,y,wd,380,f);box(x+wd*.15,y-14,wd*.35,16,f);
       if(rand()<.35){box(x+wd*.65,y-22,14,24,f);oval(x+wd*.65+7,y-22,7,2,f)}
       for(let j=0;j<wd-15;j+=15)for(let i=0;i<9;i++)if(rand()<.48){
         let a=x+9+j,b=y+11+i*19;rr(a,b,7,9,1,rand()<.7?'#ffd797ab':'#7dd9fbae');if(rand()<.27)glow(a+3,b,18,'#ffab4759')
       }x+=wd+rand()*6
     }
   }
   let base=wide?511:776;
   for(let side of [-1,1]){
     let x=360+side*296,y=wide?234:384;
     frame(x,y,1,side*.15);
     rr(-8,0,16,500,6,'#111d43');rr(-69,-32,138,68,12,'#152c54','#56639e',3);
     glow(0,0,217,'#91edff80');glow(0,0,115,'#c4faffc9');
     for(let j=-2;j<=2;j++)for(let k of [-1,1]){
       rr(j*25-10,k*14-10,20,20,5,'#fffef1');glow(j*25,k*14,31,'#e2ffffb0')}
     end();poly([x-50,y,x+50,y,360+side*520,base,360-side*90,base],v(y,base,'#bcecff29','#bae9ff00'))
   }
   // Net behind the action
   for(let j=0;j<W;j+=26)line(j,base-337,j,base,'#a4ccff25',1.2);
   for(let j=0;j<14;j++)line(0,base-337+j*26,W,base-337+j*26,'#a4ccff23',1.2);
   for(let x of [12,184,536,708])line(x,base,x,base-340,'#151f4777',6);
   line(0,base-337,W,base-337,'#8bbbe453',2);
   box(0,base-104,W,100,v(base-106,base,'#27275f','#16224c','#111e3d'));
   for(let row=0;row<3;row++)for(let i=0;i<28;i++){
      let x=i*27+rand()*11-14,y=base-107+row*26-rand()*10;
      let f=['#fd7752','#ffd877','#71e7e1','#4571d4','#f5c6b3','#9b93ff','#68a2ff'][Math.floor(rand()*7)];
      rr(x-10,y,20,29,8,f);dot(x,y,10,'#19234a');oval(x,y-2,9,8,f);
      if(rand()>.55)line(x-9,y-2,x+6,y-2,'#141c43',3);
      if(rand()<.24)line(x-8,y+13,x-14,y-9,f,4)
   }
   box(0,base-51,W,51,'#0d1e40');line(0,base-51,W,base-51,'#3ed4b5',3);
   for(let j=0;j<5;j++){frame(88+j*185,base-17,1);c.transform(1,0,-.16,1,0,0);text('TapTurf',0,0,24,j%2?'#d3ff48':'#d6fdf9','Bold');end()}
   box(0,base,W,H-base,v(base,1280,'#69de9c','#18a983','#087073'));
   for(let j=0;j<7;j++){let x=j*175-200;poly([x,base,x+82,base,360+(x+82-360)*2.3,1280,360+(x-360)*2.3,1280],'#0423450b')}
   for(let j=0;j<3000;j++){let x=rand()*W,y=mix(base,1280,rand());box(x,y,1+rand()*6,1+rand()*2,rand()<.5?'#ceffbd28':'#04365116')}
   line(0,base+6,W,base+6,'#ffffdfb8',4)
   if(wide){
     poly([242,560,478,560,688,1310,32,1310],v(560,1280,'#f4d186','#edb162','#c87745'),'#17655d80',3);
     for(let d of [0,1]){let y=d?1026:644,w=d?242:135;line(360-w,y,360+w,y,paper,d?7:4);for(let k of [-1,1])line(360+k*w,y,360+k*(w+(d?18:-10)),y+(d?65:-36),paper,d?6:4)}
   }else{
     poly([-70,927,790,839,790,1168,-70,1301],v(890,1268,'#fdcf88','#e5a15b','#c56f41'));
     for(let i=0;i<780;i++){
       let a=rand()*W,b=rand();box(a,932-a*.119+b*276,2+6*rand(),1+3*rand(),rand()<.7?'#84454421':'#fffbe544')
     }
     line(0,946,W,863,'#fff9cd75',4);line(161,1221,278,910,'#fffbe2',10);
     line(531,1166,640,873,'#fffbe2',10);
   }
   box(0,0,W,H,v(0,1280,[0,'#040a25ad'],[.17,'#080e3500'],[.71,'#09203100'],[1,'#001029a8']))
 }
 function stumps(x,y,k){
   frame(x,y,k);
   for(let a of [-31,0,31]){
     rr(a-7,-185,14,189,5,h(a-7,a+7,'#ac5926','#fff294','#ffc351','#a95127'),ink,2.8);
     for(let q of [-174,-163,-40])box(a-6,q,12,5,'#005b75')
   }
   for(let a of [-16,16])rr(a-19,-192,38,10,4,'#fff5be',ink,2.4);end()
 }
 function mitten(x,y,k=1,a=0,flip=1){
   frame(x,y,k,a);sz(flip,1);
   rr(-18,9,35,22,7,'#c4d4ea',ink,3);
   path('M-18 11 C-30 0 -27 -19 -16 -22 Q-10 -28 -4 -23 Q4 -30 10 -23 C21 -24 23 -15 19 -4 C26 -13 35 -2 27 8 Q20 24 3 21 Q-12 20 -18 11Z',v(-24,23,'#ffffff','#f4f8ff','#9aadcf'),ink,3.4);
   path('M-10 -21 L-11 -13 M2 -22 L1 -13 M18 -4 Q13 -3 12 3',null,'#91a8d1',2.4);
   line(-11,22,11,23,'#5f7cab',2.7);end()
 }
 function boot(x,y,p,side,a=0){
   frame(x,y,1,a);sz(side,1);
   path('M-31 8 L-29 -1 Q-28 -20 -10 -21 L8 -18 C16 -9 40 -14 40 6 Q42 17 29 18 L-22 18 Q-33 18 -31 8Z',v(-20,21,p.c2,p.c4,ink),ink,4);
   rr(-31,5,72,15,7,paper,ink,3.5);line(-29,12,35,12,'#9fbad4',2);
   line(-3,-15,-6,-7,paper,4);line(7,-13,4,-6,paper,4);end()
 }
 function cap(p,delta=0,tilt=0,off=0,back=false){
   frame(off,-delta,1,tilt);
   path('M-98 -42 Q-101 -123 -11 -128 Q73 -132 95 -54 L91 -35 Q5 -56 -98 -42Z',rad(-33,-120,145,p.c1,p.cap,p.c5),ink,4);
   path('M-82 -70 Q-69 -110 -23 -117',null,'#ffffff52',4);
   for(let k of [-1,1]){save();sz(k,1);path('M-10 -125 Q42 -121 53 -53',null,'#081a4f4f',2);end()}
   oval(-8,-127,12,6,p.c2,ink,3);
   if(!back){
     frame(3,-87,1,-.03);
     path('M-22 -11 L0 -17 L22 -11 L18 8 Q11 20 0 21 Q-18 13 -22 -11Z',p.accent,ink,2.5);
     text(p.logo,0,11,28,ink,'Bold');end();
     path('M-99 -45 C-74 -63 46 -74 91 -53 Q118 -45 109 -32 Q98 -23 72 -26 Q-4 -40 -82 -32 Q-100 -30 -99 -45Z',p.c5,ink,4);
     path('M-96 -44 C-52 -71 91 -69 109 -42 Q113 -33 94 -32 Q-6 -48 -87 -38Z',h(-93,107,p.c3,p.c2,p.c3),ink,2);
     path('M-90 -44 Q-10 -62 79 -45',null,'#ffffff80',2.7);
   }else{rr(-23,-77,46,18,7,ink);for(let i=-2;i<=2;i++)dot(i*7,-68,2,p.c2)}
   end()
 }
 function ball(x,y,r,a=0){
   frame(x,y,r/20,a);
   dot(0,0,20,rad(-9,-13,33,'#ffffcb','#ffff4c','#deeb1e','#8abe09'),ink,1.8);
   path('M-16 -10 C0 -17 0 18 16 10',null,'#fffdda',2.5);
   oval(-9,-11,5,3,'#ffffffc9');end()
 }
 function bat(x,y,k,a,held=true){
   frame(x,y,k,a);
   rr(-8,-23,16,115,7,'#19274b',ink,3);
   for(let i=0;i<9;i++)line(-7,-15+i*9,7,-11+i*9,'#7894af',2);
   path('M-8 55 L-24 69 L-25 214 Q-25 225 -15 226 L14 226 Q26 225 26 212 L23 69 L8 55Z',h(-23,27,'#ad5e29','#ffcb74','#ffe8a6','#ffe399','#ba682a'),ink,4);
   for(let i=0;i<5;i++)line(-17+i*8,81,-18+i*8,213,'#a2612c44',1.5);
   poly([-22,80,21,80,21,124,-22,138],ink);poly([-22,135,21,120,21,129,-22,144],lime);
   poly([-12,97,10,97,5,105,1,105,-4,119,-11,119,-6,105,-15,105],paper);
   line(-20,203,22,203,'#c8873c99',3);
   if(held){mitten(-2,1,.72,1.5);mitten(2,31,.75,-1.53,-1)}end()
 }
 function specs(d){
   save();tr(0,-320*(1-d));rt(-.055*d);
   for(let side of [-1,1]){
      save();sz(side,1);
      path('M4 -22 Q36 -26 70 -22 L67 -9 Q62 18 37 18 Q10 19 4 -22Z',v(-22,17,'#143054','#070b25'),ink,5);
      for(let x of [27,40])line(x+10,-17,x-6,8,'#b9f4ffb8',4);
      line(0,-13,7,-13,ink,7);end()
   }end()
 }
 // All players share one body. Expressions and accessories carry the performance.
 function mini(x,y,k,p,o={}){
   const {lean=0,squash=0,look=0,up=0,hop=0,blink=0,face='focus',rear=false,walk=0,cheer=0,capY=0,capA=0,capX=0,glasses=0}=o;
   shadow(x,y+1,151*k,clamp(.98-hop/240,.2,1));
   frame(x,y-hop*k,k);rt(lean*.35);
   for(const side of [-1,1])boot(side*46+walk*side*18,-16-Math.max(-walk*side*20,0)-Math.min(hop*.1,8),p,side,.06*side+walk*.3+hop*.002*side);
   tr(0,-114+90*squash);rt(lean*.65);sz(1+squash*.62,1-squash);
   dot(0,0,103,rad(-33,-54,168,p.c1,p.c2,p.c3,p.c4,p.c5),ink,4);
   // Double-stitched leather seams
   for(const q of [-1,1]){
     save();sz(q,1);let d='M54 -85 C99 -27 90 49 43 91';
     path(d,null,p.c5+'ad',7);path(d,null,p.c2,2.8);
     for(let i=0;i<14;i++){
       let v=i/13,b=-62+142*v,a=81.5-.00384*(b-1)**2;
       line(a-5,b-1.3,a+4,b+1.4,paper+'da',2.8)
     }
     path('M88 -41 Q107 6 82 48',null,'#ffffff54',3.4);end()
   }
   path('M-75 55 Q-9 118 65 60 Q-3 137 -75 55Z','#07163b23');
   if(rear){
     text(match.bowler.trim().split(/\s+/).pop().toUpperCase(),0,-1,26,paper,'Narrow','center',142);text(match.number,0,62,68,paper,'Narrow','center',126);
   }else{
     save();tr(look*13,up*-8+6);
     const happy=face==='joy'||face==='smirk',shock=face==='shock',sad=face==='oops',win=face==='win';
     for(let side of [-1,1]){
       let blinked=blink>.82 || (o.wink&&side===1);
       let b=33*side;
       oval(50*side,24,14,7,p===blue?'#fe99a6a6':'#e53d37b3');
       if(face==='joy'||blinked){frame(b,6,1);path('M-13 3 Q0 -15 13 3',null,ink,7);end()}
       else{
         let size=shock?1.22:1;
         oval(b,3,18*size,23*size,'#fffef9',ink,3.3);
         let a=b+look*6,y=4-up*8;
         oval(a,y,shock?6:11,shock?8:16,ink);
         dot(a-3.3,y-6,shock?2:4,'#fff');
         if(!shock)dot(a+4,y+5,1.8,'#80cefd')
       }
       if(!(happy||win)){
         frame(b,-22+(shock?-11:0),1,side*(sad?.36:shock?-.03:-.38));line(-15,0,16,0,ink,7);end()}
     }
     if(shock)oval(0,42,12,15,'#3a1731',ink,3)
     else if(face==='joy'||win){
       path('M-25 35 Q-1 41 25 34 C20 72 -20 73 -25 35Z','#591939',ink,4);
       path('M-14 55 Q0 43 14 55 Q2 65 -14 55Z','#ff8389');
       path('M-21 37 Q-1 41 21 36 L18 42 Q0 46 -19 42Z',paper)
     }else if(sad)path('M-11 46 Q0 39 11 46',null,ink,5.5);
     else path('M-12 40 Q3 48 17 34',null,ink,5);
     if(o.stache)path('M-1 27 C-23 10 -20 44 -42 27 Q-34 56 0 37 Q34 56 42 27 C20 44 23 10 -1 27Z',ink);
     if(glasses>0)specs(glasses);
     end();
   }
   if(!o.noCap)cap(p,capY,capA,capX,rear);
   if(!o.custom){for(let side of [-1,1])mitten(side*(109+4*cheer),44-cheer*116,.84,side*(.46+cheer*.49),side)}
   if(o.hand)o.hand();
   end()
 }
 const grounds=[];
 for(const wide of [false,true]){
   const layer=makeCanvas(W,H);c=layer.getContext('2d');setup();scenery(wide);grounds.push(layer)
 }
 c=ctx;setup();
 function bg(wide=false){c.drawImage(grounds[+wide],0,0,W,H)}
 function camera(x,y,zoom=1,a=0){save();tr(360,640);rt(a);sz(zoom);tr(-x,-y)}
 function zoom(rate){camera(360,640,rate)}
 function headline(label,sub,accent,start){
   let move=s(start+.02,start+.28);
   frame(360,253-(1-move)*23,1,-.049);
   text(label.toUpperCase(),0,10,106,ink,'Sport','center',604,ink,14);
   text(label.toUpperCase(),0,0,106,paper,'Sport','center',604,ink,7);
   frame(0,57,1);c.transform(1,0,-.16,1,0,0);
   rr(-158,-24,316,43,7,accent,ink,4);text(sub,0,6,21,ink,'Sans','center',294);end();
   star(-246,53,17+4*sin(t*8),accent,.35);star(245,51,12+6*sin(t*9),paper,-.35);end()
 }
 function hdr(){
   box(0,0,720,122,v(0,122,'#0207218a','#03062700'));
   frame(33,40,1);text('TapTurf',0,36,38,paper,'Bold','left');frame(161,0,1);c.transform(1,0,-.18,1,0,0);
   rr(0,4,98,36,7,lime);text('MINIS',49,32,29,ink,'Narrow');end();end();
   text(match.top,687,55,19,paper,'Sans','right',321);text(match.id,687,81,18,lime,'Sans','right')
 }
 function bug(){
   let at=match.tagAt??6.27,six=t>=at,boost=1+.08*sin(pi*u(at,at+.32));
   frame(360,1158,boost);
   rr(-323,-50,646,109,25,'#071429','#8fbad752',2);
   rr(-311,-39,130,87,17,BAT===blue?v(-40,52,'#308cff','#1640cc'):v(-40,52,'#ff8a3d','#d0331b'));text(match.club,-246,19,40,paper,'Sport','center',106);
   text(six?match.after.score:match.before.score,-159,23,54,paper,'Narrow','left',99);text((six?match.after.over:match.before.over)+' ov',-50,17,25,'#aec5df','Sans','left',98);
   line(59,-24,59,32,'#2a455f',2);
   text(match.batter,82,-3,26,paper,'Sans','left',222);
   text(six?match.after.batting:match.before.batting,82,33,29,lime,'Sans','left',129);
   if(six&&(match.tag??'SIX')){let tg=match.tag??'SIX',out=tg==='OUT';rr(220,7,81,31,7,out?'#ff5a5a':lime);text(tg,260,32,tg.length>3?20:26,out?paper:ink,'Sport')}
   end();
   // The chase (the site owner, 26 Dec 2026: "add for the second innings how many runs to win"): from the scorecard,
   // before the ball and then after it, gone once it is won.
   let need=match.chase?(six?match.chase.after:match.chase.before):null;
   if(need&&need.runs>0){
     frame(360,1078,1,-.02);rr(-170,-21,340,42,12,'#ffd24a',ink,3);
     text('NEED '+need.runs+' OFF '+need.balls+(need.balls===1?' BALL':' BALLS'),0,10,25,ink,'Sport','center',320);end()
   }
   foot('ANIMATED REPLAY')
 }
 // The very bottom line: the match type where the scorecard has one (his "add the match type at the very bottom").
 function foot(rest){text([match.kindLine,rest].filter(Boolean).join('   /   '),360,1252,17,'#ecf8ffdc','Sans','center',600)}
 function burst(x,y,q,r=180){
   if(q<=0||q>=1)return;
   let rand=seeded(7312);frame(x,y);alpha(1-q*q);
   for(let i=0;i<18;i++){save();rt(i*tau/18+q*.07);let z=(r*(.42+rand()*.62))*out(q);
     poly([-7,z*.82,0,z*1.32,8,z*.82,0,z*.38],i%2?lime:paper);end()}
   star(0,0,(1-q)*r,paper,.15);end()
 }
 function actionLines(x,y,amt){
   if(amt<=0)return;frame(x,y);alpha(amt);
   for(let j=0;j<38;j++){save();rt(j*tau/38);let d=237+119*sin(8*j+t*4)**2;
     poly([-4,920,0,d,8,896],j%2?'#bdffeb9f':'#ffffff75');end()}
   end()
 }
 function transition(at){
   if(Math.abs(t-at)>.115)return;
   let x=mix(-400,1180,u(at-.115,at+.115));
   frame(x,640,1,.18);box(-158,-800,316,1600,ink);box(-126,-800,225,1600,lime);
   box(127,-800,17,1600,paper);end()
 }
 function batterIntro(){
   let k=u(0,1.84),lift=sin(t*4),wink=t>.7&&t<.97;
   camera(360,640+16*k,1+.115*k);
   bg();stumps(583,981,1.28);
   let tap=sin(pi*clamp((t-.19)/.39))**2+sin(pi*clamp((t-1.04)/.36))**2;
   mini(370,989,1.88,BAT,{look:-.45+.55*s(.36,.64)-.94*s(1.05,1.54),wink,lean:-.04+.04*lift,squash:.02*lift+.04*tap,capA:-.045-.095*+wink,custom:true,hand(){
     bat(-95,5+tap*12,.516,.61-.31*tap)
   }});
   if(wink)star(502,733,22*sin(pi*u(.7,.97)),lime,.34);end();
   headline(match.batter,match.home+'   /   BATTING',lime,-.12)
 }
 function bowlerIntro(){
   let a=u(1.84,3.33),q=u(2.04,2.87),height=q*(1-q)*495;
   camera(360,640,1+.09*a);
   bg();let flex=sin(a*tau*1.5),duck=s(2.69,2.88)-s(2.92,3.12);
   mini(305,991,1.86,BOWL,{look:.85-.76*s(2.75,3.13),up:height/140,stache:true,squash:duck*.11+.028*flex,lean:-.05*flex,capA:.065,custom:true,hand(){
     mitten(-107,25,.89,-.54,-1);mitten(117,12+5*flex,.96,1.09,-1);
     ball(131,-22-height+flex*4,20,q*9.5)
   }});end();headline(match.bowler,match.away+'   /   BOWLING','#ffb958',1.84)
 }
 function pitch(){
   let a=u(3.33,4.34),step=sin(pi*u(3.4,3.98)),wind=s(3.5,3.93),released=t>=3.94;
   camera(360,646-22*a,1.03+.13*a);
   bg(true);stumps(399,620,.78);
   mini(553,582,.43,BOWL,{look:-.7,squash:.18});
   mini(352,652,.795,BAT,{look:-.4,lean:-.07,custom:true,hand(){bat(-89,3,.55,.25+1.1*s(3.86,4.26))}});
   for(let z of [-1,1])mini(360+290*z,752,.59,BOWL,{look:-z,squash:.14+.04*sin(t*9+z)});
   let arm=1.32+wind*3.47+2.45*s(3.94,4.25),handX=128*cos(arm),handY=130*sin(arm),hop=60*step,xx=520-65*a,yy=1062-86*a;
   mini(xx,yy,1.15,BOWL,{rear:true,walk:sin(a*11),hop,squash:.08*cos(a*7),custom:true,hand(){
     mitten(112,40-54*step,.88,.6);
     mitten(handX,handY,.95,arm+pi/2,-1);
     if(!released)ball(handX-8,handY-22,18,arm)
   }});
   if(released){
     let g=u(3.94,4.38);
     let x=mix(484,290,g),y=mix(680,735,g)-122*4*g*(1-g);
     shadow(x,mix(987,733,g),35,.35);ball(x,y,23-8*g,13*g)
   }
   end();
   frame(360,188,1,-.04);
   rr(-117,-38,234,67,12,ink,'#9abbf3',2);text('BALL  '+(match.ball??match.after.over),0,15,46,lime,'Sport');end()
 }
 function strike(){
   let before=s(4.38,4.78),follow=out(u(4.86,5.16)),shock=u(4.78,5.25);
   let z=1+.075*s(4.34,4.8)+.051*sin(pi*u(4.8,5.11));
   camera(360+8*(1-shock)*sin(54*shock)*+(t>=4.78),640,z,-.023*follow);
   bg();stumps(621,977,1.19);
   actionLines(186,839,.72*sin(pi*shock));
   let k=1.54,handX=-87+(-8)*before,handY=7-34*follow;
   let a=-.98+1.52*s(4.54,4.78)+2.39*follow;
   mini(433,980,k,BAT,{look:-.94,up:follow,squash:.12*(1-before)-.035*follow,lean:.19*(1-before)-.2*follow,capA:-.035,custom:true,hand(){
     bat(handX,handY,.66,a)
   }});
   // Strike point in the same coordinate frame as the blade.
   let impactX=433+k*(-95-.66*176*sin(.54)),impactY=980+k*(-107+.66*176*cos(.54));
   let v0=u(4.34,4.51),v1=u(4.51,4.78),v2=u(4.86,5.28);
   let bx=-28+98*v0+(impactX-70)*v1-460*v2,by=817+177*v0*v0+(impactY-994)*v1-54*v1*(1-v1)-831*v2+207*v2*v2;
   shadow(bx,1010,28,clamp((1040-Math.abs(by-1010)*3)/1700));
   if(v2>0){frame(bx,by);rt(-.55);path('M-16 0 L0 146 L20 0Z',v(0,146,'#eaff7ed4','#ffff8000'));end()}
   ball(bx,by,22+5*v2,t*22);burst(impactX,impactY,u(4.7667,5.1),160);
   end()
 }
 function flyby(){
   const q=u(5.2,6.17),g=u(5.53,6.12),p=s(5.4,5.64);
   camera(360,640,1+.08*q);
   bg();mini(330+q*36,977,1.77,BOWL,{stache:true,look:.79-1.5*q,up:p,face:t>5.42?'shock':'focus',squash:.12*p,cheer:.33*p,capY:g*408,capA:g*2.14,capX:-72*g});
   let x=795-948*q,y=521-1520*q+1694*q*q,r=24+48*sin(q*pi);
   if(t<6.17){
     frame(x,y);rt(Math.atan2(-1520+3388*q,-948));glow(0,0,r*1.72,'#fff46c88');poly([-r*.3,-r*.75,-r*3.7,0,-r*.36,r*.78],h(-r*3.8,0,'#ffed4a00','#f8ff99ca'));ball(0,0,r,q*17);end()
   }
   if(q>.38){frame(549,651,1,-.25);alpha(s(5.49,5.6));for(let x of [-1,0,1]){save();rt(x*.39);line(5,-23,11,-66+16*Math.abs(x),paper,9);end()}end()}
   end()
 }
 function net(){
   bg(true);box(0,0,720,1280,'#09133952');
   const q=u(6.1,6.27),p=u(6.27,7.2),ballX=775-405*q-118*p,ballY=302+235*q+780*p*p-95*p;
   const d=Math.sin(p*pi*4.6)*Math.exp(-5*p);
   function node(i,j){let x=i*57-18,y=j*53-12,dist=Math.sqrt((x-370)**2+(y-537)**2),f=Math.exp(-dist*dist/72000),g=f*(d+.2*exp(-4*p));
     function exp(n){return Math.exp(n)}
     return [x+(x-370)*g*.52-79*d*f,y+(y-537)*g*.52+13*f*d]}
   for(let dir=0;dir<2;dir++){
     for(let i=-1;i<(dir?28:16);i++){c.beginPath();
       for(let j=-1;j<(dir?16:28);j++){let [x,y]=dir?node(j,i):node(i,j);if(j===-1)c.moveTo(x,y);else c.lineTo(x,y)}
       fill(null,'#c1fff980',3.8)
     }
   }
   burst(370,537,u(6.24,6.86),243);
   ball(ballX-d*65,ballY,45+18*p,t*16);
   if(t>=6.27){
     frame(360,309,pop(6.26),-.074);
     text('SIX!',0,45,173,ink,'Sport','center',535,ink,17);
     text('SIX!',0,32,173,lime,'Sport','center',535,ink,9);
     star(-166,-68,27,paper);star(166,-3,18,paper,.4);end()
   }
 }
 function capFall(){
   bg();let q=u(7.12,7.66),wave=u(7.66,8.45),fall=q*q;
   let bounce=sin(pi*wave*4)*Math.exp(-wave*5),mood=t>7.63;
   mini(360,1023,2.13,BOWL,{stache:true,face:mood?'oops':'shock',up:1,squash:.13*bounce+.027*sin(t*7),capY:408-473*fall+24*bounce,capX:65*(1-fall)+6*fall,capA:1.07-.86*fall+.13*bounce,cheer:.19+.34*s(7.96,8.24),lean:.04*sin(t*5)-.12*s(8.1,8.5)});
   if(t>7.68)for(let i of [-1,1]){let a=u(7.68,8.08);save();alpha(1-a);star(360+i*(212+54*a),683-a*65,42,paper,.2);end()}
   if(t>8){
     let k=pop(8,.32);frame(497,324,k,.072);
     path('M-94 -54 Q-94 -82 -56 -82 L55 -82 Q92 -82 92 -54 L92 -8 Q92 20 58 20 L-16 20 L-57 56 L-53 20 Q-94 20 -94 -8Z',paper,ink,6);
     for(let i=-1;i<=1;i++)dot(i*32,-30-5*sin(10*t-1.5*i),9,ink);end()
   }
 }
 function shower(phase){
   let rand=seeded(313);
   for(let i=0;i<164;i++){
     let a=rand()*tau,r=rand(),col=[paper,lime,'#ff737d','#50ddff','#ffbd36','#9d94ff'][~~(rand()*6)];
     let x=360+cos(a)*(130+420*r)*Math.min(1,phase*3)+24*sin(phase*2+i);
     let y=453+sin(a)*(95+420*r)*Math.min(1,phase*3)-Math.min(480,phase*590)+(phase*(150+rand()*180)+440)%1430-440;
     if(y<91||y>1110||(x>145&&x<575&&y>430&&y<980))continue;
     frame(x,y,1,a+phase*5);rr(-4,-8,5+4*sin(phase*6+i),17,1,col);end()
   }
 }
 function finish(){
   let g=u(8.8,13.2),q=t-8.8,k=s(9.2,9.61);
   camera(360,640,1+.04*g);bg();

   glow(360,610,549,'#70fcff64');
   function bounce(at,len){let p=u(at,at+len);return 4*p*(1-p)}
   for(let i of [-1,1]){
     let a=bounce(9.12+i*.16,.6)+bounce(9.93+i*.09,.53)+bounce(10.79+i*.14,.52)+bounce(11.7+i*.15,.51)+bounce(12.48+i*.19,.5);
     mini(360+i*(296-48*k),924,1.05,BAT,{face:'joy',look:-i*.85,hop:93*a,lean:i*(-.11-.18*a),cheer:.4+.69*a,capA:i*.18,capY:19*a})
   }
   let jump=bounce(8.95,.76)+.37*bounce(9.71,.43);
   let wiggle=(.032+.046*s(10.54,10.97))*sin(q*7.3),shades=pop(10.28,.44);
   mini(360,1034,1.89,BAT,{hop:88*jump,face:t<10.38?'joy':'win',lean:wiggle-.13*jump+.07,squash:.045*sin(q*9)-.072*jump+.09*sin(pi*u(10.32,10.56)),capY:12*jump,capA:-.109,glasses:shades,custom:true,hand(){
     mitten(103,1-61*(.7+.23*sin(q*10)),.91,.65);
     bat(-102,33,.64,3.02-.16*sin(5*q)-.44*jump)
   }});
   if(t>10.64&&t<11.47)star(445,784,32*sin(pi*u(10.64,11.47)),paper,.25);
   end();
   let sc=pop(8.82,.42);
   if(t<10.32){
     frame(360,307,Math.max(.001,sc),-.073);
     text('SIX!',0,43,219,ink,'Sport','center',554,ink,18);
     text('SIX!',0,28,219,lime,'Sport','center',554,ink,10);end()
   }else{
     headline(match.batter,match.endLine,lime,10.3)
   }
   shower(q)
 }
 function six(time){
   t=clamp(time,0,13.2);
   save();setup();
   if(t<1.84)batterIntro();
   else if(t<3.33)bowlerIntro();
   else if(t<4.34)pitch();
   else if(t<5.2)strike();
   else if(t<6.1)flyby();
   else if(t<7.12)net();
   else if(t<8.8)capFall();
   else finish();
   hdr();bug();
   transition(1.84);transition(3.33);transition(8.8);
   end()
 }
 /* ---------------------------------------------------------------- */
 /* More stories in the same drawing: every kind of ball, and the cards */
 /* ---------------------------------------------------------------- */
 // These are drawn on their own clock: `t` is the time into the story's step. `match` carries the moment: see
 // lib/minis/story.ts for every field (all from the scorecard but shirt numbers and the animated action). Players'
 // feet are at (x,y); a mitt or bat drawn in `hand` is placed from the body's centre, 114 units over the feet.
 const ump={c1:'#ffffff',c2:'#eef1f8',c3:'#c9cfdf',c4:'#8b93ab',c5:'#454c66',cap:'#1b2140',logo:'U',accent:'#ffffff'};
 function sides(batting){BAT=batting==='b'?red:blue;BOWL=batting==='b'?blue:red}
 const centre=(y,k)=>y-114*k;
 function bigWord(word,col,at,y=309,size=173){
   if(t<at)return;
   frame(360,y,pop(at),-.074);
   text(word,0,45,size,ink,'Sport','center',620,ink,17);
   text(word,0,32,size,col,'Sport','center',620,ink,9);
   star(-206,-68,27,paper);star(206,-3,18,paper,.4);end()
 }
 // The umpire's finger: a mitt high, one finger up.
 function finger(x,y,k=.9){frame(x,y,k,-.1);rr(-7,-58,14,44,7,'#ffffff',ink,3);end();mitten(x,y,k,-.1)}
 // The delivery, as in the six: the wide shot, run up and release. `t` is this step's own time.
 function deliver(){t=3.33+t;pitch()}
 // A four: the drive along the ground; then one of three races to the boards.
 function fourShot(){
   let swing=s(.0,.32),follow=out(u(.32,.7)),shock=u(.3,.7);
   camera(360+6*(1-shock)*sin(54*shock)*+(t>=.3),640,1.06,-.02*follow);
   bg();stumps(621,977,1.19);
   actionLines(186,939,.5*sin(pi*shock));
   let a=-.98+1.3*swing+1.4*follow;
   mini(433,980,1.54,BAT,{look:-.94,up:.2*follow,squash:.1*(1-swing),lean:.16*(1-swing)-.24*follow,capA:-.035,custom:true,hand(){bat(-87-8*swing,7-20*follow,.66,a)}});
   let impactX=433+1.54*(-95-.66*176*sin(.3)),impactY=980+1.54*(-107+.66*176*cos(.3))+40;
   let v1=u(0,.3),v2=u(.32,.9);
   let bx=mix(780,impactX,v1)-620*v2,by=mix(960,impactY,v1)+(1045-impactY)*v2-30*sin(pi*v2);
   shadow(bx,1052,26,.7);
   if(v2>0){frame(bx,by);poly([10,-12,170,0,10,12],h(10,170,'#eaff7ee0','#ffff8000'));end()}
   ball(bx,by,22,t*28);burst(impactX,impactY,u(.28,.6),120);
   end()
 }
 // (a) A fielder dives across and gets a mitt to nothing.
 function boundary(){
   let q=u(0,1.5);
   camera(360,640,1.02+.05*q);bg();
   let dive=s(.35,.85),down=s(.85,1.1);
   mini(470-90*dive,1000+40*down,1.25,BOWL,{look:-1,face:t>.9?'shock':'focus',lean:-.9*dive,squash:.18*down,hop:30*sin(pi*u(.35,.85)),cheer:.6*dive,capA:-.4*dive,capX:-40*dive});
   let bx=mix(800,-20,u(0,1.25)),by=1040-12*Math.abs(sin(q*14))*(1-q);
   if(t<1.3){shadow(bx,1052,24,.7);frame(bx,by);poly([0,-11,150,0,0,11],h(0,150,'#eaff7ee0','#ffff8000'));end();ball(bx,by,24,-t*30)}
   burst(40,1010,u(1.22,1.7),150);
   end();
   bigWord('FOUR!',lime,1.28)
 }
 // (b) The chase: a fielder runs it down, slides, and the ball beats him to the rope.
 function chase(){
   camera(360,640,1.03);bg();
   let run=u(0,1.15),slide=s(1.0,1.35),sit=t>1.4;
   let bx=mix(760,30,u(0,1.2)),by=1046-8*Math.abs(sin(t*18))*(1-u(0,1.2));
   let fx=mix(900,130,out(run))+40*slide;
   if(t<1.25){shadow(bx,1052,22,.7);ball(bx,by,22,-t*34)}
   mini(fx,1000+30*slide,1.15,BOWL,{look:-1,face:sit?'oops':'focus',walk:sit?0:sin(t*20)*(1-slide),lean:sit?.06:-.35-.45*slide,squash:.2*slide,cheer:sit?.15:.5*slide,capA:-.3*slide});
   // the rope at the far left
   frame(0,0);for(let i=0;i<6;i++)rr(-6,880+i*40,26,30,6,i%2?lime:paper,ink,3);end();
   burst(30,1030,u(1.2,1.65),150);
   end();
   bigWord('FOUR!',lime,1.22)
 }
 // (c) The gap: two fielders go for it, the ball goes between them and they bump.
 function gap(){
   camera(360,640,1.02);bg();
   let g=u(0,1.1),meet=s(.55,.9),bump=u(.9,1.2);
   let by=mix(700,1300,g*g),br=mix(12,40,g);
   for(let side of [-1,1]){
     let x=360+side*mix(330,78,meet)+side*40*sin(pi*bump);
     mini(x,1000-20*sin(pi*bump),1.1,BOWL,{look:-side*.9,face:t>.95?'shock':'focus',walk:t<.9?sin(t*18+side):0,lean:-side*.3*meet+side*.25*sin(pi*bump),squash:.15*sin(pi*bump),cheer:.4*meet,capA:side*.4*bump,capY:60*sin(pi*bump)})
   }
   if(t>.92&&t<1.5)for(let i of [-1,1])star(360+i*40,820-40*u(.92,1.5),26*sin(pi*u(.92,1.5)),paper,.2);
   if(g<1){shadow(360,by+10,br*1.1,.6);ball(360,by,br,t*20)}
   end();
   bigWord('FOUR!',lime,1.0)
 }
 // Caught (a): a skier, a fielder runs under it and takes it over his head.
 function catchIt(){
   let run=s(0,1.2),q=u(0,1.5),held=t>=1.5,k=1.55,fy=1010;
   camera(360,640,1.05+.05*q);bg();
   let fx=230+150*run,hx=fx,hy=centre(fy,k)-205*k;
   let bx=held?hx:mix(560,hx,q),by=held?hy:mix(-80,hy,q*q);
   mini(fx,fy,k,BOWL,{look:held?0:.3,up:held?.2:1,face:held?(t>1.75?'joy':'shock'):'focus',walk:held?0:sin(t*16)*(1-run*.6),hop:held?40*sin(pi*u(1.5,2.0)):0,custom:true,hand(){
     for(let side of [-1,1])mitten(side*32,-205+(held?0:14),.95,side*.3,side)
   }});
   if(!held)shadow(bx,fy+2,24,clamp(q*1.4));
   ball(bx,by-(held?40*sin(pi*u(1.5,2.0))*k:0),24,held?0:t*14);
   if(held)burst(hx,hy,u(1.5,1.9),190);
   end();
   bigWord('CAUGHT!',lime,1.55,300,150)
 }
 // Caught (b): a full-length dive, one mitt out, then up with it.
 function diveCatch(){
   camera(360,640,1.04);bg();
   let fly=u(0,.75),dive=s(.25,.75),land=s(.75,.95),up=s(1.35,1.8),held=t>=.75,k=1.3;
   let fx=mix(560,430,dive),fy=1000+40*land*(1-up);
   let lean=-1.15*dive*(1-up),hop=70*sin(pi*u(.25,.85))*(1-up);
   // the mitt's place in the picture, from the body's centre and the lean
   let ang=lean*.35+lean*.65,mx=-150,my=-30;
   let cx=fx,cy=fy-hop*k-114*k;
   let hx=cx+k*(mx*cos(ang)-my*sin(ang)),hy=cy+k*(mx*sin(ang)+my*cos(ang));
   mini(fx,fy,k,BOWL,{look:-.9,face:up>.5?'joy':held?'shock':'focus',lean,hop,squash:.2*land*(1-up),custom:true,hand(){
     mitten(mx,my,1,-.6,-1);mitten(100,30-80*up,.9,.5)
   }});
   let bx=held?hx:mix(-40,hx,fly),by=held?hy:mix(760,hy,fly)-40*sin(pi*fly);
   if(!held){frame(bx,by);poly([0,-10,-150,0,0,10],h(0,-150,'#eaff7ee0','#ffff8000'));end()}
   ball(bx,by,22,held?0:t*24);
   if(held)burst(hx,hy,u(.75,1.15),170);
   end();
   bigWord('CAUGHT!',lime,.8,300,150)
 }
 // Caught (c): caught and bowled, the bowler takes it back off his own bowling.
 function caughtAndBowled(){
   camera(360,640,1.05);bg();
   let q=u(0,.62),held=t>=.62,k=1.7,fy=1040;
   let hx=360,hy=centre(fy,k)+10*k;
   let bx=held?hx:mix(400,hx,q),by=held?hy:mix(560,hy,q),br=held?30:mix(10,34,q);
   mini(360,fy,k,BOWL,{stache:true,look:0,face:held?(t>1.0?'joy':'shock'):'focus',hop:held?50*sin(pi*u(.9,1.5)):0,custom:true,hand(){
     let close=s(.45,.62);mitten(-90+50*close,0,1,-.5,-1);mitten(90-50*close,0,1,.5)
   }});
   if(!held){glow(bx,by,br*2.2,'#fff46c55')}
   ball(bx,by-(held?50*sin(pi*u(.9,1.5))*k:0),br,held?0:t*30);
   if(held)burst(hx,hy,u(.62,1.0),190);
   end();
   bigWord('CAUGHT & BOWLED!',lime,.66,300,112)
 }
 function walkOff(){
   camera(360,640,1.04);bg();stumps(600,977,1.19);
   let w=u(0,1.8);
   mini(420-120*w,1000,1.6,BAT,{face:'oops',look:-.8,walk:sin(t*9)*.7,lean:.08,custom:true,hand(){bat(-100,40,.6,2.6)}});
   end();
   headline(match.out,match.outLine,'#ff7b6b',.05)
 }
 // Run out: both batters run, the throw comes in, the stumps go before the bat is home.
 function runOut(){
   let hit=t>=1.55;
   camera(360,640,1.02);bg(true);stumps(470,640,.78);
   let r1=mix(250,440,s(0,1.7)),r2=mix(520,330,s(0,1.7));
   mini(r1,700,.7,BAT,{walk:sin(t*16),face:hit?'shock':'focus',look:.8,lean:.2,custom:true,hand(){bat(60,0,.5,1.2)}});
   mini(r2,600,.62,BAT,{walk:sin(t*16+1),look:-.8,lean:-.2,custom:true,hand(){bat(-60,0,.5,-1.2)}});
   let thr=u(.6,1.55),bx=mix(80,470,thr),by=mix(900,600,thr)-180*thr*(1-thr);
   mini(110,930,.95,BOWL,{look:.9,face:hit?'joy':'focus',cheer:hit?.8:.3*sin(pi*thr)});
   if(!hit)ball(bx,by,16,t*20);
   if(hit){
     for(let i of [-1,1]){let k=u(1.55,2.3);frame(470+i*30*k,560-140*k+260*k*k,1,i*k*6);rr(-16,-4,32,8,3,'#fff5be',ink,2);end()}
     burst(470,600,u(1.55,2.0),150)
   }
   end();
   bigWord('RUN OUT!','#ff8a6a',1.6,300,150)
 }
 // Bowled: a swing and a miss, the stumps go.
 function bowled(){
   let swing=s(0,.35),hit=t>=.45;
   camera(360,640,1.06);bg();
   let lean=hit?s(.45,.7):0;
   if(!hit)stumps(621,977,1.19);else{frame(621,977,1,.35*lean);stumps(0,0,1.19);end()}
   mini(433,980,1.54,BAT,{look:-.6,face:hit?'shock':'focus',squash:.1,lean:-.1*swing,custom:true,hand(){bat(-87,7,.66,-.98+2.2*swing)}});
   if(!hit){let v=u(0,.45);ball(mix(780,640,v),mix(900,890,v),22,t*20)}
   if(hit){for(let i of [-1,1]){let k=u(.45,1.3);frame(621+i*90*k,780-260*k+420*k*k,1,i*k*8);rr(-22,-5,44,10,4,'#fff5be',ink,2.4);end()}
     burst(621,880,u(.45,.9),170)}
   end();
   bigWord('BOWLED!','#ff8a6a',.55,300,160)
 }
 // LBW: the ball hits the pad, everyone goes up, the umpire's finger.
 function lbw(){
   camera(360,640,1.05);bg();
   if(t<1.0){
     stumps(621,977,1.19);
     let hit=t>=.42,k=1.54;
     mini(433,980,k,BAT,{look:-.6,face:hit?'shock':'focus',squash:.12,lean:.06,custom:true,hand(){bat(-87,7,.66,-.6)}});
     let v=u(0,.42),bx=hit?560-90*u(.42,1):mix(800,520,v),by=hit?960+60*u(.42,1):mix(880,950,v);
     ball(bx,by,22,t*20);burst(520,950,u(.42,.75),110);
   }else{
     mini(250,1010,1.2,BOWL,{face:'joy',look:.6,cheer:1,hop:30*Math.abs(sin(t*6))});
     mini(500,1030,1.45,ump,{face:'focus',look:-.3,custom:true,hand(){mitten(-100,40,.84,-.46,-1)}});
     if(t>1.3)finger(500+50*1.45,centre(1030,1.45)-180*1.45*s(1.3,1.55)+60,1.2);
   }
   end();
   bigWord('LBW!','#ff8a6a',1.35,300,180)
 }
 // Stumped: the batter comes down the pitch, misses, the keeper takes the bails off.
 function stumped(){
   camera(360,640,1.04);bg();
   let step=s(0,.5),hit=t>=.75;
   if(!hit)stumps(560,990,1.1);else{frame(560,990,1,0);stumps(0,0,1.1);end()}
   mini(300-60*step,1000,1.35,BAT,{look:-.7,face:hit?'shock':'focus',walk:t<.5?sin(t*14):0,lean:-.2*step,custom:true,hand(){bat(-80,0,.6,-1.6+1.8*s(.3,.55))}});
   mini(650,1030,1.15,BOWL,{look:-1,face:hit?'joy':'focus',cheer:hit?.9:.2,custom:true,hand(){mitten(-110,10-40*s(.6,.75),.9,-.4,-1);mitten(-90,30,.9,-.2,-1)}});
   if(!hit){let v=u(0,.7);ball(mix(80,560,v),mix(900,880,v),20,t*20)}
   if(hit){for(let i of [-1,1]){let k=u(.75,1.5);frame(560+i*70*k,800-220*k+360*k*k,1,i*k*8);rr(-20,-5,40,10,4,'#fff5be',ink,2.4);end()}
     burst(560,800,u(.75,1.1),150)}
   end();
   bigWord('STUMPED!','#ff8a6a',.8,300,150)
 }
 function outGeneric(){
   camera(360,640,1.04);bg();
   mini(360,1020,1.7,ump,{face:'focus',look:0,custom:true,hand(){mitten(-110,40,.84,-.46,-1)}});
   finger(360+60*1.7,centre(1020,1.7)-170*1.7*s(.1,.35)+60,1.3);
   end();
   bigWord('OUT!','#ff8a6a',.3,300,180)
 }
 // Runs: the batters cross, as many times as the scorecard says.
 function running(){
   let n=Math.max(1,match.ran||1),each=1.6/n,k=Math.min(n-1,Math.floor(t/each)),f=u(k*each,(k+1)*each),dir=k%2?-1:1;
   camera(360,640,1.02);bg(true);stumps(399,620,.78);stumps(399,980,.9);
   let a=mix(dir>0?660:960,dir>0?960:660,S(f)),b=mix(dir>0?960:660,dir>0?660:960,S(f));
   mini(380,a,.8,BAT,{walk:sin(t*18),look:0,custom:true,hand(){bat(60,0,.5,1.2)}});
   mini(430,b,.72,BAT,{walk:sin(t*18+1),look:0,custom:true,hand(){bat(-60,0,.5,-1.2)}});
   end();
   bigWord(n===1?'1 RUN':n+' RUNS',paper,.25,250,130)
 }
 // A wide or a no-ball: the umpire's signal.
 function signal(){
   camera(360,640,1.04);bg();
   let wide=match.extra==='wide',k=s(0,.4);
   mini(360,1000,1.7,ump,{face:'focus',custom:true,hand(){
     if(wide){mitten(-120-60*k,-60*k,.84,-1.3*k,-1);mitten(120+60*k,-60*k,.84,1.3*k)}
     else{mitten(-110,40,.84,-.46,-1);mitten(130+40*k,-40*k,.84,1.3*k)}
   }});
   end();
   bigWord(wide?'WIDE':'NO BALL',paper,.3,280,140)
 }
 // The winning hit: the whole side up and dancing.
 function victory(){
   camera(360,640,1.02+.02*u(0,4));bg();
   glow(360,610,549,'#70fcff64');
   function bounce(at,len){let p=u(at,at+len);return 4*p*(1-p)}
   for(let i=-2;i<=2;i++){if(!i)continue;
     let a=bounce(.2+i*.12,.6)+bounce(1.1+i*.1,.55)+bounce(2.0+i*.13,.5);
     mini(360+i*150,940+Math.abs(i)*20,.9,BAT,{face:'joy',look:-Math.sign(i)*.6,hop:80*a,cheer:.5+.5*a,lean:-i*.05,capY:16*a})}
   let jump=bounce(.1,.7)+bounce(1.4,.6);
   mini(360,1040,1.6,BAT,{hop:90*jump,face:'win',cheer:.9,capY:14*jump,glasses:pop(1.2,.4)});
   end();
   headline(match.home+' WIN',match.resultLine,lime,.25);
   shower(t)
 }
 // Cards: the title, an innings, a summary, the result, the player of the match, the end.
 function title(){
   camera(360,640,1+.03*u(0,3));bg(true);
   mini(210,900,1.2,blue,{face:'smirk',look:.6,lean:-.05+.03*sin(t*4),cheer:.2});
   mini(510,900,1.2,red,{face:'focus',look:-.6,stache:true,lean:.05-.03*sin(t*4)});
   end();
   frame(360,740,pop(.3),-.06);text('VS',0,40,130,ink,'Sport','center',300,ink,16);text('VS',0,28,130,lime,'Sport','center',300,ink,8);end();
   headline(match.top,match.id||'MATCH',lime,.05);
   frame(360,1080,1,-.04);rr(-300,-44,600,88,18,ink,'#9abbf3',2);
   text(match.home+'   v   '+match.away,0,15,38,paper,'Sport','center',560);end()
 }
 function inningsCard(){
   camera(360,640,1+.04*u(0,2.4));bg();
   mini(360,1000,1.8,BAT,{face:'smirk',look:-.2,cheer:.3+.3*sin(t*5),lean:.03*sin(t*4)});
   end();
   headline(match.home,match.inningsLine,lime,.05)
 }
 function summary(){
   camera(360,640,1);bg(true);box(0,0,720,1280,'#081837b0');end();
   headline(match.home,match.inningsLine,lime,.05);
   frame(360,620,pop(.3,.5),0);text(match.after.score,0,40,190,paper,'Sport','center',600,ink,12);
   text(match.after.over+' OVERS',0,110,40,'#aec5df','Sans','center',600);end();
   (match.lines||[]).forEach((l,i)=>{if(t<.8+i*.35)return;frame(360,860+i*90,1,-.03);rr(-290,-40,580,72,14,ink,'#9abbf3',2);text(l,0,12,34,i?'#ffcf8a':lime,'Sans','center',540);end()})
 }
 function resultCard(){
   camera(360,640,1);bg(true);box(0,0,720,1280,'#081837a8');end();
   headline(match.home,match.resultLine,lime,.05);
   (match.lines||[]).forEach((l,i)=>{if(t<.5+i*.3)return;frame(360,640+i*92,1,-.03);rr(-300,-40,600,74,14,ink,'#9abbf3',2);text(l,0,13,34,paper,'Sans','center',560);end()});
   shower(t*.6)
 }
 function potm(){
   camera(360,640,1+.03*u(0,3));bg();
   mini(360,1010,1.8,match.potmSide==='b'?red:blue,{face:'win',glasses:pop(.6,.4),cheer:.6+.3*sin(t*6),capA:-.1});
   end();
   headline(match.potm,'PLAYER OF THE MATCH',lime,.05);
   frame(360,700,1,-.03);rr(-300,-40,600,72,14,ink,'#9abbf3',2);text(match.potmLine,0,12,32,lime,'Sans','center',570);end()
 }
 function outro(){
   camera(360,640,1);bg(true);box(0,0,720,1280,'#081837c0');end();
   frame(360,560,pop(.1,.5),-.05);text('TapTurf',0,0,120,paper,'Bold','center',600,ink,10);end();
   frame(360,650,1,-.05);rr(-110,-36,220,62,10,lime);text('MINIS',0,16,48,ink,'Narrow');end();
   text('Score your own match on TapTurf',360,800,32,paper,'Sans','center',620);
   text('Animated from the live scorecard',360,850,26,'#aec5df','Sans','center',620)
 }
 const scenes={deliver,fourShot,boundary,chase,gap,catchIt,diveCatch,caughtAndBowled,walkOff,runOut,bowled,lbw,stumped,outGeneric,running,signal,victory,title,inningsCard,summary,resultCard,potm,outro};
 // One step of a story: a scene of the six at its own times, or one of the scenes above, with the strip or not.
 function step(kind,time,m,o={}){
   match=m;sides(m.batting||'a');
   save();setup();
   let from=o.from||0,len=o.len||0;
   if(kind==='six'){t=clamp(from+time,0,13.2);
     if(t<1.84)batterIntro();else if(t<3.33)bowlerIntro();else if(t<4.34)pitch();else if(t<5.2)strike();else if(t<6.1)flyby();else if(t<7.12)net();else if(t<8.8)capFall();else finish();
   }else{t=time;scenes[kind]()}
   if(o.hdr!==false)hdr();
   if(o.bug)bug();else if(match.kindLine)foot('');
   // The lime wipe, as the file cuts between its scenes: centred on the cut, so half of it is in the step before.
   if(kind==='six')for(const at of [1.84,3.33])if(at>from&&at<from+len)transition(at);
   t=time;
   if(o.wipeIn)transition(0);
   if(o.wipeOut)transition(len);
   end()
 }
 return { six, step };
}

/** The file's six: one scored six, 13.2 seconds, from a match object (lib/minis/six.ts makes it from a scorecard). */
export function miniFilm(ctx, makeCanvas, match) {
  return studio(ctx, makeCanvas, match).six;
}

export { studio as miniStudio };
