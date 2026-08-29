// ============================================================
//  Pure black & white theme
//
//  Forces the whole app — UI chrome and 3D viewport alike — to a
//  strictly monochrome palette: white paper, black ink, grey only
//  where a mid-tone is structurally required (disabled text, grid).
//
//  The base app already ships an 'eink' theme that is close to this,
//  so we reuse its machinery (setUITheme drives _inkRGB and the grid
//  colour sync) and then override the remaining tinted values —
//  the tan canvas background, the coloured axis lines and the
//  per-layer dots — with CSS that wins on specificity.
// ============================================================
(function(){
  'use strict';

  function ready(){
    if(typeof setUITheme!=='function' || typeof setBgColor!=='function' ||
       typeof scene==='undefined'){
      return setTimeout(ready,60);
    }
    init();
  }
  if(document.readyState==='complete'||document.readyState==='interactive') ready();
  else document.addEventListener('DOMContentLoaded',ready);

  function init(){
    injectCSS();
    apply();
    // The app restores its own theme/background from storage shortly after
    // boot; re-apply a few times so ours is the one that sticks.
    [120, 400, 900, 1800, 3000].forEach(function(t){ setTimeout(apply, t); });
    lockThemeButtons();

    // Final guard: the pen colour can be changed at any time by a restore or
    // by the native colour picker, so re-check it just before each stroke.
    // This listener only reads and rewrites a variable — it never calls
    // preventDefault or stopPropagation, so drawing is unaffected.
    if(typeof renderer!=='undefined' && renderer.domElement){
      renderer.domElement.addEventListener('pointerdown', clampPenColor, {passive:true});
    }
  }

  function apply(){
    try{
      setUITheme('eink');            // pure #fff / #000 UI palette
      setBgColor('#ffffff','white'); // white 3D viewport
      if(scene) scene.background = new THREE.Color(0xffffff);
      monoAxes();
      monoSwatches();
      if(typeof markDirty==='function') markDirty();
    }catch(e){ console.warn('[theme-bw]', e); }
  }

  // The drawing palette ships black / white / red / blue / tan. Replace the
  // tinted entries with greys so every mark the app can make is monochrome.
  // Both the visible swatch and its data-c value must change, since the
  // app's click handler reads the colour back out of data-c.
  var GREYS = ['#000000','#ffffff','#808080','#404040','#c0c0c0'];
  function monoSwatches(){
    document.querySelectorAll('.cw').forEach(function(el){
      var parent = el.parentNode;
      // index within its own row so each row gets the same 5-grey ramp
      var idx = Array.prototype.indexOf.call(parent.querySelectorAll('.cw'), el);
      var c = GREYS[idx % GREYS.length];
      el.setAttribute('data-c', c);
      el.dataset.c = c;
      el.style.background = c;
      if(c === '#ffffff') el.style.border = '1px solid #000';
    });

    // The custom colour pickers default to teal/tan; retint them to black so
    // a stray tap can't reintroduce colour, and force the current pen black.
    ['cpick','pb-cpick','scx-cpick','sg-cpick','gc-pcpick','pg-cpick']
      .forEach(function(id){
        var el = document.getElementById(id);
        if(el && el.value !== '#000000') el.value = '#000000';
      });

    clampPenColor();
  }

  // True when a hex colour has equal R, G and B — i.e. it is a shade of grey.
  function isGrey(hex){
    var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex||'');
    return !!m && m[1].toLowerCase()===m[2].toLowerCase()
               && m[2].toLowerCase()===m[3].toLowerCase();
  }

  // The app restores the last-used pen colour from its autosave after boot,
  // which can reintroduce a tinted pen. Snap any non-grey pen back to black.
  function clampPenColor(){
    try{
      if(typeof curColor==='undefined' || isGrey(curColor)) return;
      curColor = '#000000';
      document.querySelectorAll('.cw').forEach(function(c){
        c.classList.toggle('on', c.dataset.c === '#000000');
      });
      var pick = document.getElementById('ccpick-btn');
      if(pick) pick.style.borderColor = '';
    }catch(_){}
  }

  // The 3D axis helper draws red/green/blue lines. Recolour them to
  // black/grey so nothing but black and white appears in the viewport.
  function monoAxes(){
    if(typeof axisGroup==='undefined' || !axisGroup) return;
    axisGroup.traverse(function(o){
      if(o.material && o.material.color) o.material.color.setHex(0x000000);
    });
    if(typeof gridH!=='undefined' && gridH && gridH.material){
      var mats = Array.isArray(gridH.material) ? gridH.material : [gridH.material];
      mats.forEach(function(m){ if(m.color) m.color.setHex(0x999999); });
    }
  }

  // Keep the four theme pills from switching away from monochrome.
  function lockThemeButtons(){
    document.querySelectorAll('.theme-btn').forEach(function(b){
      b.addEventListener('click', function(){ setTimeout(apply, 10); }, true);
    });
    document.querySelectorAll('.bgpop-swatch, #vp-bgpick, #bgpop-pick').forEach(function(b){
      b.addEventListener('click', function(){ setTimeout(apply, 10); }, true);
    });
  }

  function injectCSS(){
    var css = ''+
      // ── core palette: white paper, black ink, for every theme state ──
      ':root, body, body[data-theme], body[data-theme="eink"], body[data-theme="dark"],'+
      'body[data-theme="light"]{'+
        '--bg:#ffffff !important;--bdr:#000000 !important;--ink:#000000 !important;'+
        '--mut:#666666 !important;--pan:#ffffff !important;'+
        '--ink-r:0 !important;--ink-g:0 !important;--ink-b:0 !important;'+
        '--thumb-bdr:#000000 !important;'+
        '--toast-bg:#000000 !important;--toast-fg:#ffffff !important;'+
        '--modal-bg:rgba(0,0,0,.35) !important;--sgizmo-bg:#ffffff !important;}'+

      // paper + panels are flat white with hard black rules
      'html,body{background:#fff !important}'+
      '#cc{background:#fff !important}'+
      '#cc::after{display:none !important}'+          // kill the paper-noise overlay
      '.card{background:#fff !important;border:1px solid #000 !important;'+
        'box-shadow:none !important;backdrop-filter:none !important;'+
        '-webkit-backdrop-filter:none !important}'+

      // buttons: outline-only, invert when active
      '.btn{color:#000 !important}'+
      '.btn:hover,.btn.hover{background:#f0f0f0 !important;color:#000 !important;'+
        'border-color:#000 !important}'+
      '.btn.on{background:#000 !important;color:#fff !important;border-color:#000 !important}'+
      '.btn.on svg{stroke:#fff !important}'+
      '.btn.danger,.btn.danger:hover{color:#000 !important;border-color:#000 !important;'+
        'background:transparent !important}'+

      // axis-tinted controls go monochrome
      '.ax-x,.ax-y,.ax-z,.ax-x.on,.ax-y.on,.ax-z.on,'+
      '.ax-x:hover,.ax-y:hover,.ax-z:hover{color:#000 !important;border-color:#000 !important;'+
        'background:transparent !important}'+
      '.ax-x.on,.ax-y.on,.ax-z.on{background:#000 !important;color:#fff !important}'+

      // layer dots + swatches reduced to outlined circles
      '.ldot{background:#000 !important;border:1px solid #000 !important}'+
      '.bgpop-swatch{border:1px solid #000 !important}'+

      // separators / rules
      '.tsep,.vp-sep{background:#000 !important}'+

      // toasts invert
      '#toast{background:#000 !important;color:#fff !important}'+

      // add-on panels inherit the same rules
      '#ri-panel,#layers-pop{background:#fff !important;border:1px solid #000 !important}'+
      '.ri-mini,.ri-item{border-color:#000 !important;color:#000 !important}'+
      '.ri-mini.on{background:#000 !important;color:#fff !important}'+
      '.ri-mini.danger{color:#000 !important;border-color:#000 !important}'+
      '.ri-slider::-webkit-slider-thumb{background:#000 !important}'+
      '.ri-slider::-moz-range-thumb{background:#000 !important}'+
      '.ri-slider::-webkit-slider-runnable-track{background:#000 !important}'+
      '.ri-slider::-moz-range-track{background:#000 !important}'+
      '.tb-lrow.active{background:#000 !important}'+
      '.tb-lrow.active *{color:#fff !important}'+
      '.tb-lrow.active .lp-name{color:#fff !important}'+
      '.tb-lrow.active .ldot{background:#fff !important;border-color:#fff !important}'+

      // The navigation cube, orbit gizmo and joystick widgets paint their
      // axes in red/green/blue straight onto a 2D canvas, which no CSS
      // variable reaches. Desaturating the canvases themselves keeps the
      // axes readable (as distinct greys) without any colour. The main
      // WebGL canvas (#cc) is deliberately excluded so reference images
      // keep their own colours.
      '#gc,#navcube,#navjoy,#sg-gc,#pg-gc,#pb-gc,#pb-navcube,#pb-navjoy,'+
      '#fps-move-cv,#pb-fps-move-cv,#pb-fps-look-cv{'+
        'filter:grayscale(1) contrast(1.25) !important}';

    var s = document.createElement('style');
    s.id = 'theme-bw';
    s.textContent = css;
    document.head.appendChild(s);
  }

  window._themeBW = { apply: apply };
})();
