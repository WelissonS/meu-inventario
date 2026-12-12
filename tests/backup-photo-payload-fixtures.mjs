// Deterministic synthetic RGB PNG, uncompressed DEFLATE blocks, no personal data.
// Large encoded payload stress fixture; not representative of camera JPEG compression.
const table=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
const crc=b=>{let c=0xffffffff;for(const x of b)c=table[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0};
function join(parts){const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let off=0;for(const p of parts){out.set(p,off);off+=p.length}return out}
function chunk(name,data){const tag=new TextEncoder().encode(name),out=new Uint8Array(12+data.length),v=new DataView(out.buffer);v.setUint32(0,data.length);out.set(tag,4);out.set(data,8);v.setUint32(8+data.length,crc(out.subarray(4,8+data.length)));return out}
export function makeStressPng(width,height,seed=123456789){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>1600||height>1200||width*height>1600*1200)throw Error('fixture_dimensions');
 const stride=width*3+1,raw=new Uint8Array(stride*height);
 let x=seed>>>0,a=1,b=0;
 for(let y=0;y<height;y++)for(let i=0;i<stride;i++){
  let v=0;if(i){x^=x<<13;x^=x>>>17;x^=x<<5;v=x&255}
  raw[y*stride+i]=v;a=(a+v)%65521;b=(b+a)%65521;
 }
 const parts=[Uint8Array.of(0x78,0x01)];
 for(let p=0;p<raw.length;){const len=Math.min(65535,raw.length-p),h=new Uint8Array(5),v=new DataView(h.buffer);h[0]=p+len===raw.length?1:0;v.setUint16(1,len,true);v.setUint16(3,(~len)&65535,true);parts.push(h,raw.subarray(p,p+len));p+=len}
 const checksum=new Uint8Array(4);new DataView(checksum.buffer).setUint32(0,((b<<16)|a)>>>0);parts.push(checksum);
 const ihdr=new Uint8Array(13),v=new DataView(ihdr.buffer);v.setUint32(0,width);v.setUint32(4,height);ihdr[8]=8;ihdr[9]=2;
 return join([Uint8Array.of(137,80,78,71,13,10,26,10),chunk('IHDR',ihdr),chunk('IDAT',join(parts)),chunk('IEND',new Uint8Array())]);
}
export function stressDataUrl(bytes){let s='';for(let i=0;i<bytes.length;i+=12288)s+=btoa(String.fromCharCode(...bytes.subarray(i,i+12288)));return 'data:image/png;base64,'+s}
