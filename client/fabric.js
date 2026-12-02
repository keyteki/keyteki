import * as fabric from 'fabric';

// Fabric 7 anchors objects at their center. These canvases were laid out from the top-left.
fabric.BaseFabricObject.ownDefaults.originX = 'left';
fabric.BaseFabricObject.ownDefaults.originY = 'top';

export { fabric };
