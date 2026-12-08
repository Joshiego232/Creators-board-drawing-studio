export type UUID=string;
export type BlendMode="normal"|"multiply"|"screen"|"overlay"|"darken"|"lighten"|"color-dodge"|"color-burn"|"soft-light"|"hard-light"|"difference"|"exclusion";
export interface Point2D{x:number;y:number;pressure:number;tiltX:number;tiltY:number;twist:number;time:number}
export interface Transform2D{x:number;y:number;rotation:number;scaleX:number;scaleY:number}
export interface LayerBase{id:UUID;name:string;visible:boolean;locked:boolean;opacity:number;blendMode:BlendMode;parentId:UUID|null;order:number;clippingMaskId:UUID|null;alphaLocked:boolean}
export interface RasterLayer extends LayerBase{type:"raster";width:number;height:number;pixelAssetId:string|null}
export interface VectorNode{id:UUID;x:number;y:number;inHandle:{x:number;y:number};outHandle:{x:number;y:number};handleMode:"symmetric"|"smooth"|"broken"}
export interface VectorPath{id:UUID;nodes:VectorNode[];closed:boolean;fill:string|null;stroke:string|null;strokeWidth:number}
export interface VectorLayer extends LayerBase{type:"vector";paths:VectorPath[]}
export interface MaterialChannels{baseColor:string;roughness:number;metalness:number;normalAssetId:string|null;roughnessAssetId:string|null}
export interface SceneObject3D{id:UUID;primitive:"box"|"sphere"|"cone"|"cylinder"|"torus"|"mesh";assetId:string|null;position:[number,number,number];rotation:[number,number,number];scale:[number,number,number];material:MaterialChannels;uvTextureAssetId:string|null}
export interface Scene3DLayer extends LayerBase{type:"scene3d";objects:SceneObject3D[];camera:{position:[number,number,number];target:[number,number,number];fov:number}}
export interface ReferenceLayer extends LayerBase{type:"reference";assetId:string;transform:Transform2D;fit:"contain"|"cover"}
export interface GroupLayer extends LayerBase{type:"group";children:UUID[]}
export type StudioLayer=RasterLayer|VectorLayer|Scene3DLayer|ReferenceLayer|GroupLayer;
export interface StudioDocument{id:UUID;name:string;width:number;height:number;resolution:number;colorSpace:"srgb"|"display-p3";layers:StudioLayer[];activeLayerId:UUID|null;createdAt:number;updatedAt:number;schemaVersion:1}
export interface BrushDynamics{sizePressure:number;opacityPressure:number;flowPressure:number;tilt:number;rotation:number;velocitySize:number;jitter:number;scatter:number;streamline:number;spacing:number}
export interface BrushTexture{width:number;height:number;rgba:Uint8Array;seamless:boolean}
export interface BrushPreset{id:string;name:string;category:string;source:"builtin"|"procreate"|"krita"|"photoshop"|"illustrator";shape:BrushTexture;grain:BrushTexture;dynamics:BrushDynamics;size:number;opacity:number;flow:number;color:string;blendMode:BlendMode;tags:string[];sourceMetadata?:Record<string,string|number|boolean>}
export interface Command<T=unknown>{id:UUID;type:string;label:string;payload:T;timestamp:number;affectedLayerIds:UUID[]}
export interface HistoryState{past:Command[];future:Command[];limit:number}
export interface StudioCommandHandler{execute(command:Command):void|Promise<void>;undo(command:Command):void|Promise<void>;redo(command:Command):void|Promise<void>}
