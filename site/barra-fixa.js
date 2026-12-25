// Barra fixa de compra, só no celular (até 700 px de largura).
// Aparece depois que o primeiro botão da página sai da tela e some nas seções
// de planos (#oferta) e de fechamento (.final), onde já há botões de compra.
// O botão leva à mesma seção de preços (#precoCompleto) que os outros botões da página.
(function () {
  var hero = document.querySelector('.hero .cta');
  var planos = document.getElementById('oferta');
  var fim = document.querySelector('.final');
  if (!hero || !planos || !fim || !('IntersectionObserver' in window)) return;

  var css = document.createElement('style');
  css.textContent =
    '.fixa{display:none}' +
    '@media(max-width:700px){' +
    '.fixa{display:block;position:fixed;left:0;right:0;bottom:0;z-index:60;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:rgba(255,255,255,.97);border-top:1px solid var(--line);box-shadow:0 -6px 20px rgba(12,20,32,.12);transform:translateY(110%);visibility:hidden;transition:transform .25s ease,visibility 0s linear .25s}' +
    '.fixa.on{transform:none;visibility:visible;transition:transform .25s ease}' +
    '.fixa .cta{padding:14px 16px;font-size:15.5px;box-shadow:none;max-width:none}' +
    '}' +
    '@media(prefers-reduced-motion:reduce){.fixa,.fixa.on{transition:none}}';
  document.head.appendChild(css);

  var barra = document.createElement('div');
  barra.className = 'fixa';
  barra.innerHTML = '<a href="#precoCompleto" class="cta">\uD83D\uDD12 QUERO OS MAPAS \u00B7 R$ 24,90</a>';
  document.body.appendChild(barra);

  var est = { passou: false, planos: false, fim: false };
  function atualiza() { barra.classList.toggle('on', est.passou && !est.planos && !est.fim); }
  new IntersectionObserver(function (l) {
    var e = l[l.length - 1];
    est.passou = !e.isIntersecting && e.boundingClientRect.top < 0;
    atualiza();
  }).observe(hero);
  new IntersectionObserver(function (l) { est.planos = l[l.length - 1].isIntersecting; atualiza(); }).observe(planos);
  new IntersectionObserver(function (l) { est.fim = l[l.length - 1].isIntersecting; atualiza(); }).observe(fim);
})();
