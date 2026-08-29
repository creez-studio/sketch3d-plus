// ============================================================
//  Reference Images — add-on module (v3)
//
//  Upload PNG/JPG/WebP/GIF images and place each one as a plane
//  in the 3D scene, on any of the six world planes
//  (+X / -X / +Y / -Y / +Z / -Z), with sliders for opacity,
//  offset along the plane normal, size and rotation.
//
//  v3 changes:
//   - The on-canvas 3D gizmo was REMOVED. It attached capture-phase
//     pointer handlers to the WebGL canvas and swallowed events, which
//     blocked drawing and made the app feel frozen. This module now
//     installs NO canvas event listeners at all, so it cannot interfere
//     with drawing, orbiting or any existing tool.
//   - Fixed the panel being unresponsive: the old code rebuilt the whole
//     list on 'pointerdown', which detached the very button being pressed
//     before its 'click' could fire — so plane buttons silently did
//     nothing. Rows are now built once and updated in place.
//
//  Self-contained: does not touch strokes, undo, autosave or exports.
//  Reference images are per-session and are not saved with the file.
// ============================================================
(function(){
  'use strict';

  function ready(){
    if(typeof THREE==='undefined' || typeof scene==='undefined' ||
       typeof renderer==='undefined'){
      return setTimeout(ready,50);
    }
    init();
  }
  if(document.readyState==='complete'||document.readyState==='interactive') ready();
  else document.addEventListener('DOMContentLoaded',ready);

  // ── state ────────────────────────────────────────────────
  var refImgs   = [];
  var refGroup  = null;
  var idCounter = 0;

  var PLANES = {
    '+X': { normal: [ 1, 0, 0], up: [0, 0, 1] },
    '-X': { normal: [-1, 0, 0], up: [0, 0, 1] },
    '+Y': { normal: [ 0, 1, 0], up: [0, 0, 1] },
    '-Y': { normal: [ 0,-1, 0], up: [0, 0, 1] },
    '+Z': { normal: [ 0, 0, 1], up: [0, 1, 0] },
    '-Z': { normal: [ 0, 0,-1], up: [0, 1, 0] }
  };

  function init(){
    refGroup = new THREE.Group();
    refGroup.name = 'refImages';
    scene.add(refGroup);
    injectStyles();
    injectTopbarButton();
    injectPanel();
    injectFileInput();
  }

  function dirty(){ if(typeof markDirty==='function') markDirty(); }

  // ── styles ───────────────────────────────────────────────
  function injectStyles(){
    var css = ''+
      '#ri-panel{position:fixed;top:52px;right:calc(10px + env(safe-area-inset-right));z-index:250;'+
        'width:238px;max-height:calc(100vh - 80px);padding:8px;display:none;flex-direction:column;gap:6px;overflow-y:auto}'+
      '#ri-panel.vis{display:flex}'+
      '#ri-hdr{display:flex;align-items:center;justify-content:space-between;font-size:8px;'+
        'letter-spacing:.08em;color:var(--mut);padding:2px 4px}'+
      '#ri-add{width:100%;height:26px;border-radius:6px;border:1px dashed var(--bdr);'+
        'background:transparent;color:var(--ink);font-family:inherit;font-size:8px;letter-spacing:.06em;cursor:pointer}'+
      '#ri-add:hover{background:rgba(var(--ink-r),var(--ink-g),var(--ink-b),.06)}'+
      '#ri-empty{font-size:8px;color:var(--mut);text-align:center;padding:8px 4px;font-style:italic}'+
      '#ri-list{display:flex;flex-direction:column;gap:6px}'+
      '.ri-item{border:1px solid var(--bdr);border-radius:8px;padding:6px;display:flex;flex-direction:column;gap:5px}'+
      '.ri-row{display:flex;align-items:center;gap:5px}'+
      '.ri-thumb{width:34px;height:34px;object-fit:cover;border-radius:4px;border:1px solid var(--bdr);flex-shrink:0}'+
      '.ri-name{flex:1;min-width:0;font-size:7.5px;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
      '.ri-mini{width:22px;height:22px;border:1px solid var(--bdr);background:transparent;color:var(--ink);'+
        'border-radius:4px;font-size:8px;cursor:pointer;font-family:inherit;padding:0;flex-shrink:0}'+
      '.ri-mini:hover{background:rgba(var(--ink-r),var(--ink-g),var(--ink-b),.08)}'+
      '.ri-mini.on{background:rgba(var(--ink-r),var(--ink-g),var(--ink-b),.16);border-color:var(--ink);font-weight:600}'+
      '.ri-mini.danger{color:#b03020;border-color:rgba(176,48,32,.4)}'+
      '.ri-planes{display:grid;grid-template-columns:repeat(6,1fr);gap:3px}'+
      '.ri-planes .ri-mini{width:auto;height:20px;font-size:7px}'+
      '.ri-slider-row{display:flex;align-items:center;gap:4px}'+
      '.ri-slider-lbl{width:34px;font-size:6.5px;color:var(--mut);letter-spacing:.04em;flex-shrink:0}'+
      '.ri-slider{flex:1;height:14px;-webkit-appearance:none;appearance:none;background:transparent;margin:0;cursor:pointer}'+
      '.ri-slider::-webkit-slider-runnable-track{height:2px;background:var(--bdr);border-radius:2px}'+
      '.ri-slider::-moz-range-track{height:2px;background:var(--bdr);border-radius:2px}'+
      '.ri-slider::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:10px;border-radius:50%;'+
        'background:var(--ink);margin-top:-4px;cursor:pointer}'+
      '.ri-slider::-moz-range-thumb{width:10px;height:10px;border-radius:50%;background:var(--ink);border:none;cursor:pointer}'+
      '.ri-slider-val{width:34px;text-align:right;font-size:6.5px;color:var(--ink);flex-shrink:0}';
    var s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
  }

  // ── topbar button ────────────────────────────────────────
  function injectTopbarButton(){
    var bar = document.getElementById('topbar');
    if(!bar){ console.warn('[refimg] topbar not found'); return; }
    var bfile = document.getElementById('bfile');
    var sep = document.createElement('div');
    sep.className = 'tsep';
    var btn = document.createElement('button');
    btn.className = 'btn btn-sm';
    btn.id = 'brefimg';
    btn.title = 'Reference images';
    btn.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" '+
      'stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">'+
      '<rect x="1.5" y="2.5" width="11" height="9" rx="1"/>'+
      '<circle cx="4.5" cy="5.5" r="1"/>'+
      '<path d="M1.5 9L5 6.5L8 8.5L12.5 5.5"/></svg>';
    if(bfile && bfile.parentNode===bar){
      bar.insertBefore(sep, bfile); bar.insertBefore(btn, bfile);
    } else { bar.appendChild(sep); bar.appendChild(btn); }

    btn.addEventListener('click', function(e){
      e.stopPropagation();
      var p = document.getElementById('ri-panel');
      var open = !p.classList.contains('vis');
      p.classList.toggle('vis', open);
      btn.classList.toggle('on', open);
    });
  }

  // ── panel ────────────────────────────────────────────────
  function injectPanel(){
    var p = document.createElement('div');
    p.id = 'ri-panel';
    p.className = 'card';
    p.innerHTML =
      '<div id="ri-hdr"><span>REFERENCE IMAGES</span>'+
        '<button class="ri-mini" id="ri-close" title="Close">&times;</button></div>'+
      '<button id="ri-add" type="button">+ ADD IMAGE(S)</button>'+
      '<div id="ri-empty">No images yet</div>'+
      '<div id="ri-list"></div>';
    document.body.appendChild(p);

    // Keep clicks inside the panel from reaching the canvas / global handlers,
    // but do NOT rebuild any DOM here — that is what broke the buttons before.
    p.addEventListener('pointerdown', function(e){ e.stopPropagation(); });

    document.getElementById('ri-close').addEventListener('click', function(){
      p.classList.remove('vis');
      var b = document.getElementById('brefimg'); if(b) b.classList.remove('on');
    });
    document.getElementById('ri-add').addEventListener('click', function(){
      document.getElementById('ri-file-input').click();
    });
  }

  function injectFileInput(){
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.id = 'ri-file-input';
    inp.accept = 'image/png,image/jpeg,image/jpg,image/webp,image/gif';
    inp.multiple = true;
    inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', function(e){
      var files = e.target.files;
      if(files) for(var i=0;i<files.length;i++) loadImageFile(files[i]);
      inp.value = '';
    });
  }

  function updateEmpty(){
    var em = document.getElementById('ri-empty');
    if(em) em.style.display = refImgs.length ? 'none' : 'block';
  }

  // ── loading ──────────────────────────────────────────────
  function loadImageFile(file){
    if(!file.type || file.type.indexOf('image/')!==0){ toastSafe('Not an image: '+file.name); return; }
    var reader = new FileReader();
    reader.onload = function(ev){
      var img = new Image();
      img.onload = function(){
        var entry = makeEntry(file.name, img);
        refImgs.push(entry);
        applyTransform(entry);
        document.getElementById('ri-list').appendChild(buildRow(entry));
        updateEmpty();
        dirty();
      };
      img.onerror = function(){ toastSafe('Could not decode '+file.name); };
      img.src = ev.target.result;
    };
    reader.onerror = function(){ toastSafe('Could not read '+file.name); };
    reader.readAsDataURL(file);
  }

  function makeEntry(name, img){
    idCounter++;
    var aspect = img.width / img.height;

    var tex = new THREE.Texture(img);
    tex.needsUpdate = true;
    if(THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if(THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    var w = aspect>=1 ? 1 : aspect;
    var h = aspect>=1 ? 1/aspect : 1;
    var geo = new THREE.PlaneGeometry(w, h);
    var mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0.7,
      side: THREE.DoubleSide, depthWrite: false, toneMapped: false
    });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = -0.5;   // behind strokes, in front of the grid

    var container = new THREE.Object3D();
    container.add(mesh);
    refGroup.add(container);

    return {
      id: 'r_'+idCounter, name: name, texture: tex, geo: geo, mat: mat,
      mesh: mesh, container: container, aspect: aspect,
      plane: '+Z', offset: 0, rotation: 0, size: 1,
      opacity: 0.7, visible: true, row: null
    };
  }

  function applyTransform(entry){
    var p = PLANES[entry.plane] || PLANES['+Z'];
    var n  = new THREE.Vector3().fromArray(p.normal);
    var up = new THREE.Vector3().fromArray(p.up);

    entry.container.position.copy(n).multiplyScalar(entry.offset);
    entry.container.up.copy(up);
    entry.container.lookAt(entry.container.position.clone().sub(n));
    entry.container.rotateOnAxis(new THREE.Vector3(0,0,1), entry.rotation);
    entry.container.scale.setScalar(entry.size);
    entry.container.visible = entry.visible;
    entry.mat.opacity = entry.opacity;
    dirty();
  }

  function deleteRef(entry){
    refGroup.remove(entry.container);
    entry.geo.dispose(); entry.mat.dispose(); entry.texture.dispose();
    refImgs = refImgs.filter(function(x){ return x!==entry; });
    if(entry.row && entry.row.parentNode) entry.row.parentNode.removeChild(entry.row);
    updateEmpty();
    dirty();
  }

  // ── row construction (built once, then patched in place) ──
  function buildRow(entry){
    var wrap = document.createElement('div');
    wrap.className = 'ri-item';
    entry.row = wrap;

    // header
    var head = document.createElement('div'); head.className = 'ri-row';
    var thumb = document.createElement('img');
    thumb.className = 'ri-thumb'; thumb.src = entry.texture.image.src; thumb.alt = '';
    var nm = document.createElement('div'); nm.className = 'ri-name';
    nm.textContent = entry.name; nm.title = entry.name;

    var vis = document.createElement('button');
    vis.type = 'button';
    vis.className = 'ri-mini on'; vis.textContent = '●'; vis.title = 'Show / hide';
    vis.addEventListener('click', function(){
      entry.visible = !entry.visible;
      vis.classList.toggle('on', entry.visible);
      vis.textContent = entry.visible ? '●' : '○';
      entry.container.visible = entry.visible;
      dirty();
    });

    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'ri-mini danger'; del.textContent = '×'; del.title = 'Delete';
    del.addEventListener('click', function(){ deleteRef(entry); });

    head.appendChild(thumb); head.appendChild(nm);
    head.appendChild(vis); head.appendChild(del);
    wrap.appendChild(head);

    // plane picker — buttons are created once and only have their
    // 'on' class toggled, so the node pressed is never destroyed mid-click
    var planes = document.createElement('div'); planes.className = 'ri-planes';
    var planeBtns = {};
    ['+X','-X','+Y','-Y','+Z','-Z'].forEach(function(k){
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'ri-mini' + (entry.plane===k ? ' on' : '');
      b.textContent = k;
      b.title = 'Place on the '+k+' plane';
      b.addEventListener('click', function(){
        entry.plane = k;
        Object.keys(planeBtns).forEach(function(key){
          planeBtns[key].classList.toggle('on', key===k);
        });
        applyTransform(entry);
      });
      planeBtns[k] = b;
      planes.appendChild(b);
    });
    wrap.appendChild(planes);

    // sliders
    wrap.appendChild(sliderRow('OPAC', 0, 100, 1, Math.round(entry.opacity*100), '%',
      function(v){ entry.opacity = v/100; entry.mat.opacity = entry.opacity; dirty(); }));
    wrap.appendChild(sliderRow('OFFS', -5, 5, 0.01, entry.offset, '',
      function(v){ entry.offset = v; applyTransform(entry); }));
    wrap.appendChild(sliderRow('SIZE', 0.1, 6, 0.01, entry.size, 'x',
      function(v){ entry.size = v; applyTransform(entry); }));
    wrap.appendChild(sliderRow('ROT', 0, 360, 1, 0, '°',
      function(v){ entry.rotation = v*Math.PI/180; applyTransform(entry); }));

    return wrap;
  }

  function sliderRow(label, min, max, step, value, suffix, onchange){
    var row = document.createElement('div'); row.className = 'ri-slider-row';
    var lb = document.createElement('div'); lb.className = 'ri-slider-lbl'; lb.textContent = label;
    var s = document.createElement('input');
    s.type='range'; s.min=min; s.max=max; s.step=step; s.value=value; s.className='ri-slider';
    var vv = document.createElement('div'); vv.className='ri-slider-val';
    var fmt = function(v){ return (step<1 ? (+v).toFixed(2) : v) + suffix; };
    vv.textContent = fmt(value);
    s.addEventListener('input', function(){
      var v = parseFloat(s.value);
      vv.textContent = fmt(v);
      onchange(v);
    });
    row.appendChild(lb); row.appendChild(s); row.appendChild(vv);
    return row;
  }

  function toastSafe(msg){
    try{ if(typeof toast==='function') toast(msg); else console.log('[refimg]',msg); }
    catch(_){ console.log('[refimg]',msg); }
  }

  // debug handle
  window._refimg = {
    list: function(){
      return refImgs.map(function(e){
        return {id:e.id,name:e.name,plane:e.plane,offset:e.offset,size:e.size,
                rotation:e.rotation,opacity:e.opacity,visible:e.visible,
                pos:e.container.position.toArray()};
      });
    },
    count: function(){ return refImgs.length; }
  };
})();
