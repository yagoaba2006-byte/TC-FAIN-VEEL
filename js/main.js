/* =========================================================
   Tennis Club de Fains-Véel — scripts du site
   ========================================================= */

/* ---------- Défilement fluide (avec inertie), sauf si l'utilisateur préfère moins d'animations ---------- */
var lenis = null;
if (window.Lenis && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  lenis = new window.Lenis({ autoRaf: true, lerp: 0.085, wheelMultiplier: 0.9, anchors: { offset: -70 } });
  window.__lenis = lenis;
}

/* ---------- Intro vidéo ----------
   La vidéo se lance toute seule à l'ouverture de la page, avec le son si le navigateur l'autorise.
   Elle contient tout : le service, la balle qui fissure la vitre, puis la vitre qui
   s'effondre vers le bas (rendu Adobe Firefly) jusqu'à la salle blanche.
   La vidéo finit sur du blanc : on enchaîne sur le site, le logo apparaît,
   puis le texte et les boutons. Jouée une fois par visite ; « Passer l'intro » ou Échap l'arrêtent. */
(function () {
  var intro = document.getElementById('intro');
  var video = document.getElementById('introVideo');
  var skip = document.getElementById('introSkip');
  var sound = document.getElementById('introSound');
  var replay = document.getElementById('replayIntro');
  var header = document.querySelector('.header');
  var heroItems = document.querySelectorAll('.hero__content > *');
  if (!intro || !video) return;

  // téléphone tenu à la verticale : version verticale de la vidéo (cadrée sur la balle)
  if (window.innerHeight > window.innerWidth) {
    video.poster = 'assets/video/intro-mobile-poster.jpg';
    video.src = 'assets/video/intro-mobile.mp4';
    video.load();
  }

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var seen = false;
  seen = !!window.__tcfvReload;   // page rechargée : pas d'intro ; arrivée sur le site : intro

  function open() {
    intro.hidden = false;
    intro.classList.remove('is-leaving', 'is-playing', 'is-white');
    document.body.classList.add('intro-open', 'is-intro');
    if (lenis) { lenis.scrollTo(0, { immediate: true }); lenis.stop(); }
    video.currentTime = 0;
    play();
  }

  // l'animation se lance toute seule : avec le son si le navigateur l'autorise,
  // sinon sans le son (les navigateurs bloquent le son tant qu'on n'a pas cliqué),
  // et le bouton « Activer le son » apparaît alors en bas à gauche
  function play() {
    intro.classList.add('is-playing');
    video.muted = false;
    if (sound) sound.hidden = true;
    var p = video.play();
    if (p && p.catch) p.catch(function () {
      video.muted = true;
      if (sound) sound.hidden = false;
      var p2 = video.play();
      if (p2 && p2.catch) p2.catch(waitForTouch);
    });
  }

  // Si le téléphone refuse toute lecture automatique (mode économie d'énergie sur iPhone…),
  // l'intro reste affichée et démarre au premier toucher, n'importe où sur l'écran (avec le son).
  function waitForTouch() {
    if (sound) sound.hidden = true;
    intro.classList.add('is-waiting');
    function go(e) {
      if (e && e.target && e.target.closest && e.target.closest('#introSkip')) return;
      intro.removeEventListener('pointerdown', go);
      intro.removeEventListener('keydown', go);
      intro.classList.remove('is-waiting');
      video.muted = false;
      var p = video.play();
      if (p && p.catch) p.catch(finish);
    }
    intro.addEventListener('pointerdown', go);
    intro.addEventListener('keydown', go);
  }

  // fin de la vidéo (déjà blanche) : l'intro s'efface, le logo puis le reste apparaissent
  function finish() {
    if (sound) sound.hidden = true;
    intro.classList.add('is-white');
    window.scrollTo(0, 0);
    setTimeout(function () {
      document.body.classList.remove('intro-open', 'is-intro');
      document.documentElement.classList.remove('intro-first');
      if (lenis) lenis.start();
      intro.classList.add('is-leaving');
      setTimeout(function () { intro.hidden = true; video.pause(); }, 700);
    }, 250);
  }

  // un clic du visiteur suffit au navigateur pour autoriser le son
  if (sound) sound.addEventListener('click', function () {
    video.muted = false;
    video.play();
    sound.hidden = true;
  });

  video.addEventListener('ended', finish);
  skip.addEventListener('click', finish);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !intro.hidden) finish(); });
  if (replay) replay.addEventListener('click', function () { window.scrollTo(0, 0); open(); });

  if (!seen) open();   // l'intro fait partie du site : elle se joue à chaque arrivée, pour tout le monde
  else { intro.hidden = true; document.documentElement.classList.remove('intro-first'); }
})();

/* ---------- En-tête : fond blanc après le haut de page ---------- */
(function () {
  var header = document.getElementById('header');
  function update() { header.classList.toggle('is-scrolled', window.scrollY > 40); }
  update();
  window.addEventListener('scroll', update, { passive: true });
})();

/* ---------- Menu mobile ---------- */
(function () {
  var burger = document.getElementById('burger');
  var menu = document.getElementById('menu');
  burger.addEventListener('click', function () {
    var open = burger.getAttribute('aria-expanded') === 'true';
    burger.setAttribute('aria-expanded', String(!open));
    menu.classList.toggle('is-open', !open);
  });
  menu.addEventListener('click', function (e) {
    if (e.target.tagName === 'A') {
      burger.setAttribute('aria-expanded', 'false');
      menu.classList.remove('is-open');
    }
  });
})();

/* ---------- Apparitions douces au scroll ---------- */
(function () {
  var items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('is-visible'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); io.unobserve(entry.target); }
    });
  }, { threshold: 0.12 });
  items.forEach(function (el) { io.observe(el); });
})();

document.getElementById('year').textContent = new Date().getFullYear();
