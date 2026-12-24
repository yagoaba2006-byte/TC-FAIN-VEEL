/* =========================================================
   Tennis Club de Fains-Véel — scripts du site
   ========================================================= */

/* ---------- Défilement fluide (avec inertie), sauf si l'utilisateur préfère moins d'animations ---------- */
var lenis = null;
if (window.Lenis && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  lenis = new window.Lenis({ autoRaf: true, lerp: 0.1, wheelMultiplier: 1, anchors: { offset: -70 } });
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

  // L'animation se lance toute seule, sans aucun clic.
  // 1) Sur ordinateur, on tente avec le son ; sinon (et sur téléphone) sans le son, ce qui est toujours autorisé.
  // 2) Si le navigateur refuse quand même toute vidéo automatique (iPhone en mode économie d'énergie,
  //    navigateur intégré de Gmail, Instagram…), on joue la même animation en image animée :
  //    les images animées ne sont jamais bloquées. Elle se lance donc dans tous les cas.
  var started = false, fallbackOn = false;
  function play() {
    intro.classList.add('is-playing');
    started = false;
    var touch = window.matchMedia('(pointer: coarse)').matches;
    function muted() {
      video.muted = true;
      if (sound) sound.hidden = false;
      var p2 = video.play();
      if (p2 && p2.catch) p2.catch(animatedFallback);
    }
    if (touch) muted();
    else {
      video.muted = false;
      if (sound) sound.hidden = true;
      var p = video.play();
      if (p && p.catch) p.catch(muted);
    }
    // Certains navigateurs intégrés ne répondent ni oui ni non. On ne bascule sur l'image animée que si
    // la vidéo est prête mais reste bloquée, jamais parce qu'elle est encore en train de se charger
    // (sinon, sur une connexion lente, on montrerait la version image au lieu de la vraie vidéo).
    var t0 = Date.now();
    var watch = setInterval(function () {
      if (started || fallbackOn || intro.hidden) { clearInterval(watch); return; }
      var waited = Date.now() - t0;
      var ready = video.readyState >= 3;          // assez de vidéo chargée pour jouer
      if ((ready && video.paused && waited > 2500) || waited > 12000) { clearInterval(watch); animatedFallback(); }
    }, 500);
  }
  video.addEventListener('playing', function () { started = true; });

  function animatedFallback() {
    if (fallbackOn || started) return;
    fallbackOn = true;
    video.pause();
    if (sound) sound.hidden = true;
    var img = new Image();
    img.className = 'intro__video intro__anim';
    img.alt = '';
    img.onload = function () {
      video.style.visibility = 'hidden';
      setTimeout(finish, 6000);           // même durée que la vidéo (6 s)
    };
    img.onerror = finish;
    img.src = (window.innerHeight > window.innerWidth ? 'assets/video/intro-mobile-anim.webp' : 'assets/video/intro-anim.webp') + '?v=' + Date.now();
    intro.appendChild(img);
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
      setTimeout(function () { intro.hidden = true; video.pause(); var a = intro.querySelector('.intro__anim'); if (a) a.remove(); video.style.visibility = ''; fallbackOn = false; }, 700);
    }, 250);
  }

  // un clic du visiteur suffit au navigateur pour autoriser le son : sur le bouton, ou n'importe où sur la vidéo
  function enableSound() {
    if (!video.muted || intro.hidden) return;
    video.muted = false;
    var p = video.play();
    if (p && p.catch) p.catch(function () {});
    if (sound) sound.hidden = true;
  }
  if (sound) sound.addEventListener('click', function (e) { e.stopPropagation(); enableSound(); });
  intro.addEventListener('pointerdown', enableSound);

  video.addEventListener('ended', finish);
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

/* ---------- Menu : la section où l'on se trouve est soulignée ---------- */
(function () {
  var links = [].slice.call(document.querySelectorAll('.menu a[href^="#"]'));
  if (!links.length || !('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      links.forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('href') === '#' + e.target.id); });
    });
  }, { rootMargin: '-45% 0px -45% 0px' });
  links.forEach(function (a) { var t = document.querySelector(a.getAttribute('href')); if (t) io.observe(t); });
})();
