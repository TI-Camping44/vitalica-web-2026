/* ==========================================================================
   VITALICA — analitica.js  ·  GOOGLE ANALYTICS + CONSENTIMIENTO DE COOKIES
   --------------------------------------------------------------------------
   Por qué existe este archivo:

   Antes el snippet de GA4 estaba escrito a mano dentro de index.html. Eso
   traía dos problemas:

     1) Solo medía la home. Las otras 17 páginas no cargaban gtag, así que no
        había datos de producto, carrito ni checkout. Peor: checkout.js dispara
        el evento 'pedido_whatsapp' (la conversión) detrás de un
        `if (typeof gtag === 'function')`, y como checkout.html no cargaba gtag
        esa condición SIEMPRE era falsa. El evento nunca se disparó ni una vez.

     2) Cargaba sin preguntar. GA4 instala cookies de seguimiento; medir gente
        sin avisarle no corresponde, y privacidad.html ya habla de cookies.

   Cómo funciona ahora:

     - gtag NO se carga hasta que la persona acepta. No es un cartel decorativo:
       si dice que no, no se pide nada a Google y no se instala ninguna cookie.
     - La decisión se guarda en localStorage y no se vuelve a preguntar.
     - Se puede cambiar después desde el enlace "Cookies" del footer.

   El ID de medición sale de data.js -> VITALICA_CONFIG.analytics.ga4, así que
   este archivo va DESPUÉS de data.js en todas las páginas.
   ========================================================================== */
(function () {
  'use strict';

  var CLAVE = 'vitalica_cookies';   // 'si' | 'no'
  var cargado = false;

  function decision() {
    try { return localStorage.getItem(CLAVE); } catch (e) { return null; }
  }

  function guardar(valor) {
    try { localStorage.setItem(CLAVE, valor); } catch (e) { /* modo incógnito */ }
  }

  /* ---------- Cargar GA4 (solo si aceptaron) ---------- */
  function cargarGA() {
    if (cargado) return;
    var id = (typeof VITALICA_CONFIG !== 'undefined' &&
              VITALICA_CONFIG.analytics && VITALICA_CONFIG.analytics.ga4) || '';
    if (!id) return;                      // sin ID configurado no hacemos nada
    cargado = true;

    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };

    // Consent Mode: dejamos explícito que la publicidad sigue denegada.
    // Solo medimos visitas; no hacemos remarketing.
    gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'granted'
    });

    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);

    gtag('js', new Date());
    gtag('config', id);
  }

  /* ---------- Cargar el píxel de Meta (solo si aceptaron) ----------
     Pedido de Martín el 19/10/2026 para poder mostrar anuncios a quien ya
     visitó un producto y armar públicos parecidos.

     Va exactamente con la misma llave que GA4: si la persona dice que no, el
     script de Meta NO se pide y no se instala ninguna cookie suya. Por eso
     está acá adentro y no suelto en el HTML de cada página — un píxel pegado
     en el <head> se carga siempre y el cartel pasa a ser decorativo.

     El ID sale de data.js → VITALICA_CONFIG.analytics.metaPixel. Vacío
     significa que todavía no lo configuraron y no se hace nada: el sitio no
     depende de esto para funcionar. */
  var pixelCargado = false;

  function cargarPixel() {
    if (pixelCargado) return;
    var id = (typeof VITALICA_CONFIG !== 'undefined' &&
              VITALICA_CONFIG.analytics && VITALICA_CONFIG.analytics.metaPixel) || '';
    if (!id) return;
    pixelCargado = true;

    /* El cargador oficial de Meta, tal cual lo entrega Events Manager. No se
       reescribe "más lindo": si Meta cambia algo, esto se reemplaza entero. */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v;
      s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');

    window.fbq('init', id);
    window.fbq('track', 'PageView');
  }

  /**
   * Un evento del píxel, si está cargado.
   *
   * Lo llaman la ficha de producto, el carrito y el checkout. Si la persona
   * rechazó las cookies, fbq no existe y esto no hace nada: el sitio sigue
   * andando igual y no se manda nada a Meta. Por eso se pregunta acá y no en
   * cada lugar que lo usa.
   *
   * Los nombres son los que pidió Martín y los que entiende Meta:
   * ViewContent, AddToCart, InitiateCheckout, Lead, Contact.
   */
  function evento(nombre, datos) {
    try {
      if (typeof window.fbq === 'function') window.fbq('track', nombre, datos || {});
    } catch (e) { /* nunca romper la página por una métrica */ }
  }

  /* ---------- El cartel ---------- */
  function mostrarCartel() {
    if (document.querySelector('[data-cookies]')) return;

    var caja = document.createElement('div');
    caja.className = 'cookies';
    caja.setAttribute('data-cookies', '');
    caja.setAttribute('role', 'dialog');
    caja.setAttribute('aria-label', 'Aviso de cookies');
    caja.innerHTML =
      '<div class="cookies__texto">' +
        /* EL TEXTO CAMBIÓ CUANDO ENTRÓ EL PÍXEL  ·  19/10/2026
           --------------------------------------------------------------
           Decía "No las usamos para publicidad". Era cierto hasta hoy, y
           dejó de serlo con el píxel de Meta, que existe justamente para
           mostrar anuncios a quien visitó la web.

           Se cambió el cartel ANTES de instalar el píxel, no después.
           Aprobado por Martín el 19/10/2026. */
        '<strong>Usamos cookies para medir visitas y para publicidad</strong>' +
        '<p>Nos ayudan a entender qué se busca en la web y a mostrarte ' +
           'nuestros anuncios en otras plataformas. Podés rechazarlas y el ' +
           'sitio funciona igual. ' +
           '<a href="privacidad.html">Ver política de privacidad</a>.</p>' +
      '</div>' +
      '<div class="cookies__acciones">' +
        '<button type="button" class="btn btn--claro" data-cookies-no>Rechazar</button>' +
        '<button type="button" class="btn btn--primario" data-cookies-si>Aceptar</button>' +
      '</div>';

    document.body.appendChild(caja);
    // Corre el botón de WhatsApp para arriba mientras el cartel esté puesto
    // (en celular le tapaba el botón Aceptar).
    document.body.classList.add('con-cookies');
    // El alta con clase aparte es para que el CSS pueda animar la entrada.
    requestAnimationFrame(function () { caja.classList.add('cookies--visible'); });

    caja.querySelector('[data-cookies-si]').addEventListener('click', function () {
      guardar('si'); cerrar(caja); cargarGA(); cargarPixel();
    });
    caja.querySelector('[data-cookies-no]').addEventListener('click', function () {
      guardar('no'); cerrar(caja);
    });
  }

  function cerrar(caja) {
    document.body.classList.remove('con-cookies');
    caja.classList.remove('cookies--visible');
    setTimeout(function () { if (caja.parentNode) caja.parentNode.removeChild(caja); }, 300);
  }

  /* ---------- Permitir cambiar de opinión después ---------- */
  // El footer tiene un enlace con data-cookies-abrir; también se puede llamar
  // a Vitalica.cookies() desde la consola para probar.
  function reabrir() {
    try { localStorage.removeItem(CLAVE); } catch (e) {}
    mostrarCartel();
  }

  /* DOS MOMENTOS DISTINTOS, Y LA DIFERENCIA IMPORTA  ·  20/10/2026
     --------------------------------------------------------------------
     Esto antes era una sola función que esperaba a DOMContentLoaded. El
     cartel sí tiene que esperar —necesita el <body> para pintarse— pero
     cargar los medidores NO: la decisión ya está en localStorage y no
     depende del DOM.

     Esperar costaba un evento. producto.js es un script común al final del
     body: corre ANTES de DOMContentLoaded. Cuando la ficha disparaba
     ViewContent, el píxel todavía no se había cargado, fbq no existía, y
     evento() —que está escrito para no romper nunca la página— se iba en
     silencio. El evento no se perdía por un error: se perdía por orden.
     AddToCart y Lead nunca se vieron afectados porque salen de un clic,
     que siempre es más tarde.

     Ahora los medidores arrancan apenas se lee la decisión. El cargador de
     Meta define fbq enseguida (una función que encola) aunque fbevents.js
     todavía esté bajando, así que los eventos de la carga quedan en esa
     cola y salen solos cuando llega.

     Si la persona no aceptó, acá no se carga nada: igual que antes. */
  function arrancarMedidores() {
    if (decision() === 'si') { cargarGA(); cargarPixel(); }
  }

  function iniciar() {
    var d = decision();
    if (d === 'si') { cargarGA(); cargarPixel(); }   // por si no corrió arriba
    else if (d !== 'no') mostrarCartel();

    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-cookies-abrir]');
      if (a) { e.preventDefault(); reabrir(); }
    });
  }

  arrancarMedidores();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }

  /* `evento` sale afuera para que la ficha, el carrito y el checkout puedan
     avisar sin saber nada de cookies ni de Meta. Si la persona rechazó, la
     llamada no hace nada. */
  window.VitalicaCookies = { reabrir: reabrir, decision: decision, evento: evento };
})();
