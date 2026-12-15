import {expect,it} from 'vitest';
import {encodeEmbeddedTexturePng} from './imageTexturePng';
import {encodeImageTexture,IMAGE_TEXTURE_SIZE} from './textures';

it('keeps RGB channels underneath transparent and translucent embedded pixels',async()=>{
 const size=IMAGE_TEXTURE_SIZE,row=size*4,rgba=new Uint8Array(size*row);
 rgba.set([17,19,241,0,11,245,83,127,23,43,89,255]);
 rgba.set([218,217,124,64],rgba.length-4);
 const texture=encodeImageTexture('fixture.png',rgba);
 const bytes=new Uint8Array(await (await encodeEmbeddedTexturePng(texture)).arrayBuffer());
 const text=new TextDecoder();
 expect(text.decode(bytes.subarray(12,16))).toBe('IHDR');
 expect(text.decode(bytes.subarray(37,41))).toBe('IDAT');
 const end=41+new DataView(bytes.buffer).getUint32(33);
 const data=new Uint8Array(await new Response(new Blob([bytes.subarray(41,end)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
 expect(data.length).toBe(size*(row+1));
 for(let y=0;y<size;y++){
  const i=y*(row+1);expect(data[i]).toBe(0);
  expect(new Uint8Array(data.subarray(i+1,i+row+1))).toEqual(rgba.subarray(y*row,(y+1)*row));
 }
 await expect(encodeEmbeddedTexturePng({...texture,data:'AA=='})).rejects.toThrow('Invalid embedded image texture');
});
