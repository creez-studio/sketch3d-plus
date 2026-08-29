// ============================================================
//  Layers+ — unlimited layer addition
//
//  The base app ships five fixed layer slots:
//    0 BG · 1 Sketch · 2 Notes · 3 Merged (special) · 4 Ref (special)
//  Slots 3 and 4 are managed by the app's merge / reference features,
//  so user-created layers start at index 5 and count upward.
//
//  This works because the base app already stores a stroke's layer as a
//  plain number (`s.layer`) and resolves visibility with
//  `layerVisible[layer] !== false` — both of which accept any index.
//  What the app does NOT do is clear the 'active' highlight beyond
//  index 3, so setActiveLayer is wrapped below.
//
//  Layer names / colors live for the session; stroke→layer assignments
//  are saved and loaded by the base app as normal, and any layer index
//  found in a loaded file is re-created here on demand.
// ============================================================
(function(){
  'use strict';

  var FIRST_CUSTOM = 5;      // 0..4 belong to the base app
  var PALETTE = ['#e07020','#8b5cf6','#0891b2','#c026d3','#65a30d',
                 '#dc2626','#2563eb','#ca8a04','#059669','#db2777'];

  var custom = [];           // [{index, name, color, row}]
  var nameSeq = 0;           // sequential label counter, independent of index

  function ready(){
    if(typeof setActiveLayer!=='function' || typeof layerVisible==='undefined' ||
       !document.getElementById('layers-pop')){
      return setTimeout(ready,60);
    }
    init();
  }
  if(document.readyState==='complete'||document.readyState==='interactive') ready();
  else document.addEventListener('DOMContentLoaded',ready);

  function init(){
    injectStyles();
    injectAddButton();
    wrapSetActiveLayer();
    hookLoadRecovery();
  }

  function injectStyles(){
    var css = ''+
      '#lp-add{display:flex;align-items:center;justify-content:center;gap:4px;'+
        'margin:4px 6px 2px;height:24px;border-radius:6px;border:1px dashed var(--bdr);'+
        'background:transparent;color:var(--ink);font-family:inherit;font-size:7.5px;'+
        'letter-spacing:.06em;cursor:pointer;width:calc(100% - 12px)}'+
      '#lp-add:hover{background:rgba(var(--ink-r),var(--ink-g),var(--ink-b),.08)}'+
      '.lp-del{width:16px;height:16px;padding:0;border:none;background:transparent;'+
        'color:var(--mut);font-size:10px;line-height:1;cursor:pointer;flex-shrink:0;border-radius:3px}'+
      '.lp-del:hover{color:#b03020;background:rgba(176,48,32,.1)}'+
      '.tb-lrow .lp-name{font-size:8px;color:var(--ink);font-family:"DM Mono",monospace;flex:1;'+
        'background:transparent;border:none;outline:none;min-width:0;padding:0}'+
      '.tb-lrow .lp-name:focus{text-decoration:underline}';
    var s=document.createElement('style'); s.textContent=css; document.head.appendChild(s);
  }

  function injectAddButton(){
    var pop = document.getElementById('layers-pop');
    var btn = document.createElement('button');
    btn.type='button'; btn.id='lp-add'; btn.textContent='+ ADD LAYER';
    btn.title='Add a new drawing layer';
    btn.addEventListener('click', function(e){
      e.stopPropagation();
      addLayer();
    });
    pop.appendChild(btn);
  }

  function nextIndex(){
    var max = FIRST_CUSTOM - 1;
    custom.forEach(function(c){ if(c.index>max) max=c.index; });
    return max + 1;
  }

  function addLayer(name, index){
    var i = (index==null) ? nextIndex() : index;
    if(custom.some(function(c){ return c.index===i; })) return null;

    var color = PALETTE[(i - FIRST_CUSTOM) % PALETTE.length];
    // Label follows creation order, not the raw index — indices can be
    // sparse after deletes or when recovering layers from a loaded file.
    var label = name || ('Layer '+(++nameSeq));

    // Base app reads/writes this array by index; make sure the slot exists.
    while(layerVisible.length <= i) layerVisible.push(true);
    layerVisible[i] = true;

    var row = document.createElement('div');
    row.className = 'tb-lrow';
    row.id = 'tb-lrow'+i;
    row.setAttribute('data-layer', String(i));

    // eye — id matches the base app's convention so setLayerVisible() finds it
    var eye = document.createElement('button');
    eye.className = 'tb-leye vis'; eye.id = 'tb-leye'+i; eye.textContent = '◉';
    eye.addEventListener('click', function(e){
      e.stopPropagation();
      setLayerVisible(i, !layerVisible[i]);
    });

    var dot = document.createElement('span');
    dot.className = 'ldot';
    dot.style.cssText = 'background:'+color+';width:7px;height:7px;border-radius:50%;flex-shrink:0';

    // editable name
    var nm = document.createElement('input');
    nm.className = 'lp-name'; nm.value = label; nm.spellcheck = false;
    nm.addEventListener('click', function(e){ e.stopPropagation(); });
    nm.addEventListener('keydown', function(e){
      e.stopPropagation();                       // don't trigger app hotkeys
      if(e.key==='Enter') nm.blur();
    });

    var del = document.createElement('button');
    del.className = 'lp-del'; del.textContent = '×'; del.title = 'Delete layer';
    del.addEventListener('click', function(e){
      e.stopPropagation();
      removeLayer(i);
    });

    row.appendChild(eye); row.appendChild(dot); row.appendChild(nm); row.appendChild(del);
    row.addEventListener('click', function(){ setActiveLayer(i); });

    document.getElementById('lp-add').before(row);
    custom.push({index:i, name:label, color:color, row:row});
    setActiveLayer(i);
    return i;
  }

  function removeLayer(i){
    var rec = custom.filter(function(c){ return c.index===i; })[0];
    if(!rec) return;

    var owned = (typeof strokes!=='undefined')
      ? strokes.filter(function(s){ return s.layer===i; }) : [];
    if(owned.length && !confirm('Delete this layer and its '+owned.length+' stroke(s)?')) return;

    // Remove the strokes that live on this layer.
    owned.forEach(function(s){
      scene.remove(s.mesh);
      var idx = strokes.indexOf(s);
      if(idx>-1) strokes.splice(idx,1);
    });

    if(rec.row && rec.row.parentNode) rec.row.parentNode.removeChild(rec.row);
    custom = custom.filter(function(c){ return c.index!==i; });
    layerVisible[i] = true;

    if(typeof activeLayer!=='undefined' && activeLayer===i) setActiveLayer(1);
    if(typeof applyLayerVisibility==='function') applyLayerVisibility();
    if(typeof markDirty==='function') markDirty();
  }

  // The base app's setActiveLayer only clears the highlight on rows 0..3,
  // so custom rows would keep a stale 'active' class. Wrap it.
  function wrapSetActiveLayer(){
    var orig = window.setActiveLayer;
    window.setActiveLayer = function(i){
      orig(i);
      custom.forEach(function(c){ c.row.classList.toggle('active', c.index===i); });
      // base rows 0..4 — clear when a custom layer is active
      for(var j=0;j<=4;j++){
        var r = document.getElementById('tb-lrow'+j);
        if(r) r.classList.toggle('active', j===i);
      }
    };
  }

  // If a restored file contains strokes on layer indices we have no row for,
  // recreate those layers so the strokes stay reachable and toggleable.
  // This runs only during the app's restore window — a permanent interval
  // would keep resurrecting layers the user had just deleted.
  function hookLoadRecovery(){
    var runs = 0;
    var timer = setInterval(function(){
      if(++runs > 6) return clearInterval(timer);
      if(typeof strokes==='undefined' || !strokes.length) return;
      var seen = {};
      strokes.forEach(function(s){
        if(typeof s.layer==='number' && s.layer>=FIRST_CUSTOM) seen[s.layer]=true;
      });
      Object.keys(seen).forEach(function(k){
        var i = parseInt(k,10);
        if(!custom.some(function(c){ return c.index===i; })) addLayer(null, i);
      });
    }, 500);
  }

  window._layersPlus = {
    add: addLayer,
    remove: removeLayer,
    list: function(){ return custom.map(function(c){
      return {index:c.index, name:c.row.querySelector('.lp-name').value,
              visible: layerVisible[c.index]!==false};
    }); }
  };
})();
