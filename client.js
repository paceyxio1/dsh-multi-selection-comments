window.__ModuleLoader__.load({
  id: "dsh-plugin-multi-selection-comments",
  factory: function (require) {
    // DSH 0.2 moved snapshot stores out of client-runtime. Keep 0.1 support.
    var hostRequire = require;
    require = function (id) {
      if (id === '@deepseek-ai/dsh-client-runtime/client') {
        try { return hostRequire('@deepseek-ai/dsh-client-store'); }
        catch (_) { return hostRequire(id); }
      }
      return hostRequire(id);
    };
    var module = { exports: {} };
    var exports = module.exports;
    (function (module, exports, require) {
"use strict";var Z=Object.defineProperty;var qe=Object.getOwnPropertyDescriptor;var Ne=Object.getOwnPropertyNames;var Te=Object.prototype.hasOwnProperty;var Le=(e,n)=>{for(var r in n)Z(e,r,{get:n[r],enumerable:!0})},Pe=(e,n,r,o)=>{if(n&&typeof n=="object"||typeof n=="function")for(let t of Ne(n))!Te.call(e,t)&&t!==r&&Z(e,t,{get:()=>n[t],enumerable:!(o=qe(n,t))||o.enumerable});return e};var Ae=e=>Pe(Z({},"__esModule",{value:!0}),e);var at={};Le(at,{apply:()=>it,commentCountLabel:()=>O,composeSubmission:()=>Y,ensureEmptyDraftSentinel:()=>V,inject:()=>$e,name:()=>ze,parseSubmission:()=>D,stripEmptyDraftSentinel:()=>_});module.exports=Ae(at);var g=require("react"),ye=require("@deepseek-ai/dsh-client-runtime/client");function H(e){let n=e.reflect.get("uiSession");return n?.adapter?n.adapter.current.getSnapshot().key:e.sessions.list.getSnapshot().current}function q(){return typeof document>"u"?!1:document.documentElement.lang.toLowerCase().startsWith("zh")}var de="__DSH_ANNOT__",K="__dshSelectionComments",Me="[data-sidebar-browser-frame]",Re='[class*="_addressBox"]',ce="data-dqt-browser-annotate",Q="dqt-browser-annotate-style",U="dqt-browser-annotate",_e=['<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"',' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">','<path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/>','<path d="M8 9h8M8 13h5"/></svg>'].join(""),ue=String.raw`(function () {
  var FLAG = '__dshSelectionComments';
  var MARKER = '__DSH_ANNOT__';
  var NS = 'dsc-annot';
  var existing = window[FLAG];
  if (existing) { existing.setEnabled(true); return 'ok'; }

  var enabled = false;
  var box = null, panel = null, preview = null, sourceEl = null, textarea = null, pending = null;

  var CSS =
    '.' + NS + '-box{position:fixed;z-index:2147483000;pointer-events:none;border:2px solid #6b8cff;background:rgba(107,140,255,.16);border-radius:3px;box-sizing:border-box}' +
    '.' + NS + '-panel{position:fixed;z-index:2147483001;width:340px;box-sizing:border-box;padding:12px;border:1px solid rgba(0,0,0,.14);border-radius:14px;background:#fff;box-shadow:0 12px 36px rgba(0,0,0,.26);color:#1f1f1f;font:14px/20px system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '.' + NS + '-label{color:#8a8a8a;font-weight:600;font-size:13px}' +
    '.' + NS + '-value{max-height:70px;overflow:auto;margin:3px 0 9px;white-space:pre-wrap;overflow-wrap:anywhere;color:#1f1f1f}' +
    '.' + NS + '-input{box-sizing:border-box;width:100%;min-height:62px;resize:vertical;border:1px solid rgba(0,0,0,.16);border-radius:10px;padding:8px 10px;font:inherit;outline:none}' +
    '.' + NS + '-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}' +
    '.' + NS + '-actions button{border:0;border-radius:9px;padding:7px 12px;font:inherit;cursor:pointer}' +
    '.' + NS + '-cancel{background:transparent;color:#666}' +
    '.' + NS + '-add{background:#171717;color:#fff}';

  function installCss() {
    try {
      if (typeof CSSStyleSheet === 'function' && document.adoptedStyleSheets) {
        var sheet = new CSSStyleSheet();
        sheet.replaceSync(CSS);
        document.adoptedStyleSheets = document.adoptedStyleSheets.concat([sheet]);
        return;
      }
    } catch (e) {}
    var style = document.createElement('style');
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function send(payload) {
    try { console.log(MARKER + JSON.stringify(payload)); } catch (e) {}
  }

  function isOurs(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node === box) return true;
    return !!(node.closest && node.closest('.' + NS + '-panel'));
  }

  function ownClasses(node) {
    var raw = typeof node.className === 'string' ? node.className.split(/\s+/) : [];
    var kept = [];
    for (var i = 0; i < raw.length && kept.length < 2; i++) {
      if (raw[i] && raw[i].indexOf(NS + '-') !== 0) kept.push(raw[i]);
    }
    return kept;
  }

  function describe(node) {
    var text = node.tagName.toLowerCase();
    var id = node.getAttribute ? node.getAttribute('id') : null;
    if (id) text += '#' + id;
    var kept = ownClasses(node);
    if (kept.length) text += '.' + kept.join('.');
    return text;
  }

  function selectorFor(el) {
    var parts = [];
    var node = el;
    var guard = 0;
    while (node && node.nodeType === 1 && guard < 6) {
      guard++;
      var part = node.tagName.toLowerCase();
      var id = node.getAttribute ? node.getAttribute('id') : null;
      if (id && /^[A-Za-z][A-Za-z0-9_-]*$/.test(id)) {
        var unique = false;
        try { unique = document.querySelectorAll('#' + id).length === 1; } catch (e) {}
        if (unique) { parts.unshift('#' + id); break; }
      }
      var kept = ownClasses(node);
      if (kept.length) part += '.' + kept.join('.');
      var parent = node.parentElement;
      if (parent) {
        var same = [];
        for (var j = 0; j < parent.children.length; j++) {
          if (parent.children[j].tagName === node.tagName) same.push(parent.children[j]);
        }
        if (same.length > 1) part += ':nth-of-type(' + (same.indexOf(node) + 1) + ')';
      }
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.join(' > ');
  }

  function outline(el) {
    var lines = [];
    function walk(node, depth) {
      if (lines.length >= 12 || depth > 2) return;
      var indent = '';
      for (var i = 0; i < depth; i++) indent += '  ';
      lines.push(indent + '<' + describe(node) + '>');
      var kids = node.children;
      for (var j = 0; j < kids.length && j < 8; j++) walk(kids[j], depth + 1);
    }
    walk(el, 0);
    return lines.join('\n');
  }

  function pageLabel() {
    return (location.host || location.protocol) + (location.pathname || '');
  }

  function ensureBox() {
    if (box) return box;
    box = document.createElement('div');
    box.className = NS + '-box';
    box.style.display = 'none';
    document.documentElement.appendChild(box);
    return box;
  }

  function moveBox(rect) {
    var el = ensureBox();
    el.style.display = 'block';
    el.style.left = rect.left + 'px';
    el.style.top = rect.top + 'px';
    el.style.width = rect.width + 'px';
    el.style.height = rect.height + 'px';
  }

  function hideBox() {
    if (box) box.style.display = 'none';
  }

  function closePanel() {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null; preview = null; sourceEl = null; textarea = null; pending = null;
    hideBox();
  }

  function label(text) {
    var el = document.createElement('div');
    el.className = NS + '-label';
    el.textContent = text;
    return el;
  }

  function value(text) {
    var el = document.createElement('div');
    el.className = NS + '-value';
    el.textContent = text;
    return el;
  }

  function openPanel(payload, rect) {
    closePanel();
    pending = payload;
    panel = document.createElement('div');
    panel.className = NS + '-panel';
    sourceEl = value(payload.source);
    preview = value(payload.selectedText);
    textarea = document.createElement('textarea');
    textarea.className = NS + '-input';
    textarea.placeholder = '输入对 AI 的后续要求';

    var actions = document.createElement('div');
    actions.className = NS + '-actions';
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = NS + '-cancel';
    cancel.textContent = '取消';
    var add = document.createElement('button');
    add.type = 'button';
    add.className = NS + '-add';
    add.textContent = '添加到对话';
    actions.appendChild(cancel);
    actions.appendChild(add);

    panel.appendChild(label('来源'));
    panel.appendChild(sourceEl);
    panel.appendChild(label('所选内容'));
    panel.appendChild(preview);
    panel.appendChild(label('你的要求（可选）'));
    panel.appendChild(textarea);
    panel.appendChild(actions);
    document.documentElement.appendChild(panel);

    var left = Math.max(8, Math.min(rect ? rect.left : 16, window.innerWidth - 356));
    var top = Math.max(8, Math.min((rect ? rect.bottom : 16) + 8, window.innerHeight - panel.offsetHeight - 8));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';

    cancel.addEventListener('click', function (event) {
      event.stopPropagation();
      closePanel();
    });
    add.addEventListener('click', function (event) {
      event.stopPropagation();
      if (!pending) return;
      send({
        kind: pending.kind,
        selectedText: pending.selectedText,
        source: pending.source,
        userComment: textarea ? textarea.value : ''
      });
      closePanel();
    });
    textarea.addEventListener('keydown', function (event) {
      event.stopPropagation();
      if (event.key === 'Escape') { closePanel(); return; }
      if (event.key !== 'Enter' || event.isComposing) return;
      if (event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      add.click();
    });
    textarea.focus();
  }

  function elementPayload(el) {
    var text = (el.innerText || el.textContent || '').replace(/^\s+/, '').replace(/\s+$/, '');
    if (text.length > 1200) text = text.slice(0, 1200) + '...';
    return {
      kind: 'element',
      selectedText: text || '<' + describe(el) + '>',
      source: pageLabel() + ' > ' + selectorFor(el) + '\n' + outline(el)
    };
  }

  function textPayload(text, anchor) {
    var el = anchor && anchor.nodeType === 1 ? anchor : document.body;
    return {
      kind: 'text',
      selectedText: text,
      source: pageLabel() + ' > ' + selectorFor(el)
    };
  }

  function onMouseMove(event) {
    if (!enabled) return;
    var el = event.target;
    if (isOurs(el) || !el || el.nodeType !== 1 || el === document.body || el === document.documentElement) {
      hideBox();
      return;
    }
    moveBox(el.getBoundingClientRect());
  }

  function onClick(event) {
    if (!enabled || isOurs(event.target)) return;
    var selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.toString().trim()) return;
    var el = event.target;
    if (!el || el.nodeType !== 1) return;
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
    openPanel(elementPayload(el), el.getBoundingClientRect());
  }

  function onMouseUp(event) {
    if (!enabled || isOurs(event.target)) return;
    var selection = window.getSelection();
    if (!selection || selection.isCollapsed) return;
    var text = selection.toString().replace(/^\s+/, '').replace(/\s+$/, '');
    if (!text) return;
    var node = selection.anchorNode;
    var anchor = node && node.nodeType === 1 ? node : (node ? node.parentElement : null);
    var rect = null;
    try { rect = selection.getRangeAt(0).getBoundingClientRect(); } catch (e) {}
    openPanel(textPayload(text, anchor), rect);
  }

  function onKeyDown(event) {
    if (!enabled || event.key !== 'Escape') return;
    closePanel();
  }

  function setEnabled(next) {
    enabled = !!next;
    if (!enabled) { closePanel(); }
  }

  installCss();
  document.addEventListener('mousemove', onMouseMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('mouseup', onMouseUp, true);
  document.addEventListener('keydown', onKeyDown, true);

  window[FLAG] = { setEnabled: setEnabled, isEnabled: function () { return enabled; } };
  setEnabled(true);
  return 'ok';
})();`;function pe(e){let n=e.parentElement;for(let r=0;n&&r<8;r+=1,n=n.parentElement){let o=n.querySelector(Re);if(o)return{anchor:o}}return null}async function W(e,n){let r=e.executeJavaScript;if(typeof r!="function")return!1;try{return await r.call(e,n),!0}catch{return!1}}function me(e,n,r=()=>!0){if(typeof document>"u")return{dispose:()=>{},refresh:()=>{}};let o=new WeakMap,t=0,s=0,i=!1,l=m=>{let u=q();m.button.innerHTML=_e,m.button.title=m.enabled?u?"\u9000\u51FA\u6807\u6CE8\u6A21\u5F0F":"Stop annotating":u?"\u6807\u6CE8\uFF1A\u9009\u62E9\u9875\u9762\u5143\u7D20\u6216\u6587\u5B57":"Annotate an element or text",m.button.setAttribute("aria-label",m.button.title),m.button.setAttribute("aria-pressed",m.enabled?"true":"false")},d=()=>{if(document.getElementById(Q))return;let m=document.createElement("style");m.id=Q,m.textContent=`
.${U}{display:inline-flex;align-items:center;justify-content:center;line-height:0}
.${U}[aria-pressed="true"]{color:var(--dsw-alias-state-business-primary,#6b8cff);background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));border-radius:8px}
`,document.head.append(m)},p=async(m,u)=>{if(!r())return;if(u.enabled){u.enabled=!1,l(u),u.injected&&await W(m,`window.${K} && window.${K}.setEnabled(false)`);return}let a=await W(m,ue);u.injected=a,u.enabled=a,l(u),a||(u.button.title=q()?"\u5F53\u524D\u9875\u9762\u4E0D\u652F\u6301\u6807\u6CE8\uFF08\u65E0\u6CD5\u6CE8\u5165\u811A\u672C\uFF09":"This page cannot be annotated (script injection unavailable)",u.button.setAttribute("aria-label",u.button.title))},b=m=>{if(!r())return;let u=m,a=typeof u.message=="string"?u.message:typeof u.detail?.message=="string"?u.detail.message:"";if(!a.startsWith(de))return;let f;try{f=JSON.parse(a.slice(de.length))}catch{return}let w=e(),y=typeof f.selectedText=="string"?f.selectedText.trim():"";w===void 0||!y||n(w,y,typeof f.userComment=="string"?f.userComment:"",typeof f.source=="string"?f.source:"")},x=(m,u)=>{u.enabled&&W(m,ue).then(a=>{u.injected=a,a||(u.enabled=!1,l(u))})},h=m=>{if(!r())return;let u=o.get(m);if(u){if(u.button.isConnected)return;let E=pe(m);if(E===null)return;l(u),E.anchor.insertAdjacentElement("afterend",u.button);return}let a=pe(m);if(a===null)return;let f=document.createElement("button");f.type="button",f.setAttribute(ce,""),d();let w=a.anchor.parentElement?.querySelector('button[class*="_tool"]');w?f.className=`${w.className} ${U}`:(f.className=U,f.style.cssText="margin-left:6px;width:26px;height:26px;padding:0;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,#ddd);background:var(--dsw-specific-input-major,#fff);color:var(--dsw-alias-label-primary,#222);cursor:pointer");let y={button:f,enabled:!1,injected:!1};o.set(m,y),l(y),f.addEventListener("click",E=>{E.preventDefault(),E.stopPropagation(),p(m,y)}),m.addEventListener("console-message",b),m.addEventListener("dom-ready",()=>x(m,y)),a.anchor.insertAdjacentElement("afterend",f)},v=()=>{if(s=Date.now(),i)return;let m=Array.from(document.querySelectorAll(Me));if(!r()){for(let u of m){let a=o.get(u);a!==void 0&&(a.enabled&&(a.enabled=!1,l(a),a.injected&&W(u,`window.${K} && window.${K}.setEnabled(false)`)),a.button.remove())}return}for(let u of m)h(u)},C=()=>{if(i||t!==0)return;let m=Math.max(0,400-(Date.now()-s));t=window.setTimeout(()=>{t=0,v()},m)};v();let N=new MutationObserver(C);return N.observe(document.body,{childList:!0,subtree:!0}),{dispose:()=>{i=!0,t!==0&&window.clearTimeout(t),N.disconnect();for(let m of Array.from(document.querySelectorAll(`[${ce}]`)))m.remove();document.getElementById(Q)?.remove()},refresh:v}}var ee="multi-selection-comments",De=["chat","sidebar","browser"],R={chat:!0,sidebar:!0,browser:!0};function te(e){let n=e!==null&&typeof e=="object"?e:{},r={...R};for(let o of De){let t=n[o];typeof t=="boolean"&&(r[o]=t)}return r}function fe(e){return e.status==="ready"?te(e.value):{...R}}var ne=require("react");var S=require("react/jsx-runtime"),Oe=`
.dqt-scope-settings{display:flex;flex-direction:column;gap:12px;box-sizing:border-box;width:100%;min-width:0;padding:8px 0;color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-sans,system-ui,sans-serif)}
.dqt-scope-title{margin:0;font-size:18px;line-height:28px;font-weight:500}
.dqt-scope-intro{margin:0 0 6px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.dqt-scope-card{min-width:0;padding:0 16px;border:0.5px solid var(--dsw-alias-settings-card-stroke,#e3e5e8);border-radius:var(--dsw-radius-xl,16px);background:var(--dsw-alias-settings-card-fill,transparent)}
.dqt-scope-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:16px 0;border-bottom:0.5px solid var(--dsw-alias-border-l2,#e5e5e5)}
.dqt-scope-row:last-child{border-bottom:none}
.dqt-scope-row-text{min-width:0}
.dqt-scope-row-title{font-size:14px;line-height:20px}
.dqt-scope-row-description{margin-top:4px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dqt-scope-switch{box-sizing:border-box;position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;background:var(--dsw-alias-border-l3,#c9cbcf);cursor:pointer}
.dqt-scope-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary,#4d6bfe)}
.dqt-scope-switch:disabled{cursor:default;opacity:.5}
.dqt-scope-switch:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#6b8cff);outline-offset:2px}
.dqt-scope-thumb{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground,#fff);transition:transform 120ms ease}
.dqt-scope-switch[aria-checked="false"] .dqt-scope-thumb{background:var(--dsw-alias-switch-thumb,#fff)}
.dqt-scope-switch[aria-checked="true"] .dqt-scope-thumb{transform:translateX(16px)}
.dqt-scope-note{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dqt-scope-error{font-size:12px;line-height:18px;color:var(--dsw-alias-state-danger,#d93025)}
`,je=["chat","sidebar","browser"],Fe={chat:{zh:{title:"\u5BF9\u8BDD\u6D88\u606F",description:"\u5728 AI \u56DE\u590D\u4E2D\u9009\u62E9\u6587\u5B57\uFF0C\u4E3A\u9009\u4E2D\u7684\u5185\u5BB9\u6DFB\u52A0\u8BC4\u8BBA"},en:{title:"Chat messages",description:"Select text in assistant replies to add a comment on it"}},sidebar:{zh:{title:"\u4FA7\u680F\u6587\u4EF6",description:"\u5728\u4FA7\u680F\u7684\u6587\u4EF6\u9884\u89C8\u3001\u53D8\u66F4\u5BA1\u9605\u548C\u6587\u4EF6\u6811\u4E2D\u9009\u62E9\u6587\u5B57"},en:{title:"Sidebar files",description:"Select text in sidebar file previews, change reviews, and the file tree"}},browser:{zh:{title:"\u4FA7\u680F\u6D4F\u89C8\u5668",description:"\u5728\u4FA7\u680F\u6253\u5F00\u7684\u7F51\u9875\u4E0A\u663E\u793A\u6807\u6CE8\u6309\u94AE\uFF0C\u9009\u53D6\u9875\u9762\u5143\u7D20\u6216\u6587\u5B57"},en:{title:"Sidebar browser",description:"Show the annotate button on pages opened in the sidebar to pick elements or text"}}};function ge({useScopePreferences:e,setScope:n}){let r=e(x=>x),[o,t]=(0,ne.useState)(null),[s,i]=(0,ne.useState)(!1),l=q(),d=r.status==="ready"?te(r.value):void 0,p=o!==null||r.status!=="ready"||!r.writable,b=(x,h)=>{p||(i(!1),t(x),n(x,h).then(v=>{v||i(!0)},()=>{i(!0)}).finally(()=>{t(null)}))};return(0,S.jsxs)("div",{className:"dqt-scope-settings",children:[(0,S.jsx)("style",{children:Oe}),(0,S.jsx)("h2",{className:"dqt-scope-title",children:l?"\u5212\u8BCD\u8BC4\u8BBA":"Selection comments"}),(0,S.jsx)("p",{className:"dqt-scope-intro",children:l?"\u9009\u62E9\u5728\u54EA\u4E9B\u533A\u57DF\u542F\u7528\u5212\u8BCD\u8BC4\u8BBA\u3002\u5173\u95ED\u67D0\u4E2A\u533A\u57DF\u540E\uFF0C\u5728\u8BE5\u5904\u9009\u4E2D\u6587\u5B57\u4E0D\u518D\u5F39\u51FA\u6807\u6CE8\u6846\uFF1B\u5DF2\u53D1\u9001\u6D88\u606F\u91CC\u7684\u5F15\u7528\u80F6\u56CA\u4ECD\u4F1A\u4FDD\u7559\u3002":"Choose where selection comments are available. When a scope is off, selecting text there no longer opens the comment box; chips in already-sent messages stay visible."}),(0,S.jsx)("div",{className:"dqt-scope-card",children:je.map(x=>{let h=Fe[x][l?"zh":"en"],v=d!==void 0?d[x]:!0;return(0,S.jsxs)("div",{className:"dqt-scope-row",children:[(0,S.jsxs)("div",{className:"dqt-scope-row-text",children:[(0,S.jsx)("div",{className:"dqt-scope-row-title",children:h.title}),(0,S.jsx)("div",{className:"dqt-scope-row-description",children:h.description})]}),(0,S.jsx)("button",{type:"button",role:"switch","aria-checked":v,"aria-label":h.title,disabled:p,className:"dqt-scope-switch",onClick:()=>{b(x,!v)},children:(0,S.jsx)("span",{className:"dqt-scope-thumb"})})]},x)})}),s?(0,S.jsx)("div",{className:"dqt-scope-error",role:"alert",children:l?"\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002":"Could not save the change. Please try again."}):null,r.status==="loading"?(0,S.jsx)("div",{className:"dqt-scope-note",role:"status",children:l?"\u6B63\u5728\u8BFB\u53D6\u8BBE\u7F6E\u2026":"Loading settings\u2026"}):null,r.status==="unavailable"?(0,S.jsx)("div",{className:"dqt-scope-note",role:"status",children:l?"\u5F53\u524D\u73AF\u5883\u672A\u63D0\u4F9B\u6B64\u8BBE\u7F6E\uFF0C\u6240\u6709\u533A\u57DF\u4FDD\u6301\u542F\u7528\u3002":"This deployment does not serve these settings; every scope stays enabled."}):null,r.status==="ready"&&!r.writable?(0,S.jsx)("div",{className:"dqt-scope-note",role:"status",children:l?"\u5F53\u524D\u914D\u7F6E\u4E3A\u53EA\u8BFB\uFF0C\u65E0\u6CD5\u4FEE\u6539\u3002":"These settings are read-only in this profile."}):null]})}var T="<selection_comments>",se="</selection_comments>";function V(e){return e.includes("\u2063")?e:`${e}\u2063`}function _(e){return e.replace("\u2063","")}function oe(e){return e.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")}function re(e){return e.replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&amp;","&")}function Y(e,n){if(n.length===0)return e;let r=n.map((t,s)=>{let i=t.source?.trim();return[`  <comment index="${s+1}">`,...i?[`    <source>${oe(i)}</source>`]:[],`    <selected_text>${oe(t.selectedText.trim())}</selected_text>`,`    <user_comment>${oe(t.userComment.trim())}</user_comment>`,"  </comment>"].join(`
`)}),o=[T,...r,se].join(`
`);return e.trim()?`${o}

${e.trimEnd()}`:o}function D(e){let n=e.indexOf(T),r=e.indexOf(se,n+T.length);if(n<0||r<0||e.slice(0,n).trim())return null;let o=e.slice(n+T.length,r),t=[],s=/<comment\s+index="(\d+)">\s*(?:<source>([\s\S]*?)<\/source>\s*)?<selected_text>([\s\S]*?)<\/selected_text>\s*<user_comment>([\s\S]*?)<\/user_comment>\s*<\/comment>/g;for(let i of o.matchAll(s)){let l={id:`sent-${i[1]??t.length+1}`,selectedText:re(i[3]??"").trim(),userComment:re(i[4]??"").trim()},d=i[2]===void 0?"":re(i[2]).trim();d&&(l.source=d),t.push(l)}return t.length===0?null:{comments:t,body:e.slice(r+se.length).trimStart()}}function O(e,n){return n?`${e} \u6761\u9009\u4E2D\u5185\u5BB9`:`${e} comment${e===1?"":"s"}`}var c=require("react/jsx-runtime"),ze="multi-selection-comments",$e=["sessions","slots"],I="dsh-multi-selection-comments-popup",be="dsh-plugin-multi-selection-comments/style",Be=["[data-document-preview]","[data-textpreview-body]","[data-document-markdown]","[data-code-preview]","[data-html-preview]","[data-image-preview]","[data-files-body]","[data-changes-review]","[data-review-view]","[data-diff-line]"].join(","),z=(0,ye.createSnapshotStore)({bySession:{}}),ae={...R};function he(e){return ae[e]}function Se(e){console.info("[multi-selection-comments]",e)}function $(e){return String(e)}function Ee(e,n,r,o){let t=o?.trim(),s={id:globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random()}`,selectedText:n.trim(),userComment:r.trim(),...t?{source:t}:{}};z.update(i=>{let l=$(e);i.bySession[l]=[...i.bySession[l]??[],s]})}function He(e,n){z.update(r=>{let o=$(e);r.bySession[o]=(r.bySession[o]??[]).filter(t=>t.id!==n)})}function ve(e){z.update(n=>{delete n.bySession[$(e)]})}function ke(){return(0,c.jsxs)("svg",{width:"17",height:"17",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.8",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",children:[(0,c.jsx)("path",{d:"M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"}),(0,c.jsx)("path",{d:"M8 9h8M8 13h5"})]})}function Ke({attachments:e,loadImage:n}){let[r,o]=(0,g.useState)([]);return(0,g.useEffect)(()=>{let t=!0;return Promise.all(e.map(s=>n(s).catch(()=>""))).then(s=>{t&&o(s)}),()=>{t=!1}},[e,n]),r.length===0?null:(0,c.jsx)("div",{className:"dqt-sent-images",children:r.map((t,s)=>t?(0,c.jsx)("img",{src:t,alt:""},s):null)})}function Ue({comments:e}){let[n,r]=(0,g.useState)(!1),o=(0,g.useRef)(null),t=(0,g.useRef)(null),s=q(),i=(0,g.useCallback)(()=>{o.current!==null&&(clearTimeout(o.current),o.current=null),r(!0)},[]),l=(0,g.useCallback)(()=>{o.current!==null&&clearTimeout(o.current),o.current=setTimeout(()=>{o.current=null,r(!1)},250)},[]),d=(0,g.useCallback)(p=>{p.relatedTarget instanceof Node&&p.currentTarget.contains(p.relatedTarget)||l()},[l]);return(0,g.useEffect)(()=>{let p=t.current;if(!p)return;let b=()=>i();return p.addEventListener(B,b),()=>p.removeEventListener(B,b)},[i]),(0,g.useEffect)(()=>()=>{o.current!==null&&clearTimeout(o.current)},[]),(0,c.jsxs)("div",{ref:t,className:"dqt-sent-annotations dqt-hover-bridge",onMouseEnter:i,onMouseLeave:d,children:[n?(0,c.jsx)("div",{className:"dqt-sent-card",children:e.map((p,b)=>(0,c.jsxs)("div",{className:"dqt-sent-card-row",children:[(0,c.jsxs)("span",{className:"dqt-detail-index",children:[b+1,"."]}),(0,c.jsxs)("div",{children:[p.source?(0,c.jsxs)(c.Fragment,{children:[(0,c.jsx)("div",{className:"dqt-detail-label",children:s?"\u6765\u6E90\uFF1A":"Source:"}),(0,c.jsx)("div",{className:"dqt-detail-text dqt-detail-source",children:p.source})]}):null,(0,c.jsx)("div",{className:"dqt-detail-label",children:s?"\u6240\u9009\u6587\u672C\uFF1A":"Selected text:"}),(0,c.jsx)("div",{className:"dqt-detail-text",children:p.selectedText}),(0,c.jsx)("div",{className:"dqt-detail-label dqt-comment-label",children:s?"\u4F60\u7684\u8981\u6C42\uFF1A":"User comment:"}),(0,c.jsx)("div",{className:"dqt-detail-text",children:p.userComment})]})]},p.id))}):null,(0,c.jsxs)("span",{className:"dqt-sent-chip",tabIndex:0,onFocus:i,onBlur:l,children:[(0,c.jsx)(ke,{}),(0,c.jsx)("span",{children:s?`${e.length} \u6761\u9009\u4E2D\u5185\u5BB9`:`${e.length} annotation${e.length===1?"":"s"}`})]})]})}function Ce({content:e,loadImage:n}){let r=Array.isArray(e)?e:[],o=r.filter(d=>d.type==="text"&&typeof d.text=="string").map(d=>d.text??"").join(""),t=null;try{t=D(o)}catch(d){console.error("[multi-selection-comments] failed to parse a sent envelope:",d)}let s=t?.body??o,i=r.filter(d=>d.type==="image"&&d.attachment!==void 0).map(d=>d.attachment),l=r.filter(d=>d.type!=="text"&&d.type!=="image");return(0,c.jsx)("div",{className:"dqt-sent-user-row",children:(0,c.jsxs)("div",{className:"dqt-sent-user-stack",children:[t?(0,c.jsx)(Ue,{comments:t.comments}):null,i.length>0?(0,c.jsx)(Ke,{attachments:i,loadImage:n}):null,s||l.length>0?(0,c.jsxs)("div",{className:"dqt-sent-user-bubble",children:[s?(0,c.jsx)("span",{children:s}):null,l.map((d,p)=>(0,c.jsx)("pre",{className:"dqt-sent-extra",children:JSON.stringify(d,null,2)},p))]}):null]})})}function xe({node:e,loadImage:n}){return(0,c.jsx)(Ce,{content:e?.data?.content??[],loadImage:n})}function we({node:e,loadImage:n}){return(0,c.jsx)(Ce,{content:e?.data?.content??[],loadImage:n})}var We='[data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]',Ve=".dsh-multi-selection-comments-popup, .dqt-sent-user-row, .dqt-sent-annotations, .dqt-details";function Ye(){let e=document.createElementNS("http://www.w3.org/2000/svg","svg");e.setAttribute("width","17"),e.setAttribute("height","17"),e.setAttribute("viewBox","0 0 24 24"),e.setAttribute("fill","none"),e.setAttribute("stroke","currentColor"),e.setAttribute("stroke-width","1.8"),e.setAttribute("stroke-linecap","round"),e.setAttribute("stroke-linejoin","round"),e.setAttribute("aria-hidden","true");for(let n of["M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z","M8 9h8M8 13h5"]){let r=document.createElementNS("http://www.w3.org/2000/svg","path");r.setAttribute("d",n),e.appendChild(r)}return e}var ie="dqt-sent-card-layer",B="dqt-hover-keep",Ge=".dqt-pending-annotations, .dqt-sent-annotations",L=null,le=[],F;function X(){F!==void 0&&(clearTimeout(F),F=void 0)}function G(){X(),F=setTimeout(()=>{F=void 0,L&&(L.style.display="none")},250)}function j(){X(),L&&(L.style.display="none")}function Xe(){if(L)return L;let e=document.createElement("div");e.className=ie,e.setAttribute("role","dialog"),e.addEventListener("mouseenter",X),e.addEventListener("mouseleave",G);let n=t=>{t.target!==e&&j()},r=t=>{t.target instanceof Element&&L?.style.display!=="none"&&(t.target.closest(`.${ie}, .dqt-sent-chip`)||j())};window.addEventListener("scroll",n,!0),window.addEventListener("resize",j),document.addEventListener("pointerdown",r,!0);let o=t=>{e.style.display!=="none"&&(t.target instanceof Element&&t.target.closest(`.${ie}, .dqt-sent-chip`)||G())};return document.addEventListener("mousemove",o,!0),le.push(()=>{window.removeEventListener("scroll",n,!0),window.removeEventListener("resize",j),document.removeEventListener("pointerdown",r,!0),document.removeEventListener("mousemove",o,!0),e.remove()}),document.body.appendChild(e),L=e,e}function Je(e,n,r){e.textContent="",n.forEach((o,t)=>{let s=document.createElement("div");s.className="dqt-sent-card-row";let i=document.createElement("span");i.className="dqt-detail-index",i.textContent=`${t+1}.`;let l=document.createElement("div");if(o.source){let h=document.createElement("div");h.className="dqt-detail-label",h.textContent=r?"\u6765\u6E90\uFF1A":"Source:";let v=document.createElement("div");v.className="dqt-detail-text dqt-detail-source",v.textContent=o.source,l.append(h,v)}let d=document.createElement("div");d.className="dqt-detail-label",d.textContent=r?"\u6240\u9009\u6587\u672C\uFF1A":"Selected text:";let p=document.createElement("div");p.className="dqt-detail-text",p.textContent=o.selectedText;let b=document.createElement("div");b.className="dqt-detail-label dqt-comment-label",b.textContent=r?"\u4F60\u7684\u8981\u6C42\uFF1A":"User comment:";let x=document.createElement("div");x.className="dqt-detail-text",x.textContent=o.userComment,l.append(d,p,b,x),s.append(i,l),e.appendChild(s)})}function Ze(e,n,r){X();let o=Xe();Je(o,e,r),o.style.visibility="hidden",o.style.display="block";let t=n.getBoundingClientRect(),s=o.offsetWidth,i=o.offsetHeight,l=Math.max(8,Math.min(t.right-s,window.innerWidth-s-8)),d=t.top-i-8;d<8&&(d=Math.min(t.bottom+8,window.innerHeight-i-8)),o.style.left=`${Math.round(l)}px`,o.style.top=`${Math.round(Math.max(8,d))}px`,o.style.visibility="visible"}function Qe(e){let n=q(),r=document.createElement("div");r.className="dqt-sent-annotations dqt-hover-bridge",r.style.display="flex",r.style.justifyContent="flex-end",r.style.width="100%";let o=()=>Ze(e,r,n),t=document.createElement("span");return t.className="dqt-sent-chip",t.tabIndex=0,t.append(Ye(),Object.assign(document.createElement("span"),{textContent:O(e.length,n)})),t.addEventListener("mouseenter",o),t.addEventListener("mouseleave",G),t.addEventListener("focus",o),t.addEventListener("blur",G),r.appendChild(t),r}function et(){if(typeof document>"u")return()=>{};let e=0,n=()=>{e=0;for(let t of document.querySelectorAll(We)){let s=document.createTreeWalker(t,NodeFilter.SHOW_TEXT),i=[];for(;s.nextNode();){let d=s.currentNode;d.data.includes(T)&&(d.parentElement?.closest(Ve)||i.push(d))}let l=!1;for(let d of i){let p=null;try{p=D(d.data)}catch{p=null}p&&(d.data=p.body,p.comments.length>0&&!t.querySelector(".dqt-sent-annotations")&&t.insertBefore(Qe(p.comments),t.firstChild),l=!0)}l&&Se("\u53D1\u9001\u5361\u7247\u7684 keyed \u69FD\u4F4D\u672A\u751F\u6548\uFF0C\u5DF2\u7531 DOM \u515C\u5E95\u628A XML \u4FE1\u5C01\u6539\u5199\u4E3A\u80F6\u56CA\uFF08sent envelope repaired by the DOM fallback\uFF09")}},r=()=>{e||(e=requestAnimationFrame(n))},o=new MutationObserver(r);return o.observe(document.body,{childList:!0,characterData:!0,subtree:!0}),r(),()=>{for(e&&cancelAnimationFrame(e),o.disconnect(),j();le.length;)le.pop()?.()}}function tt({sessionId:e,inputActions:n,useInput:r}){let o=(0,g.useSyncExternalStore)(z.subscribe,z.getSnapshot),t=o.bySession[$(e)]??[],s=r(a=>a),[i,l]=(0,g.useState)(!1),d=(0,g.useRef)(t),p=(0,g.useRef)(s),b=(0,g.useRef)(null),x=(0,g.useRef)(!1),h=(0,g.useCallback)(()=>{b.current!==null&&(clearTimeout(b.current),b.current=null),l(!0)},[]),v=(0,g.useCallback)(()=>{b.current!==null&&clearTimeout(b.current),b.current=setTimeout(()=>{b.current=null,l(!1)},250)},[]),C=q(),N=(0,g.useRef)(null);d.current=t,p.current=s,(0,g.useEffect)(()=>{let a=N.current;if(!a)return;let f=()=>h();return a.addEventListener(B,f),()=>a.removeEventListener(B,f)},[h]),(0,g.useEffect)(()=>{t.length===0&&l(!1)},[t.length]),(0,g.useEffect)(()=>()=>{b.current!==null&&clearTimeout(b.current)},[]),(0,g.useEffect)(()=>{if(s.phase!=="plain")return;let a=s.draft.includes("\u2063");t.length>0&&s.draft.trim()===""&&!a?n.setDraft(V(s.draft)):t.length===0&&a&&!s.draft.includes(T)&&n.setDraft(_(s.draft))},[t.length,s.draft,s.phase,n]),(0,g.useEffect)(()=>{s.draft.includes(T)||(x.current=!1)},[s.draft]);let m=(0,g.useCallback)(()=>{if(x.current)return!1;let a=d.current,f=p.current;if(a.length===0||f.phase!=="plain")return!1;let w=_(f.draft);return x.current=!0,n.setDraft(Y(w,a)),ve(e),!0},[n,e]);(0,g.useEffect)(()=>{let a=n.submit,f=()=>{m()?queueMicrotask(a):a()};return n.submit=f,()=>{n.submit===f&&(n.submit=a)}},[n,m]),(0,g.useEffect)(()=>{let a=w=>{if(w.key!=="Enter"||w.shiftKey||w.isComposing||w.repeat)return;let y=w.target;!(y instanceof Element)||!y.closest("[data-composer-card]")||y.closest(`.${I}`)||m()},f=w=>{let y=w.target;if(!(y instanceof Element))return;let E=y.closest("button");E===null||E.closest("[data-composer-card]")===null||Array.from(E.classList).some(A=>A.endsWith("_primary"))&&m()};return document.addEventListener("keydown",a,!0),document.addEventListener("click",f,!0),()=>{document.removeEventListener("keydown",a,!0),document.removeEventListener("click",f,!0)}},[m]);let u=Object.entries(o.bySession).filter(([a,f])=>a!==$(e)&&(f?.length??0)>0);return t.length===0?null:(0,c.jsxs)("div",{ref:N,className:"dqt-dock",children:[t.length===0&&u.length>0?(0,c.jsx)("div",{className:"dqt-diag",title:u.map(([a,f])=>`${a}: ${f.length}`).join(`
`),children:C?`\u26A0 \u6709 ${u.reduce((a,[,f])=>a+(f?.length??0),0)} \u6761\u5212\u8BCD\u5185\u5BB9\u6302\u5728\u4E86\u5176\u4ED6\u4F1A\u8BDD\u4E0B\uFF0C\u672A\u5728\u5F53\u524D\u8F93\u5165\u6846\u663E\u793A`:`\u26A0 ${u.reduce((a,[,f])=>a+(f?.length??0),0)} pending selection(s) belong to other sessions`}):null,(0,c.jsxs)("div",{className:"dqt-pending-annotations dqt-hover-bridge",onMouseEnter:h,onMouseLeave:a=>{a.relatedTarget instanceof Node&&a.currentTarget.contains(a.relatedTarget)||v()},onFocus:h,onBlur:a=>{a.currentTarget.contains(a.relatedTarget)||v()},children:[i?(0,c.jsx)("div",{className:"dqt-details",role:"dialog","aria-label":C?"\u5F85\u53D1\u9001\u7684\u9009\u4E2D\u5185\u5BB9":"Pending comments",onMouseEnter:h,onMouseLeave:v,children:t.map((a,f)=>(0,c.jsxs)("div",{className:"dqt-detail-row",children:[(0,c.jsxs)("span",{className:"dqt-detail-index",children:[f+1,"."]}),(0,c.jsxs)("div",{className:"dqt-detail-body",children:[a.source?(0,c.jsxs)(c.Fragment,{children:[(0,c.jsx)("div",{className:"dqt-detail-label",children:C?"\u6765\u6E90\uFF1A":"Source:"}),(0,c.jsx)("div",{className:"dqt-detail-text dqt-detail-source",children:a.source})]}):null,(0,c.jsx)("div",{className:"dqt-detail-label",children:C?"\u6240\u9009\u6587\u672C\uFF1A":"Selected text:"}),(0,c.jsx)("div",{className:"dqt-detail-text",children:a.selectedText}),(0,c.jsx)("div",{className:"dqt-detail-label dqt-comment-label",children:C?"\u4F60\u7684\u8981\u6C42\uFF1A":"User comment:"}),(0,c.jsx)("div",{className:"dqt-detail-text",children:a.userComment})]}),(0,c.jsx)("button",{type:"button",className:"dqt-remove-one",onClick:()=>He(e,a.id),"aria-label":C?"\u5220\u9664\u8FD9\u6761\u9009\u4E2D\u5185\u5BB9":"Remove comment",children:"\xD7"})]},a.id))}):null,(0,c.jsxs)("div",{className:"dqt-chip",children:[(0,c.jsxs)("span",{className:"dqt-chip-main",tabIndex:0,children:[(0,c.jsx)(ke,{}),(0,c.jsx)("span",{children:O(t.length,C)})]}),(0,c.jsx)("button",{type:"button",className:"dqt-chip-clear",onClick:()=>ve(e),"aria-label":C?"\u6E05\u7A7A\u9009\u4E2D\u5185\u5BB9":"Clear comments",children:"\xD7"})]})]})]})}function nt(){if(document.getElementById(be))return()=>{};let e=document.createElement("style");return e.id=be,e.textContent=`
.${I}{position:fixed;z-index:2147483000;width:330px;box-sizing:border-box;padding:12px;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:16px;background:#fff;background:rgb(from var(--dsw-specific-menu,#fff) r g b / 1);box-shadow:var(--dsw-shadow-lv3,0 10px 32px rgba(0,0,0,.18));color:var(--dsw-alias-label-primary,#222);font:14px/20px var(--dsw-font-sans,system-ui,sans-serif)}
.${I} .dqt-popup-label{color:var(--dsw-alias-label-tertiary,#929292);font-weight:600}.dqt-popup-selection{max-height:76px;margin:3px 0 10px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}.dqt-popup-input{box-sizing:border-box;width:100%;min-height:66px;resize:vertical;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:10px;background:var(--dsw-specific-input-major,#fff);color:var(--dsw-alias-label-primary,#222);padding:8px 10px;font:inherit;outline:none}.dqt-popup-input:focus{border-color:var(--dsw-alias-state-business-primary,#6b8cff)}.dqt-popup-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}.dqt-popup-actions button{border:0;border-radius:9px;padding:7px 12px;font:inherit;cursor:pointer}.dqt-popup-cancel{background:transparent;color:var(--dsw-alias-label-secondary,#666)}.dqt-popup-add{background:var(--dsw-alias-button-info-fill,#171717);color:#fff}.dqt-popup-add:disabled{opacity:.4;cursor:default}
.dqt-dock{position:relative;box-sizing:border-box;width:calc(100% - var(--dsh-composer-side-clearance,16px) - var(--dsh-composer-side-clearance,16px));max-width:var(--dsh-composer-card-max-width,780px);margin:0 auto;padding:0 16px}.dqt-diag{margin:0 0 4px;font:500 12px/17px var(--dsw-font-sans,system-ui,sans-serif);color:#c0392b;cursor:help;overflow-wrap:anywhere}.dqt-pending-annotations{position:relative;display:inline-flex}.dqt-hover-bridge::after{content:'';position:absolute;left:-6px;right:-6px;top:-10px;height:12px;pointer-events:none}.dqt-hover-bridge:hover::after{pointer-events:auto}.dqt-chip{display:inline-flex;align-items:center;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:17px;background:var(--dsw-specific-input-major,#fff);box-shadow:0 1px 4px rgba(0,0,0,.06);overflow:hidden;color:var(--dsw-alias-label-primary,#222)}.dqt-chip button{border:0;background:transparent;color:inherit;cursor:pointer}.dqt-chip-main{display:flex;align-items:center;gap:7px;padding:6px 4px 6px 10px;cursor:default;font:600 14px/20px var(--dsw-font-sans,system-ui,sans-serif)}.dqt-chip-clear{display:grid;place-items:center;width:28px;height:28px;margin:2px;border-radius:50%;font-size:22px;line-height:1}.dqt-chip button:hover,.dqt-chip-main:hover,.dqt-chip-main:focus{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));outline:none}.dqt-details{position:absolute;z-index:100;left:16px;bottom:calc(100% + 8px);width:min(380px,calc(100vw - 40px));max-height:300px;overflow:auto;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:15px;background:#fff;background:rgb(from var(--dsw-specific-menu,#fff) r g b / 1);box-shadow:var(--dsw-shadow-lv3,0 10px 32px rgba(0,0,0,.16))}.dqt-detail-row{display:grid;grid-template-columns:22px minmax(0,1fr) 24px;gap:3px;padding:13px 9px 13px 14px}.dqt-detail-row+.dqt-detail-row{border-top:1px solid var(--dsw-alias-border-l1,#eee)}.dqt-detail-index,.dqt-detail-label{color:var(--dsw-alias-label-tertiary,#999)}.dqt-detail-index{font-size:15px}.dqt-detail-label{font-size:13px;font-weight:600}.dqt-detail-text{margin-top:1px;color:var(--dsw-alias-label-primary,#222);font-size:14px;line-height:21px;white-space:pre-wrap;overflow-wrap:anywhere}.dqt-comment-label{margin-top:8px}.dqt-remove-one{border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-tertiary,#999);cursor:pointer;font-size:18px}.dqt-remove-one:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.dqt-sent-user-row{display:flex;flex-direction:column;align-items:flex-end;gap:6px}.dqt-sent-user-stack{display:flex;flex-direction:column;align-items:flex-end;gap:8px;min-width:0;max-width:min(620px,92%)}.dqt-sent-user-bubble{box-sizing:border-box;max-width:min(525px,100%);padding:10px 16px;border-radius:22px;background:var(--dsw-specific-bubble,#f3f3f3);color:var(--dsw-alias-label-primary,#222);font-size:16px;line-height:24px;white-space:pre-wrap;overflow-wrap:anywhere}.dqt-sent-annotations{position:relative;display:inline-flex;align-self:flex-end}.dqt-sent-chip{display:flex;align-items:center;gap:7px;padding:7px 12px;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:999px;background:var(--dsw-specific-input-major,#fff);box-shadow:0 1px 4px rgba(0,0,0,.05);color:var(--dsw-alias-label-primary,#222);cursor:default;font:600 14px/20px var(--dsw-font-sans,system-ui,sans-serif)}.dqt-sent-chip:hover,.dqt-sent-chip:focus{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));outline:none}.dqt-sent-card-layer{position:fixed;z-index:2147483000;display:none;box-sizing:border-box;width:min(380px,calc(100vw - 40px));max-height:300px;overflow:auto;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:15px;background:#fff;background:rgb(from var(--dsw-specific-menu,#fff) r g b / 1);box-shadow:var(--dsw-shadow-lv3,0 10px 32px rgba(0,0,0,.16))}.dqt-sent-card{position:absolute;z-index:100;right:0;bottom:calc(100% + 8px);width:min(380px,calc(100vw - 40px));max-height:300px;overflow:auto;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:15px;background:#fff;background:rgb(from var(--dsw-specific-menu,#fff) r g b / 1);box-shadow:var(--dsw-shadow-lv3,0 8px 24px rgba(0,0,0,.12))}.dqt-sent-card-row{display:grid;grid-template-columns:22px minmax(0,1fr);gap:3px;padding:13px 14px}.dqt-sent-card-row+.dqt-sent-card-row{border-top:1px solid var(--dsw-alias-border-l1,#eee)}.dqt-sent-images{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}.dqt-sent-images img{display:block;max-width:260px;max-height:220px;border-radius:12px;object-fit:contain}.dqt-sent-extra{max-width:100%;overflow:auto;font-size:12px;white-space:pre-wrap}
.dqt-detail-source{margin-bottom:8px;color:var(--dsw-alias-label-secondary,#666);font-size:13px}
.dqt-popup-source{max-height:52px;margin:3px 0 8px;color:var(--dsw-alias-label-secondary,#666);font-size:13px}
`,document.head.append(e),()=>e.remove()}function ot(e){let n=e.closest("[data-changes-review]")?.querySelector("[data-review-file]"),r=n?.getAttribute("data-review-file")?.trim()||n?.getAttribute("title")?.trim();if(r)return r;let o=e.closest("[data-document-preview]")?.querySelector("[data-textpreview-path]"),t=o?.getAttribute("title")?.trim();if(t)return t;let s=o?.textContent?.trim();return s||e.closest("[data-files-path]")?.dataset.filesPath?.trim()||void 0}function rt(e){if(e.isCollapsed||e.rangeCount===0)return null;let n=e.toString().trim();if(!n)return null;let r=e.getRangeAt(0),o=r.commonAncestorContainer,t=o instanceof Element?o:o.parentElement;if(!t||t.closest(`.${I}, input, textarea, [contenteditable="true"]`))return null;let s=!!t.closest("[data-conversation-scroll]"),i,l;if(s){let p=t.closest("[data-chat-flow-kind]");if(!p||p.dataset.chatFlowKind!=="assistant-step"||[...p.querySelectorAll('[data-variant="think"]')].some(b=>r.intersectsNode(b)))return null;i="chat"}else if(t.closest(Be))l=ot(t),i="sidebar";else return null;let d=r.getBoundingClientRect();return d.width===0&&d.height===0?null:l?{text:n,rect:d,scope:i,source:l}:{text:n,rect:d,scope:i}}function st(e,n){if(typeof document>"u")return{dispose:()=>{},refresh:()=>{}};let r=nt(),o=null,t=null,s=0,i=()=>{o?.remove(),o=null,t=null},l=(h,v,C,N)=>{i();let m=H(e);if(!m)return;t=C;let u=q();o=document.createElement("div"),o.className=I,o.setAttribute("role","dialog");let a=[];if(N){let k=document.createElement("div");k.className="dqt-popup-label",k.textContent=u?"\u6765\u6E90\uFF1A":"Source:";let J=document.createElement("div");J.className="dqt-popup-selection dqt-popup-source",J.textContent=N,a.push(k,J)}let f=document.createElement("div");f.className="dqt-popup-label",f.textContent=u?"\u6240\u9009\u6587\u672C\uFF1A":"Selected text:";let w=document.createElement("div");w.className="dqt-popup-selection",w.textContent=h;let y=document.createElement("div");y.className="dqt-popup-label",y.textContent=u?"\u4F60\u7684\u8981\u6C42\uFF08\u53EF\u9009\uFF09\uFF1A":"User comment (optional):";let E=document.createElement("textarea");E.className="dqt-popup-input",E.placeholder=u?"\u8F93\u5165\u5BF9ai\u7684\u540E\u7EED\u8981\u6C42":"Comment on this selection";let A=document.createElement("div");A.className="dqt-popup-actions";let M=document.createElement("button");M.type="button",M.className="dqt-popup-cancel",M.textContent=u?"\u53D6\u6D88":"Cancel";let P=document.createElement("button");P.type="button",P.className="dqt-popup-add",P.textContent=u?"\u6DFB\u52A0\u5230\u5BF9\u8BDD":"Add to conversation",E.addEventListener("keydown",k=>{k.key==="Escape"&&i(),!(k.key!=="Enter"||k.isComposing)&&(k.ctrlKey||k.metaKey||(k.preventDefault(),k.stopPropagation(),P.click()))}),M.addEventListener("click",i),P.addEventListener("click",()=>{if(!n(C)){i();return}let k=H(e)??m;k&&(Ee(k,h,E.value,N),window.getSelection()?.removeAllRanges(),i())}),A.append(M,P),o.append(...a,f,w,y,E,A),document.body.append(o),o.style.left=`${Math.max(8,Math.min(v.left,window.innerWidth-338))}px`,o.style.top=`${Math.max(8,Math.min(v.bottom+8,window.innerHeight-o.offsetHeight-8))}px`},d=()=>{s=0;let h=window.getSelection(),v=h?rt(h):null;v&&n(v.scope)&&l(v.text,v.rect,v.scope,v.source)},p=()=>{s||(s=requestAnimationFrame(d))},b=h=>{o&&h.target instanceof Node&&o.contains(h.target)||p()},x=h=>{o&&h.target instanceof Node&&o.contains(h.target)||o&&i()};return document.addEventListener("pointerup",b),document.addEventListener("pointerdown",x,!0),{dispose:()=>{s&&cancelAnimationFrame(s),document.removeEventListener("pointerup",b),document.removeEventListener("pointerdown",x,!0),i(),r()},refresh:()=>{o!==null&&t!==null&&!n(t)&&i()}}}function it(e){let n,r;e.effect(()=>{let t=st(e,he);return n=t.refresh,()=>{n=void 0,t.dispose()}},"multi-selection-comments: selection comments"),e.effect(()=>{let t=me(()=>H(e),(s,i,l,d)=>{Ee(s,i,l,d)},()=>he("browser"));return r=t.refresh,()=>{r=void 0,t.dispose()}},"multi-selection-comments: sidebar browser annotator"),e.inject(["configForms"],t=>{let s=t.configForms;if(s===void 0||typeof s.get!="function")return;let i=s.get(ee),l=()=>{ae=fe(i.getSnapshot()),n?.(),r?.()};t.effect(()=>{l();let p=i.subscribe(l);return()=>{p(),ae={...R}}},"multi-selection-comments: scope preferences");let d=s.whileServed;typeof d=="function"&&t.effect(()=>d.call(s,[ee],()=>e.slots.inject("settings.section",()=>e.slots.register({name:"settings.section",id:"multi-selection-comments",order:60,label:()=>q()?"\u5212\u8BCD\u8BC4\u8BBA":"Selection comments",inject:()=>({hooks:{scopePreferences:i},setScope:(p,b)=>i.set(p,b)})},ge))),"multi-selection-comments: settings section")}),e.slots.inject("conversation.input.dock",()=>e.slots.register({name:"conversation.input.dock",id:"multi-selection-comments-dock",order:19},tt)),e.slots.inject("conversation.chat.node",()=>e.slots.register({name:"conversation.chat.node",key:"user",priority:-100,locale:"conversation"},xe)),e.slots.inject("conversation.chat.node",()=>e.slots.register({name:"conversation.chat.node",key:"steering",priority:-100,locale:"conversation"},we)),e.effect(()=>et(),"multi-selection-comments: sent envelope fallback"),e.effect(()=>{if(typeof document>"u")return()=>{};let t=s=>{let i=s.target;if(!(i instanceof Element))return;let l=i.closest(Ge);l&&l.dispatchEvent(new CustomEvent(B))};return document.addEventListener("pointerover",t,!0),()=>document.removeEventListener("pointerover",t,!0)},"multi-selection-comments: hover keep-alive");let o=e.slots;e.effect(()=>{if(typeof o.onEntryError!="function")return()=>{};let t=new Set([xe,we]);return o.onEntryError((s,i,l)=>{if(s!=="conversation.chat.node"||!i||!t.has(i.component))return;let d=l instanceof Error?`${l.name}: ${l.message}`:String(l);Se(`\u5212\u8BCD\u53D1\u9001\u5361\u7247\u7684 keyed \u6E32\u67D3\u5668\u5D29\u6E83\u5E76\u9000\u4F4D\uFF1A${d}`)})},"multi-selection-comments: chat node supervision")}

    })(module, module.exports, require);
    return module.exports;
  }
});
