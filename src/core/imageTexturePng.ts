import {decodeImageTexture,IMAGE_TEXTURE_SIZE,readImageTexture,type ImageTexture} from './textures';

function pngChunk(name:string,data:Uint8Array):Uint8Array<ArrayBuffer>{
 const chunk=new Uint8Array(data.length+12),view=new DataView(chunk.buffer);
 view.setUint32(0,data.length);
 for(let i=0;i<4;i++)chunk[4+i]=name.charCodeAt(i);
 chunk.set(data,8);
 let checksum=0xffffffff;
 for(const byte of chunk.subarray(4,chunk.length-4)){
  checksum^=byte;
  for(let bit=0;bit<8;bit++)checksum=(checksum>>>1)^((checksum&1)?0xedb88320:0);
 }
 view.setUint32(chunk.length-4,checksum^0xffffffff);
 return chunk;
}

/** Encode the bounded embedded RGBA bytes directly, without canvas premultiplication or color conversion. */
export async function encodeEmbeddedTexturePng(texture:ImageTexture):Promise<Blob>{
 const pixels=decodeImageTexture(readImageTexture(texture)),size=IMAGE_TEXTURE_SIZE,row=size*4;
 const scanlines=new Uint8Array(size*(row+1));
 for(let y=0;y<size;y++)scanlines.set(pixels.subarray(y*row,(y+1)*row),y*(row+1)+1);
 const compressed=new Uint8Array(await new Response(new Blob([scanlines]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
 const header=new Uint8Array(13),view=new DataView(header.buffer);
 view.setUint32(0,size);view.setUint32(4,size);header[8]=8;header[9]=6;
 return new Blob([Uint8Array.of(137,80,78,71,13,10,26,10),pngChunk('IHDR',header),pngChunk('IDAT',compressed),pngChunk('IEND',new Uint8Array())],{type:'image/png'});
}
