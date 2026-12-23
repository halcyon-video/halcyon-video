import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync,constants} from 'node:zlib';

/** Pictures inside models that a lossless WebP says in half the bytes, named by the
 * first 16 digits of the PNG's SHA-256 (gzip cannot shrink a PNG). Made once with
 * Pillow: save(format='WEBP', lossless=True, quality=100, method=6, exact=True). */
const PICTURES=fileURLToPath(new URL('./model-pictures/',import.meta.url));
const pictureFor=png=>{
  const file=join(PICTURES,createHash('sha256').update(png).digest('hex').slice(0,16)+'.webp');
  return existsSync(file)?readFileSync(file):null;
};

/** The same model with its PNGs swapped for the WebPs that hold the same pixels. */
export function withSmallerPictures(glb,find=pictureFor){
  const jsonLength=glb.readUInt32LE(12),gltf=JSON.parse(glb.toString('utf8',20,20+jsonLength));
  const at=20+jsonLength;
  if(at+8>glb.length)return glb;
  const bin=glb.subarray(at+8,at+8+glb.readUInt32LE(at)),swapped=new Map();
  const bytesOf=view=>bin.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
  (gltf.images??[]).forEach((image,index)=>{
    if(image.mimeType!=='image/png'||image.bufferView===undefined)return;
    const small=find(bytesOf(gltf.bufferViews[image.bufferView]));
    if(!small)return;
    swapped.set(image.bufferView,small);image.mimeType='image/webp';
    for(const texture of gltf.textures??[])if(texture.source===index){
      delete texture.source;texture.extensions={...texture.extensions,EXT_texture_webp:{source:index}};
    }
  });
  if(!swapped.size||(gltf.buffers??[]).length!==1)return glb;
  for(const list of ['extensionsUsed','extensionsRequired'])gltf[list]=[...new Set([...(gltf[list]??[]),'EXT_texture_webp'])];
  const parts=[];let length=0;
  gltf.bufferViews.forEach((view,index)=>{
    const bytes=swapped.get(index)??bytesOf(view),pad=-bytes.length&3;
    view.byteOffset=length;view.byteLength=bytes.length;
    parts.push(bytes,Buffer.alloc(pad));length+=bytes.length+pad;
  });
  gltf.buffers[0].byteLength=length;
  let json=Buffer.from(JSON.stringify(gltf));json=Buffer.concat([json,Buffer.alloc(-json.length&3,0x20)]);
  const head=Buffer.alloc(20),binHead=Buffer.alloc(8);
  head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+json.length+length,8);head.writeUInt32LE(json.length,12);head.write('JSON',16);
  binHead.writeUInt32LE(length);binHead.write('BIN\0',4);
  return Buffer.concat([head,json,binHead,...parts]);
}

/** Hosted builds (VITE_DEMO=1) write `<model>.glb.gz` beside every .glb in the
 * output. Static hosts serve model/gltf-binary uncompressed; the client fetches
 * the twin and gunzips it (src/compressed-models.ts). Local builds are untouched. */
export function compressedModelsPlugin(){
  let outDir=null,enabled=false;
  return {name:'halcyon-compressed-models',apply:'build',
    configResolved(config){outDir=resolve(config.root,config.build.outDir);enabled=config.env.VITE_DEMO==='1';},
    closeBundle(){
      if(!enabled||!outDir)return;
      let files=0,before=0,after=0;
      const walk=dir=>{for(const entry of readdirSync(dir,{withFileTypes:true})){
        const file=join(dir,entry.name);
        if(entry.isDirectory())walk(file);
        else if(entry.name.toLowerCase().endsWith('.glb')){
          const bytes=readFileSync(file),packed=gzipSync(withSmallerPictures(bytes),{level:constants.Z_BEST_COMPRESSION});
          writeFileSync(file+'.gz',packed);files++;before+=bytes.length;after+=packed.length;
        }
      }};
      walk(outDir);
      if(files)console.log(`[compressed-models] ${files} models: ${(before/1048576).toFixed(1)} MB -> ${(after/1048576).toFixed(1)} MB gzip twins`);
    },
  };
}
