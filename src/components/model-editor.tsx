import { useEffect, useRef, useState } from 'react';
import { Stage, Layer, Rect, Text, Image as KImage, Transformer, Group } from 'react-konva';
import type Konva from 'konva';
import { Type, ImagePlus, Save, Trash2, Move, Bold, Upload, Square, Undo2, Redo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { constrainBox, defaultModel, readModel, type VisualModel } from '@/lib/models';
import type { WorkspaceData } from '@/lib/workspace';
const colors = ['background','editor-paper','primary','editor-blue','success'] as const;
type ImageItem = VisualModel['images'][number] & { src: string; file?: File };
function CanvasImage({ item, selected, onSelect, onChange }: { item:ImageItem; selected:boolean; onSelect:()=>void; onChange:(v:Partial<ImageItem>)=>void }) {
  const [image,setImage] = useState<HTMLImageElement>();
  useEffect(() => { const img = new window.Image();img.crossOrigin='anonymous';img.onload=()=>setImage(img);img.src=item.src; },[item.src]);
  return <KImage id={item.id} image={image} x={item.x} y={item.y} width={item.width} height={item.height} draggable onClick={onSelect} onTap={onSelect} strokeEnabled={selected} onDragEnd={e=>onChange({x:Math.round(e.target.x()),y:Math.round(e.target.y())})} onTransformEnd={e=>{const n=e.target;onChange({x:Math.round(n.x()),y:Math.round(n.y()),width:Math.max(30,Math.round(n.width()*n.scaleX())),height:Math.max(30,Math.round(n.height()*n.scaleY()))});n.scaleX(1);n.scaleY(1);}}/>;
}
export default function ModelEditor({ data, seed, close, saved }: { data:WorkspaceData; seed?:WorkspaceData['frames'][number];close:()=>void;saved:()=>Promise<void> }) {
  const initial = seed ? readModel(seed.metadata) : defaultModel();
  const [model,setModel] = useState<VisualModel>(initial);
  const [name,setName] = useState(seed ? `${seed.name.replace(/\.png$/i,'')} — cópia` : 'Meu modelo');
  const [images,setImages] = useState<ImageItem[]>(() => {
    if (!seed) return [];
    if (initial.images.length) return initial.images.map(i=>({...i,src:seed.assets?.[i.path] ?? ''}));
    if (!initial.texts.length) return [{ id:'base',path:seed.path,src:seed.url,x:0,y:0,width:1080,height:1920 }];
    return [];
  });
  const [selected,setSelected] = useState('video-box');
  const [palette,setPalette] = useState<Record<string,string>>({});
  const [busy,setBusy] = useState(false);
  const [history,setHistory] = useState<{model:VisualModel;images:ImageItem[]}[]>([]);
  const [future,setFuture] = useState<{model:VisualModel;images:ImageItem[]}[]>([]);
  const stage = useRef<Konva.Stage>(null);const transformer = useRef<Konva.Transformer>(null);const overlay = useRef<Konva.Layer>(null);const imageInput = useRef<HTMLInputElement>(null);const frameInput = useRef<HTMLInputElement>(null);
  const [stageWidth,setStageWidth] = useState(270);const stageWrap=useRef<HTMLDivElement>(null);
  useEffect(()=>{const style=getComputedStyle(document.documentElement);setPalette(Object.fromEntries([...colors,'foreground','muted','editor-ink','warning'].map(c=>[c,style.getPropertyValue(`--${c}`).trim()]))); const resize=()=>setStageWidth(Math.min(300,Math.max(180,(stageWrap.current?.clientWidth ?? 320)-40)));resize();const ro=new ResizeObserver(resize);if(stageWrap.current)ro.observe(stageWrap.current);return()=>ro.disconnect();},[]);
  useEffect(()=>{const node=stage.current?.findOne(`#${selected}`);transformer.current?.nodes(node ? [node] : []);},[selected,model,images]);
  const color=(key:string)=>palette[key] ?? palette['foreground'] ?? '';
  function record(){setHistory(h=>[...h.slice(-29),{model,images}]);setFuture([]);}
  function update(next:Partial<VisualModel>){record();setModel(m=>({...m,...next}));}
  function undo(){const previous=history.at(-1);if(!previous)return;setFuture(f=>[...f,{model,images}]);setModel(previous.model);setImages(previous.images);setHistory(h=>h.slice(0,-1));}
  function redo(){const next=future.at(-1);if(!next)return;setHistory(h=>[...h,{model,images}]);setModel(next.model);setImages(next.images);setFuture(f=>f.slice(0,-1));}
  const selectedText=model.texts.find(t=>t.id===selected);const selectedImage=images.find(i=>i.id===selected);const box=model.videoBox;
  function textChange(next:Partial<VisualModel['texts'][number]>){update({texts:model.texts.map(t=>t.id===selected?{...t,...next}:t)});}
  function imageChange(id:string,next:Partial<ImageItem>){record();setImages(items=>items.map(i=>i.id===id?{...i,...next}:i));}
  function addText(){record();const id=`text-${crypto.randomUUID()}`;setModel(m=>({...m,texts:[...m.texts,{id,text:'Seu texto aqui',x:80,y:130,width:920,fontSize:64,color:'editor-paper',bold:true}]}));setSelected(id);}
  async function addImage(file:File|undefined,base=false){
    if(!file)return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024){toast.error('Use PNG, JPG ou WebP de até 5 MB.');return;}
    try{const src=URL.createObjectURL(file);const img=new window.Image();img.src=src;await img.decode();if(base&&(img.width!==1080||img.height!==1920)){URL.revokeObjectURL(src);toast.error('A moldura precisa ter 1080 × 1920 pixels.');return;}
      record();const id=`image-${crypto.randomUUID()}`;setImages(items=>[...items,{id,path:'',src,file,x:base?0:80,y:base?0:80,width:base?1080:180,height:base?1920:180*img.height/img.width}]);setSelected(id);
    }catch{toast.error('Não foi possível abrir a imagem.');}
  }
  async function save(){
    if(!name.trim()||!stage.current||!overlay.current)return;
    setBusy(true);const uploaded:string[]=[];
    try{
      const savedImages:VisualModel['images']=[];
      for(const item of images){let path=item.path;if(item.file){path=`${data.userId}/models/${crypto.randomUUID()}.${item.file.name.split('.').pop()}`;const {error}=await supabase.storage.from('autodark-media').upload(path,item.file);if(error)throw error;uploaded.push(path);}savedImages.push({id:item.id,path,x:item.x,y:item.y,width:item.width,height:item.height});}
      transformer.current?.visible(false);
      const scale=stageWidth/1080;
      const canvas=overlay.current.toCanvas({pixelRatio:1/scale});
      transformer.current?.visible(true);
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Não foi possível gerar a moldura.')),'image/png'));
      const path=`${data.userId}/frames/${crypto.randomUUID()}.png`;
      const {error:storageError}=await supabase.storage.from('autodark-media').upload(path,blob,{contentType:'image/png'});if(storageError)throw storageError;uploaded.push(path);
      const {error}=await supabase.from('frames').insert({user_id:data.userId,name:name.trim(),path,width:1080,height:1920,metadata:{...model,images:savedImages}});if(error)throw error;
      toast.success('Modelo salvo na sua biblioteca.');await saved();close();
    }catch(e){transformer.current?.visible(true);if(uploaded.length)await supabase.storage.from('autodark-media').remove(uploaded);toast.error(e instanceof Error?e.message:'Não foi possível salvar o modelo.');}finally{setBusy(false);}
  }
  const remove=()=>{record();setModel(m=>({...m,texts:m.texts.filter(t=>t.id!==selected)}));setImages(items=>items.filter(i=>i.id!==selected));setSelected('video-box');};
  return <div>
    <div className="editor-toolbar"><Button variant={selected==='video-box'?'secondary':'ghost'} size="icon" title="Caixa do vídeo" aria-label="Caixa do vídeo" onClick={()=>setSelected('video-box')}><Move/></Button><Button variant="ghost" size="icon" title="Adicionar texto" aria-label="Adicionar texto" onClick={addText}><Type/></Button><Button variant="ghost" size="icon" title="Adicionar foto ou marca d’água" aria-label="Adicionar imagem" onClick={()=>imageInput.current?.click()}><ImagePlus/></Button><Button variant="outline" size="sm" onClick={()=>frameInput.current?.click()}><Upload/> Importar PNG</Button><span className="flex-1"/><Button variant="ghost" size="icon" aria-label="Desfazer" title="Desfazer" disabled={!history.length} onClick={undo}><Undo2/></Button><Button variant="ghost" size="icon" aria-label="Refazer" title="Refazer" disabled={!future.length} onClick={redo}><Redo2/></Button><Button variant="ghost" size="icon" title="Excluir elemento" aria-label="Excluir elemento" disabled={selected==='video-box'} onClick={remove}><Trash2/></Button></div>
    <input type="file" ref={imageInput} hidden accept="image/png,image/jpeg,image/webp" onChange={e=>{addImage(e.target.files?.[0]);e.target.value='';}}/><input type="file" ref={frameInput} hidden accept="image/png" onChange={e=>{addImage(e.target.files?.[0],true);e.target.value='';}}/>
    <div className="editor-layout"><div className="editor-stage-wrap" ref={stageWrap}>
      <Stage ref={stage} width={stageWidth} height={stageWidth*16/9} scaleX={stageWidth/1080} scaleY={stageWidth/1080}>
        <Layer><Rect width={1080} height={1920} fill={color('muted')}/><Rect id="video-box" x={box.x} y={box.y} width={box.width} height={box.height} fill={color('muted')} draggable onClick={()=>setSelected('video-box')} onTap={()=>setSelected('video-box')} onDragEnd={e=>update({videoBox:constrainBox({...box,x:e.target.x(),y:e.target.y()})})} onTransformEnd={e=>{const n=e.target;update({videoBox:constrainBox({...box,x:n.x(),y:n.y(),width:n.width()*n.scaleX(),height:n.height()*n.scaleY()})});n.scaleX(1);n.scaleY(1);}}/><Text x={box.x} y={box.y+box.height/2-35} width={box.width} text="SEU VÍDEO" align="center" fontSize={45} fill={color('foreground')} listening={false}/><Text x={box.x} y={box.y+box.height/2+25} width={box.width} text={`${Math.round(box.width)} × ${Math.round(box.height)}`} align="center" fontSize={25} fill={color('foreground')} listening={false}/></Layer>
        <Layer ref={overlay}>
          <Group listening={false}><Rect width={1080} height={box.y} fill={color(model.background)}/><Rect y={box.y+box.height} width={1080} height={1920-box.y-box.height} fill={color(model.background)}/><Rect y={box.y} width={box.x} height={box.height} fill={color(model.background)}/><Rect x={box.x+box.width} y={box.y} width={1080-box.x-box.width} height={box.height} fill={color(model.background)}/></Group>
          {images.map(i=><CanvasImage key={i.id} item={i} selected={selected===i.id} onSelect={()=>setSelected(i.id)} onChange={next=>imageChange(i.id,next)}/>)}
          {model.texts.map(t=><Text key={t.id} id={t.id} text={t.text} x={t.x} y={t.y} width={t.width} fontSize={t.fontSize} fontStyle={t.bold?'bold':'normal'} fontFamily="Arial" fill={color(t.color)} draggable onClick={()=>setSelected(t.id)} onTap={()=>setSelected(t.id)} onDragEnd={e=>{record();setModel(m=>({...m,texts:m.texts.map(v=>v.id===t.id?{...v,x:e.target.x(),y:e.target.y()}:v)}));}} onTransformEnd={e=>{const n=e.target;record();setModel(m=>({...m,texts:m.texts.map(v=>v.id===t.id?{...v,x:n.x(),y:n.y(),width:n.width()*n.scaleX(),fontSize:Math.min(160,Math.max(12,v.fontSize*n.scaleY()))}:v)}));n.scaleX(1);n.scaleY(1);}}/>)}
          <Transformer ref={transformer} rotateEnabled={false} borderStroke={color('editor-blue')} anchorStroke={color('editor-blue')} anchorFill={color('editor-paper')} anchorSize={20} enabledAnchors={['top-left','top-right','bottom-left','bottom-right']} boundBoxFunc={(old,next)=>next.width<80||next.height<80?old:next}/>
        </Layer>
      </Stage>
    </div><aside className="editor-inspector"><label className="field">Nome do modelo<input aria-label="Nome do modelo" value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
      <h3><Square size={14} className="inline mr-2"/>Fundo</h3><div className="swatches">{colors.map(c=><Button key={c} className={`swatch swatch-${c} ${model.background===c?'selected':''}`} aria-label={`Fundo ${c}`} title={c} onClick={()=>update({background:c})}/>)}</div>
      {selected==='video-box' && <><h3>Caixa do vídeo</h3><div className="coordinate-grid">{(['x','y','width','height'] as const).map(key=><label className="field" key={key}>{({x:'Posição X',y:'Posição Y',width:'Largura',height:'Altura'})[key]}<input aria-label={key} type="number" min={key==='x'||key==='y'?0:80} max={key==='x'||key==='width'?1080:1920} value={Math.round(box[key])} onChange={e=>update({videoBox:constrainBox({...box,[key]:Number(e.target.value)})})}/></label>)}</div><label className="field">Encaixe do vídeo<select value={box.fit} onChange={e=>update({videoBox:{...box,fit:e.target.value==='cover'?'cover':'contain'}})}><option value="cover">Preencher e cortar</option><option value="contain">Mostrar vídeo inteiro</option></select></label></>}
      {selectedText && <><h3>Texto</h3><label className="field">Conteúdo<textarea aria-label="Texto do modelo" value={selectedText.text} onChange={e=>textChange({text:e.target.value})}/></label><div className="flex gap-3 items-end"><label className="field flex-1">Tamanho<input type="number" min={12} max={160} value={Math.round(selectedText.fontSize)} onChange={e=>textChange({fontSize:Math.min(160,Math.max(12,Number(e.target.value)))})}/></label><Button variant={selectedText.bold?'secondary':'ghost'} className="mb-[18px]" size="icon" title="Negrito" onClick={()=>textChange({bold:!selectedText.bold})}><Bold/></Button></div><div className="swatches">{[...colors,'editor-ink'].map(c=><Button key={c} className={`swatch swatch-${c} ${selectedText.color===c?'selected':''}`} aria-label={`Texto ${c}`} title={c} onClick={()=>textChange({color:c})}/>)}</div></>}
      {selectedImage && <><h3>Imagem / marca d’água</h3><div className="coordinate-grid">{(['x','y','width','height'] as const).map(key=><label className="field" key={key}>{key}<input type="number" value={Math.round(selectedImage[key])} onChange={e=>imageChange(selectedImage.id,{[key]:Number(e.target.value)})}/></label>)}</div></>}
      <div className="border-t border-border pt-5 mt-4"><span className="eyebrow">1080 × 1920 · REELS</span><Button className="w-full mt-4" disabled={busy||!name.trim()} onClick={save}><Save/>{busy?'Salvando…':'Salvar modelo'}</Button></div>
    </aside></div>
  </div>;
}
