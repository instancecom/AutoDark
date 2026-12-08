import type { WorkspaceData } from '@/lib/workspace';
import { readModel } from '@/lib/models';
export function ModelPreview({ frame, url, controls = true }: { frame?: WorkspaceData['frames'][number]; url?: string; controls?: boolean }) {
  const box = frame ? readModel(frame.metadata).videoBox : { x:0,y:0,width:1080,height:1920,fit:'contain' };
  return <div className="model-preview">
    {url ? <video src={url} controls={controls} playsInline preload="metadata" style={{ position:'absolute',left:`${box.x/10.8}%`,top:`${box.y/19.2}%`,width:`${box.width/10.8}%`,height:`${box.height/19.2}%`,objectFit:box.fit }} /> : <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">Prévia do vídeo</div>}
    {frame && <img src={frame.url} alt={frame.name}/>}
  </div>;
}
