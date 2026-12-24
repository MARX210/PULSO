/* Puxar para atualizar no app instalado do iPhone (MV_NEXUS)
   O iPhone tira esse gesto quando o site é aberto pelo ícone da tela de início.
   No Safari e no Android o navegador já faz sozinho, então aqui não liga.
   Sistemas podem definir window.ptrApp = { atualizar: async () => {...}, seguro: true }
   para buscar os dados sem recarregar a página. Se atualizar() devolver false, a página recarrega.
   seguro: true = atualizar não apaga o que a pessoa está digitando. */
(function () {
  if (navigator.standalone !== true || window.top !== window) return;
  var tag = document.currentScript, cor = (tag && tag.dataset.cor) || '#ffffff', fundo = (tag && tag.dataset.fundo) || '#15181a';
  var LIMITE = 90, y0 = null, x0 = 0, d = 0, ocupado = false, versao = null, mexidos = [], giro = null, el, ic;
  var NS = 'http://www.w3.org/2000/svg';

  function css(n, o) { for (var k in o) n.style[k] = o[k]; }
  function montar() {
    el = document.createElement('div');
    el.id = 'ptr'; el.setAttribute('role', 'status');
    css(el, { position: 'fixed', left: '50%', top: 'calc(env(safe-area-inset-top, 0px) + 8px)', transform: 'translateX(-50%)', minWidth: '44px', height: '44px', boxSizing: 'border-box', borderRadius: '22px', background: fundo, color: cor, border: '1px solid rgba(128,128,128,.35)', boxShadow: '0 8px 24px rgba(0,0,0,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '600 14px system-ui,sans-serif', whiteSpace: 'nowrap', zIndex: '2147483000', opacity: '0', pointerEvents: 'none', transition: 'opacity .16s ease-out' });
    ic = document.createElementNS(NS, 'svg');
    [['width', 22], ['height', 22], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', 2.4], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']].forEach(function (a) { ic.setAttribute(a[0], a[1]); });
    ['M21 12a9 9 0 1 1-2.6-6.4', 'M21 3v6h-6'].forEach(function (p) { var n = document.createElementNS(NS, 'path'); n.setAttribute('d', p); ic.appendChild(n); });
    css(ic, { width: '22px', height: '22px', flex: 'none' });
    el.appendChild(ic); document.body.appendChild(el);
  }
  function limpar() { y0 = null; d = 0; if (giro) { giro.cancel(); giro = null; } if (el) { el.style.opacity = '0'; ic.style.transform = ''; el.removeAttribute('aria-label'); } }
  function aviso(t) {
    if (giro) { giro.cancel(); giro = null; }
    ic.style.display = 'none'; var s = document.createElement('span'); s.textContent = t; css(s, { padding: '0 16px' }); el.appendChild(s); el.style.opacity = '1';
    setTimeout(function () { el.style.opacity = '0'; setTimeout(function () { s.remove(); ic.style.display = ''; ocupado = false; limpar(); }, 200); }, 2200);
  }

  /* o que a pessoa digitou e ainda está na tela */
  function marcar(e) {
    var t = e.target; if (!t || !t.matches || !t.matches('input,textarea,select,[contenteditable]')) return;
    if (t.type === 'search' || /busc|pesquis|procur/i.test((t.placeholder || '') + (t.getAttribute('aria-label') || '') + (t.id || ''))) return;
    if (mexidos.indexOf(t) < 0) mexidos.push(t);
  }
  function digitando() {
    mexidos = mexidos.filter(function (t) { return t.isConnected; });
    return mexidos.some(function (t) { return t.getClientRects().length && (t.type === 'checkbox' || t.type === 'radio' || t.isContentEditable || t.value !== ''); });
  }
  document.addEventListener('input', marcar, true); document.addEventListener('change', marcar, true);
  document.addEventListener('reset', function () { mexidos = []; }, true);

  /* não puxa dentro de janela aberta, lista rolada ou área de arrastar (3D, carrossel) */
  function livre(n) {
    if (!n || !n.closest) n = n && n.parentElement; if (!n) return false;
    if (n.closest('dialog,[role=dialog],[aria-modal=true],input[type=range]')) return false;
    for (; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (n.scrollTop > 0) return false;
      var c = getComputedStyle(n);
      if (c.touchAction === 'none' || c.touchAction === 'pan-x') return false;
      if (c.position === 'fixed' && n.getBoundingClientRect().height > innerHeight / 2) return false;
    }
    return true;
  }
  function etag() { return fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).then(function (r) { return r.headers.get('etag') || ''; }); }
  etag().then(function (v) { versao = v; }).catch(function () {});

  addEventListener('touchstart', function (e) {
    if (ocupado) return; y0 = null;
    if (e.touches.length !== 1 || scrollY > 0 || !livre(e.target)) return;
    if (digitando() && !(window.ptrApp && window.ptrApp.seguro)) return;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX;
  }, { passive: true });
  addEventListener('touchmove', function (e) {
    if (ocupado || y0 === null) return;
    if (e.touches.length > 1 || scrollY > 0) return limpar();
    var dy = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0);
    if (dx > 12 && dx > dy) return limpar();
    d = Math.max(0, dy); if (d > 12 && !el) montar(); if (!el) return;
    var p = Math.min(1, d / LIMITE);
    el.style.opacity = d > 12 ? String(p < 1 ? p * .7 : 1) : '0'; ic.style.transform = 'rotate(' + p * 270 + 'deg)';
  }, { passive: true });
  addEventListener('touchcancel', function () { if (!ocupado) limpar(); });
  addEventListener('touchend', function () {
    if (ocupado || y0 === null) return; if (d < LIMITE) return limpar();
    ocupado = true; y0 = null; el.style.opacity = '1'; el.setAttribute('aria-label', 'Atualizando');
    if (ic.animate) giro = ic.animate([{ transform: 'rotate(270deg)' }, { transform: 'rotate(630deg)' }], { duration: 800, iterations: Infinity });
    var app = window.ptrApp, nova;
    Promise.all([etag(), new Promise(function (r) { setTimeout(r, 600); })]).then(function (r) {
      nova = r[0]; return app ? app.atualizar() : false;
    }).then(function (ok) {
      if (ok === false || (versao && nova && nova !== versao && !digitando())) return location.reload();
      ocupado = false; limpar();
    }).catch(function () { aviso('Sem conexão. Tente de novo.'); });
  });
})();
