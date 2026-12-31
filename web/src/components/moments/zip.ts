/** Uncompressed ZIP. PNGs are already compressed. UTF-8 names preserve posting order. */
const table = Array.from({length:256},(_,i)=>{
  let v=i;
  for(let k=0;k<8;k++)v=(v>>>1)^(v&1?0xedb88320:0);
  return v>>>0;
});
function crc32(data:Uint8Array) {
  let x=0xffffffff;
  for(const b of data)x=(x>>>8)^table[(x^b)&255];
  return (x^0xffffffff)>>>0;
}
export function makeZip(files:{name:string;data:Uint8Array}[]){
  if(!files.length||files.length>100)throw Error('Invalid archive size');
  const blocks:Uint8Array[]=[];const index:Uint8Array[]=[];
  let offset=0,dirSize=0;
  function header(len:number) {
    const b=new Uint8Array(len);const view=new DataView(b.buffer);
    return {b,u16:(i:number,n:number)=>view.setUint16(i,n,true),u32:(i:number,n:number)=>view.setUint32(i,n,true)};
  }
  for(const f of files){
    const name=new TextEncoder().encode(f.name.replace(/[\\/:]/g,'-'));
    const crc=crc32(f.data);
    for(const dir of [false,true]){
      const start=dir?46:30;const {b,u16,u32}=header(start+name.length); const d=dir?2:0;
      u32(0,dir?0x02014b50:0x04034b50); if(dir)u16(4,20);
      u16(4+d,20);u16(6+d,0x0800);u16(12+d,33);u32(14+d,crc);
      u32(18+d,f.data.length);u32(22+d,f.data.length);u16(26+d,name.length);
      b.set(name,start);
      if(dir){u32(42,offset);index.push(b);dirSize+=b.length;}
      else blocks.push(b,f.data);
    }
    offset+=30+name.length+f.data.length;
  }
  const {b,u16,u32}=header(22);u32(0,0x06054b50);u16(8,files.length);u16(10,files.length);
  u32(12,dirSize);u32(16,offset);
  return new Blob([...blocks,...index,b] as BlobPart[],{type:'application/zip'});
}
