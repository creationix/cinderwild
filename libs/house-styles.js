// Use the same materials for the workshop and for a whole village.
export const palette=(wall,beam,trim,base,roof,cap,plant)=>({wall,beam,trim,base,roof,cap,plant})
export const localStyles={
  meadow:palette('quartz','oakLog','spruce','stoneBrick','thatch','spruce','leaves'),
  dunes:palette('sandstone','strippedOak','teal','limestone','sandstone','quartz','cactus'),
  mesas:palette('redRock','spruce','sandstone','redBrick','redRock','sandstone','cactus'),
  amber:palette('limestone','oakLog','spruce','cobblestone','clayTile','redBrick','amberLeaves'),
  moor:palette('limestone','spruce','oakLog','slateBrick','thatch','slateBrick','fir'),
  snows:palette('oakPlanks','spruce','strippedOak','stoneBrick','slateTile','snow','fir'),
  blossom:palette('quartz','cherry','redBrick','marble','jadeTile','patina','blossom'),
  cinder:palette('redBrick','basalt','copper','gabbro','slateTile','copper','magma'),
  steppe:palette('sandstone','oakLog','strippedOak','limestone','thatch','oakLog','hay'),
  giants:palette('oakPlanks','spruce','oakLog','mossBrick','jadeTile','spruce','fir'),
  pillars:palette('limestone','slateBrick','stoneBrick','limestone','slateTile','slateBrick','mossBrick'),
  underground:palette('stoneBrick','slateBrick','patina','gabbro','slateBrick','copper','crystal')
}

export const houseStyles={
  slate: { name:'Oak & slate', wall:'quartz',beam:'oakLog',trim:'spruce',base:'stoneBrick',roof:'slateTile',cap:'slateBrick',plant:'leaves' },
  clay: { name:'Limestone & clay', wall:'limestone',beam:'spruce',trim:'oakLog',base:'stoneBrick',roof:'clayTile',cap:'redRock',plant:'leaves' },
  jade: { name:'Marble & jade', wall:'quartz',beam:'spruce',trim:'slateBrick',base:'marble',roof:'jadeTile',cap:'patina',plant:'blossom' },
  straw: { name:'Timber & thatch', wall:'sandstone',beam:'oakLog',trim:'spruce',base:'cobblestone',roof:'thatch',cap:'spruce',plant:'amberLeaves' }
}
