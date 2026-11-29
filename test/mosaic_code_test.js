const PF=require('../www/core.js');
function rng(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
const NI=26,NJ=19,N=2*(NI+NJ)-4, corners=new Set([0,NI-1,NI-1+NJ-1,NI-1+NJ-1+NI-1]);
function mk(seed){const r=rng(seed);let c=[];for(let k=0;k<N;k++){c.push(corners.has(k)||corners.has(k-1)||corners.has(k+1)?1:(c[k-1]===0?1:(r()<0.5?0:1)))}if(c[N-1]===0&&c[0]===0)c[N-1]=1;return c.join('')}
function test(code,trials,seed,noise=true){const lay=JSON.parse(JSON.stringify(PF.LAYOUT));lay.mosaic.code=code;const {cls}=PF.mosaicClass(lay);const r=rng(seed);let ok=0,wrong=0,none=0;const fails=[];
 const T=[[1,0,0,1],[0,-1,1,0],[-1,0,0,-1],[0,1,-1,0]];
 for(let n=0;n<trials;n++){const kind=n%3; // 0 corner,1 long-edge mid,2 short-edge mid
  const vw=(r()<0.5?[16+r()*4,12+r()*3]:[12+r()*3,16+r()*4]); // view size in cells (32-40 x 24-30 mm)
  let cx,cy;const bx=[3,22],by=[3,15];
  if(kind===0){cx=(r()<0.5?bx[0]+vw[0]/2-3-r()*2:bx[1]-vw[0]/2+3+r()*2);cy=(r()<0.5?by[0]+vw[1]/2-3-r()*2:by[1]-vw[1]/2+3+r()*2)}
  else if(kind===1){cx=8+r()*10;cy=(r()<0.5?by[0]+vw[1]/2-3-r()*2:by[1]-vw[1]/2+3+r()*2)}
  else{cx=(r()<0.5?bx[0]+vw[0]/2-3-r()*2:bx[1]-vw[0]/2+3+r()*2);cy=6+r()*7}
  const x0=cx-vw[0]/2,x1=cx+vw[0]/2,y0=cy-vw[1]/2,y1=cy+vw[1]/2;
  // photo index = Tinv*(card - t)
  const t=T[Math.floor(r()*4)],oi=Math.floor(r()*40)-20,oj=Math.floor(r()*40)-20; // card = t*photo + (oi,oj)  -> photo = t^-1 (card - o)
  const inv=[t[3],-t[1],-t[2],t[0]];
  const st=new Map();let i0=1e9,i1=-1e9,j0=1e9,j1=-1e9;
  for(let I=-4;I<NI+4;I++)for(let J=-4;J<NJ+4;J++){if(I<x0||I>x1||J<y0||J>y1)continue;const c=(I<0||J<0||I>=NI||J>=NJ)?0:cls[J*NI+I];let s=c===1?1:0;
   if(noise){if(c===1&&r()<0.04)s=0;if(c===3&&r()<0.03)s=1;}
   const pi=inv[0]*(I-oi)+inv[1]*(J-oj),pj=inv[2]*(I-oi)+inv[3]*(J-oj);st.set(pi+','+pj,s);if(s){i0=Math.min(i0,pi);i1=Math.max(i1,pi);j0=Math.min(j0,pj);j1=Math.max(j1,pj)}}
  const loc=PF.mosaicLocate((i,j)=>st.has(i+','+j)?st.get(i+','+j):-1,i0,i1,j0,j1,1,lay);
  if(!loc){none++;fails.push(kind);continue}
  if(loc.a===t[0]&&loc.b===t[1]&&loc.c===t[2]&&loc.d===t[3]&&loc.ti===oi&&loc.tj===oj)ok++;else wrong++;}
 return {ok,wrong,none,k:[0,1,2].map(k=>fails.filter(f=>f===k).length)}}
if(require.main===module){let best=null;for(let seed=1;seed<=6;seed++){const code=mk(seed),res=test(code,150,99);if(!best||res.wrong<best.res.wrong||(res.wrong===best.res.wrong&&res.ok>best.res.ok))best={seed,code,res};}
 console.log(best.seed,best.code,JSON.stringify(best.res),'zeros',best.code.split('0').length-1);console.log('big',JSON.stringify(test(best.code,600,7)));console.log('uncoded',JSON.stringify(test('1'.repeat(N),90,7)));}
module.exports={mk,test};
