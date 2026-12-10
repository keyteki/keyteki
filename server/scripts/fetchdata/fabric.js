const fabric = require('fabric/node');

// Fabric 7 places objects by their centre by default; every layout here is measured from the top left
fabric.FabricObject.ownDefaults.originX = 'left';
fabric.FabricObject.ownDefaults.originY = 'top';

module.exports = fabric;
