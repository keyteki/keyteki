const fabric = require('fabric/node');

// Fabric 7 anchors objects at their center. These canvases were laid out from the top-left.
fabric.BaseFabricObject.ownDefaults.originX = 'left';
fabric.BaseFabricObject.ownDefaults.originY = 'top';

module.exports = fabric;
