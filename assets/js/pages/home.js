/* ==========================================================================
   VITALICA — pages/home.js  ·  PARTES DINÁMICAS DEL HOME
   --------------------------------------------------------------------------
   Rellena cuatro bloques del index.html leyendo data.js:
     • [data-hero]      → carrusel de 3 slides (con autoplay, flechas y puntos)
     • [data-metas]     → tarjetas "¿Qué querés lograr?" (3 objetivos)
     • [data-productos] → grilla con toda la línea de productos
     • [data-articulos] → tarjetas del blog
   ========================================================================== */
(function () {

  /* ---------- HERO: carrusel ---------- */
  var hero = document.querySelector('[data-hero]');
  if (hero && typeof VITALICA_HERO !== 'undefined') {

    // 1) Armamos el HTML de los slides.
    //    modo 'banner'  → la imagen cubre TODO el rectángulo (con velo oscuro para leer el texto)
    //    modo 'producto' → foto del envase flotando a la derecha (layout clásico)
    // Si la imagen del slide viene de un cambio guardado en admin.html y ese
    // archivo ya no existe, la portada queda rota sin ninguna pista de por qué.
    // Marcamos cuál era la de fábrica; más abajo se engancha el respaldo.
    function respaldo(s) {
      if (!s.imagenPorDefecto || s.imagenPorDefecto === s.imagen) return '';
      return ' data-por-defecto="' + s.imagenPorDefecto + '"';
    }

    /* MODO 'aviso'  ·  12/10/2026, pedido de Martín
       --------------------------------------------------------------------
       Un tercer modo para las piezas que Olimp manda ya terminadas. El video
       del Whey Dubai trae su propio titular quemado —"Royal taste /
       DUBAI-STYLE PROTEIN SHAKE"— en la mitad izquierda, que es justo donde
       el hero escribe el suyo. En modo 'banner' quedaban dos titulares
       encimados y nuestro texto le pasaba por arriba al envase.

       'aviso' se comporta como 'banner' —la pieza cubre todo el rectángulo,
       con video si lo hay— pero no escribe ni volanta ni título ni texto.
       Solo quedan los botones, que es lo único que a la pieza le falta:
       decir dónde se compra. */
    /* LAS DIAPOSITIVAS CON FECHA SE RETIRAN SOLAS  ·  09/12/2026
       --------------------------------------------------------------------
       Mismas dos líneas que ya filtran los mensajes de la barra de anuncios
       (components.js) y los pop-ups (popups.js). Una campaña cargada con
       'hasta' deja de verse sola el día después, sin que nadie entre al
       panel.

       SI EL FILTRO DEJARA LA PORTADA VACÍA, NO SE FILTRA NADA. Un carrusel en
       blanco es mucho peor que una diapositiva vencida: lo primero parece el
       sitio roto, lo segundo parece un descuido. Si alguien le pone fecha a
       todas y se le pasa, la portada sigue mostrando algo. */
    var hoyHero = (typeof Datos !== 'undefined' && Datos.hoyISO)
      ? Datos.hoyISO()
      : new Date().toISOString().slice(0, 10);

    var enFecha = VITALICA_HERO.filter(function (s) {
      if (s.desde && s.desde > hoyHero) return false;   // todavía no arranca
      if (s.hasta && s.hasta < hoyHero) return false;   // ya terminó
      return true;
    });
    var HERO = enFecha.length ? enFecha : VITALICA_HERO;

    var slides = HERO.map(function (s, i) {
      var esAviso  = (s.modo === 'aviso');
      var esBanner = (s.modo === 'banner') || esAviso;
      return '<div class="hero__slide hero__slide--' + (i + 1) +
               (esBanner ? ' hero__slide--banner' : '') +
               (esAviso ? ' hero__slide--aviso' : '') + '">' +
               /* `foco` dice qué parte de la foto no se puede perder al
                  recortar. El CSS trae un 78% 42% que sirve para la mayoría
                  —sujeto a la derecha, aire a la izquierda para el titular—
                  pero no para todas: en la portada del gimnasio la cara está
                  al 63% y con el 78% el recorte caía en el hombro.
                  Cada slide puede pisarlo desde data.js sin tocar el CSS. */
               /* VIDEO DE FONDO, si el slide trae uno.
                  ------------------------------------------------------------
                  La FOTO sigue estando siempre, como poster del video. No es
                  un detalle: mientras el video carga se ve la foto, si el
                  video falla se ve la foto, y si el visitante pidio "reducir
                  movimiento" tambien. La portada nunca queda en blanco
                  esperando megabytes.

                  muted y playsinline no son opcionales: sin los dos, ningun
                  navegador de celular arranca un video solo. Y con sonido
                  seria peor que no ponerlo.

                  preload="none": el video NO se descarga hasta que hace
                  falta. Lo enciende el carrusel cuando ese slide esta a la
                  vista. Sin esto, todos los visitantes se bajan el video
                  aunque nunca lleguen a verlo. */
               (esBanner && s.video
                 ? '<video class="hero__cover hero__video" data-hero-video ' +
                       'muted playsinline loop preload="none" ' +
                       'poster="' + s.imagen + '" ' +
                       (s.foco ? 'style="object-position:' + s.foco + '" ' : '') +
                       'aria-hidden="true" tabindex="-1">' +
                     '<source src="' + s.video + '" type="video/mp4">' +
                   '</video>'
                 : '') +
               (esBanner
                 /* LA FOTO DEL HERO VA PRIMERO  ·  13/11/2026
                    Es la imagen mas grande de la portada y la que define cuanto
                    tarda en verse "cargada". Sin decir nada, el navegador la
                    pone en la misma cola que los iconos y las fotos de abajo.
                    fetchpriority="high" la saca de esa cola. Y NO lleva
                    loading="lazy" a proposito: esta a la vista desde el
                    primer momento, diferirla seria empeorarla. */
                 ? '<img class="hero__cover" src="' + s.imagen + '" alt="" fetchpriority="high"' +
                   (s.foco ? ' style="object-position:' + s.foco + '"' : '') +
                   (s.video ? ' data-tapado-por-video' : '') +
                   respaldo(s) + '>'
                 : '') +
               '<div class="contenedor hero__inner">' +
                 '<div class="hero__contenido">' +
                   /* En modo aviso no se escribe nada: la pieza ya trae su
                      titular. Los campos igual existen en data.js, como
                      respaldo para el día que la diapositiva vuelva a ser
                      'banner' o que Olimp mande una pieza sin texto. */
                   (esAviso ? '' :
                     '<p class="hero__eyebrow">' + s.eyebrow + '</p>' +
                     /* UN SOLO <h1> POR PAGINA  ·  13/11/2026
                        Las tres diapositivas se dibujan juntas --el carrusel
                        las mueve con CSS, no las crea y destruye-- asi que un
                        <h1> por diapositiva daba tres <h1> en la portada. Un
                        lector de pantalla los lee como tres titulos de la
                        pagina y no se entiende cual manda.
                        El titulo de la pagina es el de la primera; los otros
                        dos son texto promocional y van como parrafo. Se ven
                        igual: lo que antes heredaban del h1 --la fuente de
                        titulo y el peso-- ahora lo trae .hero__titulo. */
                     (i === 0
                       ? '<h1 class="hero__titulo">' + s.titulo + '</h1>'
                       : '<p class="hero__titulo">' + s.titulo + '</p>') +
                     '<p class="hero__texto">' + s.texto + '</p>') +
                   '<div class="hero__acciones">' +
                     '<a href="' + s.cta1.href + '" class="btn btn--primario btn--grande">' + s.cta1.texto + '</a>' +
                     (s.cta2 ? '<a href="' + s.cta2.href + '" class="btn btn--claro btn--grande">' + s.cta2.texto + '</a>' : '') +
                   '</div>' +
                 '</div>' +
                 (esBanner ? '' : '<div class="hero__media"><img src="' + s.imagen + '" alt="" width="700" height="700"></div>') +
               '</div>' +
             '</div>';
    }).join('');

    // 2) Puntos indicadores (uno por slide)
    var puntos = HERO.map(function (_, i) {
      return '<button class="hero__dot' + (i === 0 ? ' activo' : '') + '" data-ir="' + i + '" aria-label="Ir al slide ' + (i + 1) + '"></button>';
    }).join('');

    hero.innerHTML =
      '<div class="hero__track">' + slides + '</div>' +
      '<button class="hero__flecha hero__flecha--prev" aria-label="Anterior">&#8249;</button>' +
      '<button class="hero__flecha hero__flecha--next" aria-label="Siguiente">&#8250;</button>' +
      '<div class="hero__dots">' + puntos + '</div>';

    // Respaldo de la portada: si la imagen guardada desde admin.html no carga,
    // volvemos a la de fábrica en vez de dejar el hueco. Va como listener y no
    // como atributo onerror porque el HTML se arma concatenando cadenas y las
    // comillas anidadas ahí adentro son un problema esperando a pasar.
    hero.querySelectorAll('.hero__cover[data-por-defecto]').forEach(function (img) {
      img.addEventListener('error', function () {
        var dePorDefecto = img.getAttribute('data-por-defecto');
        if (img.getAttribute('src') === dePorDefecto) return;  // ya falló el respaldo: cortamos
        console.warn('Hero: no cargó ' + img.getAttribute('src') +
                     ' (viene de un cambio guardado en admin.html). Uso ' + dePorDefecto + '.');
        img.setAttribute('src', dePorDefecto);
      });
    });

    // 3) Lógica del carrusel
    var track = hero.querySelector('.hero__track');
    var dots = hero.querySelectorAll('.hero__dot');
    var total = HERO.length;
    var actual = 0;
    var timer;

    /* ------------------------------------------------------------------
       LOS VIDEOS DEL HERO

       Solo toca el del slide que se esta viendo. Los demas quedan quietos y
       sin descargar: un video detenido pero descargado ya le costo los
       megabytes al visitante.

       NO SE REPRODUCE NADA si:

         · El sistema pide "reducir movimiento". Hay gente a la que el
           movimiento en pantalla le da mareo, y el sistema operativo ya
           tiene una casilla donde lo dijo.
         · El navegador avisa que la conexion es cara o lenta (saveData,
           2g, 3g). Bajarle 4 MB a alguien que paga por megabyte para
           adornar una portada no esta bien.

       En cualquiera de esos casos queda la foto, que es el poster del
       video, y nadie nota que falta nada.
       ------------------------------------------------------------------ */
    var videos = hero.querySelectorAll('[data-hero-video]');

    function videosPermitidos() {
      try {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      } catch (e) {}
      var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (c) {
        if (c.saveData) return false;
        if (/(^|-)(2g|3g)$/.test(String(c.effectiveType || ''))) return false;
      }
      return true;
    }

    var conVideo = videosPermitidos();

    function acomodarVideos() {
      if (!conVideo || !videos.length) return;

      for (var i = 0; i < videos.length; i++) {
        var v = videos[i];
        var suyo = v.closest('.hero__slide');
        var esteEsElQueSeVe = suyo && suyo === hero.querySelectorAll('.hero__slide')[actual];

        if (esteEsElQueSeVe) {
          /* preload="none" en el HTML significa que ni el primer byte se
             pidio. load() es lo que arranca la descarga, y recien acá. */
          if (!v.dataset.arrancado) { v.dataset.arrancado = '1'; v.load(); }
          var promesa = v.play();
          /* Si el navegador se niega igual -pasa en algunos con ahorro de
             bateria- no se hace nada: queda el poster. */
          if (promesa && promesa.catch) promesa.catch(function () {});
        } else if (!v.paused) {
          v.pause();
        }
      }
    }

    function ir(i) {
      actual = (i + total) % total;
      track.style.transform = 'translateX(-' + (actual * 100) + '%)';
      dots.forEach(function (d, di) { d.classList.toggle('activo', di === actual); });
      acomodarVideos();
    }

    /* Con la pestaña en segundo plano no tiene sentido seguir decodificando
       video: gasta bateria para nadie. */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        for (var i = 0; i < videos.length; i++) videos[i].pause();
      } else {
        acomodarVideos();
      }
    });

    acomodarVideos();
    /* SI PIDIERON MENOS MOVIMIENTO, NO SE MUEVE SOLO  ·  13/11/2026
       prefers-reduced-motion no es una preferencia estetica: la activa gente a
       la que el movimiento le da nauseas o mareo. Las flechas y los puntos
       siguen andando, asi que no se pierde el carrusel: se pierde el que pase
       solo. Se pregunta UNA vez y se guarda, porque esto lo llaman tambien las
       flechas y los puntos al tocarlos; si la pregunta viviera afuera, el
       primer clic volveria a encender el automatico que acabamos de apagar. */
    var sinMovimiento = !!(window.matchMedia &&
                           window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function reiniciarAutoplay() {
      clearInterval(timer);
      if (sinMovimiento) return;
      timer = setInterval(function () { ir(actual + 1); }, 6000);
    }

    hero.querySelector('.hero__flecha--next').addEventListener('click', function () { ir(actual + 1); reiniciarAutoplay(); });
    hero.querySelector('.hero__flecha--prev').addEventListener('click', function () { ir(actual - 1); reiniciarAutoplay(); });
    dots.forEach(function (d) {
      d.addEventListener('click', function () { ir(parseInt(d.dataset.ir, 10)); reiniciarAutoplay(); });
    });
    hero.addEventListener('mouseenter', function () { clearInterval(timer); });
    hero.addEventListener('mouseleave', reiniciarAutoplay);

    /* QUE SE PUEDA PARAR SIN MOUSE  ·  13/11/2026
       El carrusel pasaba solo cada 6 segundos y lo unico que lo frenaba era
       pasar el mouse por encima. En el celular no hay mouse, y con teclado
       tampoco paraba: el que recorre las flechas con Tab veia la diapositiva
       cambiarse sola debajo del foco.
       Ahora para tambien cuando el foco entra al carrusel, y vuelve a andar
       cuando se va. */
    hero.addEventListener('focusin',  function () { clearInterval(timer); });
    hero.addEventListener('focusout', function () { reiniciarAutoplay(); });

    reiniciarAutoplay();
  }

  /* ---------- AVISO DE OLIMP: mitad pieza, mitad palabra nuestra ----------
     La pieza que manda la marca a un costado, y al lado lo que decimos
     nosotros. Ver el porqué completo en VITALICA_CONFIG.avisoHome, en
     data.js.

     EL RESUMEN DE POR QUÉ ES ASÍ Y NO UNA BANDA. Primero fue una banda de
     ancho completo con la pieza sola. Se probó de tres formas —estirada,
     con techo, enmarcada sobre negro— y las tres se veían igual: una
     publicidad pegada en el medio de la página, que es justo lo que la
     gente aprendió a saltear. Y encima muda, porque la pieza habla en
     inglés en un sitio en castellano.

     Partida en dos se arregla solo: el video pasa a ser la ilustración de
     una sección como cualquier otra, con su volanta, su título y su botón
     en castellano. Deja de competir con la página y empieza a formar parte.

     El video mantiene las reservas del hero: con "reducir movimiento",
     saveData o 2G/3G no se escribe el <video> y queda la foto, que es la
     misma pieza quieta. No se pierde nada más que el movimiento. */
  var contAviso = document.querySelector('[data-aviso-home]');
  var aviso = VITALICA_CONFIG.avisoHome;
  if (contAviso) {
    if (!aviso || !aviso.activo || !aviso.imagen) {
      // Sin aviso no queda una sección vacía ocupando lugar: se saca del todo.
      contAviso.remove();
    } else {
      function movimientoPermitido() {
        try {
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
        } catch (e) {}
        var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
        if (c) {
          if (c.saveData) return false;
          if (/(^|-)(2g|3g)$/.test(String(c.effectiveType || ''))) return false;
        }
        return true;
      }

      var conVideoAviso = aviso.video && movimientoPermitido();

      contAviso.hidden = false;
      contAviso.innerHTML =
        '<div class="contenedor">' +
        '<div class="aviso-nuevo__caja">' +
        '<div class="aviso-nuevo__pieza">' +
          /* La imagen está siempre, también cuando hay video: es el poster,
             y es lo que se ve mientras el video baja. */
          '<img class="aviso-nuevo__medio" src="' + aviso.imagen + '" ' +
               'alt="' + (aviso.alt || '') + '" width="1920" height="1080" loading="lazy">' +
          /* EL ARRANQUE LO MANEJA EL NAVEGADOR  ·  10/10/2026
             ------------------------------------------------------------
             Antes había acá un IntersectionObserver que llamaba a play()
             cuando la banda se acercaba. Se veía prolijo y no andaba: el
             observador guarda el nodo del video en un cierre, y cualquier
             cosa que vuelva a dibujar la banda deja en pantalla un video
             nuevo que nadie enciende. En producción la banda se veía
             quieta, con el video cargado y en pausa.

             `autoplay` + `muted` + `playsinline` lo resuelve el navegador,
             sin cierres ni nodos guardados que se vuelvan viejos: arranca
             cuando el video está a la vista y lo pausa al salir.

             LO QUE SE PAGA: con autoplay el navegador se baja el archivo
             aunque el visitante nunca llegue a la banda. preload="none" no
             alcanza para evitarlo —autoplay le gana— así que son 1,4 MB en
             cada visita al home. Medido, no supuesto.

             Se acepta porque la banda está apenas debajo del hero y casi
             todo el mundo la cruza, y porque la alternativa era un video
             que no se reproduce. Lo que sí se respeta es el filtro de más
             arriba: con "reducir movimiento", saveData o conexión 2G/3G el
             <video> no se escribe, y entonces no hay nada que bajar. */
          (conVideoAviso
            ? '<video class="aviso-nuevo__medio aviso-nuevo__video" ' +
                     'autoplay muted playsinline loop preload="none" ' +
                     'poster="' + aviso.imagen + '" aria-hidden="true" tabindex="-1">' +
                '<source src="' + aviso.video + '" type="video/mp4">' +
              '</video>'
            : '') +
        '</div>' +

        /* LA COLUMNA DE TEXTO. Lo que la pieza no dice y lo que no puede
           decir: que esto se consigue acá, en castellano, y con el botón
           que lleva al sabor exacto.

           Los datos van como fichitas y no como una cinta que desfila. La
           cinta era vistosa pero reforzaba justo lo que queríamos sacar:
           una tira de publicidad cruzando la página. Acá son tres datos
           quietos al lado del título, que es como los lee alguien que está
           decidiendo si le sirve. */
        '<div class="aviso-nuevo__texto">' +
          /* La volanta va como chapita encendida y no como un renglón gris.
             Es la que tiene que gritar "esto es nuevo": si eso no se ve en
             el primer golpe de vista, el resto de la sección da igual. */
          (aviso.eyebrow ? '<p class="aviso-nuevo__chapa">' + aviso.eyebrow + '</p>' : '') +
          '<h2 class="aviso-nuevo__titulo">' + (aviso.titulo || '') + '</h2>' +
          (aviso.texto ? '<p class="aviso-nuevo__bajada">' + aviso.texto + '</p>' : '') +
          (Array.isArray(aviso.datos) && aviso.datos.length
            ? '<ul class="aviso-nuevo__datos">' +
                aviso.datos.map(function (d) {
                  return '<li>' + d + '</li>';
                }).join('') +
              '</ul>'
            : '') +
          (aviso.cta
            ? '<a class="btn btn--primario btn--grande aviso-nuevo__btn" href="' + aviso.cta.href + '">' +
                aviso.cta.texto +
              '</a>'
            : '') +
        '</div>' +
        '</div>' +
        '</div>';

      /* LA ENTRADA. La sección llega apagada —la pieza y el texto un poco
         corridos y transparentes— y se arma cuando entra en pantalla. Es la
         diferencia entre encontrarse algo que ya estaba ahí y que algo
         aparezca: lo segundo se mira.

         Con un 25% a la vista, no apenas asoma: si se dispara antes, la
         animación pasa fuera de cuadro y el visitante llega tarde, cuando
         ya terminó.

         Sin IntersectionObserver la clase se pone de una y se ve armada
         desde el principio: se pierde la entrada, no el contenido. */
      if ('IntersectionObserver' in window) {
        var obsEntrada = new IntersectionObserver(function (entradas) {
          entradas.forEach(function (e) {
            if (!e.isIntersecting) return;
            contAviso.classList.add('es-visible');
            obsEntrada.disconnect();
          });
        }, { threshold: 0.25 });
        obsEntrada.observe(contAviso);
      } else {
        contAviso.classList.add('es-visible');
      }
    }
  }

  /* ---------- METAS ("¿Qué querés lograr?") ---------- */
  var contMetas = document.querySelector('[data-metas]');
  if (contMetas) {
    contMetas.innerHTML = VITALICA_METAS.map(function (m) {
      /* La foto va como <img> y no como background-image para que el
         navegador la trate como imagen de verdad: la puede diferir con
         loading="lazy" y la sirve del tamaño que corresponde. El velo oscuro
         y el texto encima los pone el CSS.
         Se emite siempre; en el diseño actual el CSS no la muestra, porque
         ahí cada mosaico tiene su degradado de color. */
      return '<a class="categoria-card" href="productos.html?meta=' + m.id + '">' +
               (m.foto
                 ? '<img class="categoria-card__foto" src="' + m.foto + '" alt="" ' +
                   'width="900" height="600" loading="lazy">'
                 : '') +
               /* El envoltorio existe siempre. En el diseño actual es
                  `display: contents`, o sea que no cambia nada: los tres
                  <span> siguen siendo hijos directos de la tarjeta. En el
                  2026 se convierte en la placa de vidrio sobre la foto. */
               '<span class="categoria-card__texto">' +
                 '<span class="categoria-card__nombre">' + (m.accion || m.nombre) + '</span>' +
                 '<span class="categoria-card__desc">' + m.descripcion + '</span>' +
                 '<span class="categoria-card__cta">Ver productos →</span>' +
               '</span>' +
             '</a>';
    }).join('');
  }

  /* ---------- PRODUCTOS (toda la línea) ---------- */
  var contProductos = document.querySelector('[data-productos]');
  if (contProductos) {
    /* LOS NUEVOS PRIMERO  ·  pedido de Facu, 8/10/2026
       --------------------------------------------------------------------
       Mismo criterio que en el catálogo: se ordena por la etiqueta "Nuevo",
       que es la misma que pinta el globito azul en la tarjeta. Lo que se ve y
       lo que se ordena salen del mismo dato, así que si marketing le saca la
       etiqueta desde el panel, el producto deja de ir adelante solo.

       Va acá además de en productos.js porque son dos listas distintas: esta
       es la del home, que muestra la línea entera sin filtros. Facu lo pidió
       mirando justamente esta.

       El segundo criterio es "destacado", que antes se aplicaba con `order`
       desde tema-2026.css. Eran dos órdenes peleando: el HTML decía una cosa
       y el CSS dibujaba otra, y ganaba el CSS. Por eso el Vita-min 40+ salía
       en la fila de abajo siendo la segunda tarjeta. Ahora los dos criterios
       viven acá, en el mismo sort, y el orden del HTML es el que se ve.

       Array.sort es estable desde ES2019, así que adentro de cada bloque se
       respeta el orden de data.js, que es el que eligió marketing. */
    /* conSaboresAparte() agrega las tarjetas de sabor —hoy, el Chocolate
       Dubai— antes de ordenar, no después. Si se agregaran después quedarían
       pegadas adelante sin pasar por el mismo criterio que el resto, y el
       día que haya dos sabores aparte el orden entre ellos sería el del
       archivo y no el de la etiqueta. Ver VITALICA_SABORES_APARTE. */
    var nuevoPrimero = Datos.conSaboresAparte(VITALICA_PRODUCTOS.slice()).sort(function (a, b) {
      /* Se pregunta por el globito que la tarjeta va a dibujar, no por
         p.tags. No es lo mismo: el globito sale de etiquetaDe(), que respeta
         lo que marketing eligió en el panel, y "— Sin etiqueta —" lo apaga
         sin borrar el tag viejo de data.js.

         Leyendo p.tags pasaba esto: el Redweiler y el Vita-min 40+ tienen
         todavía el tag "Nuevo" de hace meses pero el globito apagado, así
         que iban adelante sin que nada en pantalla explicara por qué.
         Preguntando por el globito, apagarlo los saca del bloque. */
      function esNuevo(p) {
        var et = Vitalica.etiquetaDe(p);
        return (et && /nuevo/i.test(et.texto)) ? 1 : 0;
      }
      return (esNuevo(b) - esNuevo(a)) ||
             ((b.destacado ? 1 : 0) - (a.destacado ? 1 : 0));
    });
    contProductos.innerHTML = nuevoPrimero.map(function (p) {
      return Vitalica.cardProducto(p);
    }).join('');
  }

  /* ---------- BLOG ---------- */
  var contArticulos = document.querySelector('[data-articulos]');
  if (contArticulos) {
    contArticulos.innerHTML = VITALICA_ARTICULOS.map(function (a) {
      return Vitalica.cardArticulo(a);
    }).join('');
  }

  /* ---------- COMUNIDAD / INSTAGRAM ("Sumate a la comunidad") ----------
     Posteos simulados que enlazan al perfil real. En producción, IT conecta
     el feed verdadero de Instagram (ver HANDOFF-IT.md). */
  var contIg = document.querySelector('[data-instagram]');
  if (contIg && VITALICA_CONFIG.comunidad) {
    var com = VITALICA_CONFIG.comunidad;
    var urlIg = (VITALICA_CONFIG.redes && VITALICA_CONFIG.redes.instagram) || '#';

    /* Feed REAL de Instagram vía Curator.io (el mismo que ya corre en
       vitalica.com.py). Si 'curatorId' está vacío, más abajo cae a la
       grilla de imágenes simuladas. */
    if (com.curatorId) {
      contIg.className = 'ig-embed';
      contIg.innerHTML = '<div id="curator-feed-default-feed-layout">' +
        '<a href="https://curator.io" target="_blank" rel="noopener" class="crt-logo crt-tag">Powered by Curator.io</a></div>';
      var s = document.createElement('script');
      s.async = true;
      s.charset = 'UTF-8';
      s.src = 'https://cdn.curator.io/published/' + com.curatorId + '.js';
      document.head.appendChild(s);
    } else {
    contIg.innerHTML = (com.posts || []).filter(Boolean).map(function (src) {
      return '<a class="ig-tile" href="' + urlIg + '" target="_blank" rel="noopener" aria-label="Ver publicación en Instagram">' +
               '<img src="' + src + '" alt="Publicación de Instagram de Vitalica" loading="lazy" width="400" height="400">' +
               '<span class="ig-tile__overlay">' + Vitalica.iconos.instagram + '</span>' +
             '</a>';
    }).join('');
    }
    var handleEl = document.querySelector('[data-ig-handle]');
    if (handleEl) handleEl.textContent = com.handle || '@vitalica.py';
    var linkEl = document.querySelector('[data-ig-link]');
    if (linkEl) {
      linkEl.href = urlIg;
      linkEl.textContent = 'Seguir a ' + (com.handle || '@vitalica.py');
    }
  }
  /* ---------- EMBAJADORES Y NUTRICIONISTAS ----------
     Sin biografías a propósito: ver el comentario en data.js.

     DE DOS COLUMNAS A DOS GRUPOS APILADOS  (1/10/2026)
     --------------------------------------------------
     Estaban uno al lado del otro. El problema no era el diseño sino la
     aritmética: son 4 atletas contra 10 nutricionistas, y dos columnas de
     alturas tan distintas siempre dejan la derecha colgando tres filas más
     abajo. Ninguna cantidad de retoques arregla eso.

     Apilados, cada grupo usa el ancho entero y entran 5 por fila: los
     atletas llenan una fila justa y las nutricionistas dos. No queda ni un
     borde dentado.

     Y la ficha dejó de ser un círculo de 130px. Ahora es una tarjeta
     vertical 3:4 con la foto a sangre y el nombre encima. El motivo es
     concreto: las fotos de atletas son de competencia, de cuerpo entero.
     Metidas en un círculo quedaba la cara recortada y se perdía justo lo
     que hacía buena a la foto -Astrid corriendo, Ricardo entrenando-. */
  var contEmb = document.querySelector('[data-embajadores]');
  if (contEmb && VITALICA_CONFIG.embajadores) {
    var em = VITALICA_CONFIG.embajadores;
    var todos = em.gente || [];

    function fichaEmbajador(g, i) {
      /* Sin foto se dibuja una placa con las iniciales en vez de un <img>
         roto. No es un adorno: es el aviso de que falta esa foto, y se va
         solo en cuanto se carga la ruta en data.js. */
      var medio = g.foto
        ? '<img class="embajador__foto" src="' + g.foto + '" alt="' + g.nombre + '" ' +
               'width="600" height="800" loading="lazy">'
        : '<span class="embajador__foto embajador__foto--falta" aria-hidden="true">' +
            g.nombre.split(' ').map(function (p) { return p.charAt(0); })
                    .join('').slice(0, 2).toUpperCase() +
          '</span>';

      var cuenta = (g.instagram || '').replace('@', '');

      /* Con Instagram la tarjeta entera es el enlace: el objetivo táctil
         pasa de un renglón de texto chico a los 230x300 de la ficha. Sin
         Instagram no hay a dónde ir, así que va un <div> y no un <a>
         vacío, que para un lector de pantalla es un enlace roto. */
      var abre = cuenta
        ? '<a class="embajador" href="https://instagram.com/' + cuenta + '" ' +
          'target="_blank" rel="noopener">'
        : '<div class="embajador">';
      var cierra = cuenta ? '</a>' : '</div>';

      return abre +
               medio +
               '<span class="embajador__velo" aria-hidden="true"></span>' +
               '<span class="embajador__pie">' +
                 '<span class="embajador__nombre">' + g.nombre + '</span>' +
                 (cuenta ? '<span class="embajador__ig">@' + cuenta + '</span>' : '') +
               '</span>' +
             cierra;
    }

    function grupo(rol) {
      var lista = todos.filter(function (g) {
        // Quien no tenga rol cargado cuenta como embajador: es lo que era
        // antes de que existiera el campo.
        return (g.rol || 'embajador') === rol;
      });

      /* Primero quienes tienen foto, después las placas de iniciales.
         Mezcladas quedaban tres rectángulos naranjas repartidos al azar
         entre las caras y parecía un error de carga. Juntas al final se
         leen como "estas faltan", que es la verdad.

         El orden entre quienes sí tienen foto no se toca: sort() es
         estable en todos los navegadores desde 2019, así que se respeta
         el orden de data.js. Y esto se arregla solo: en cuanto llega una
         foto, esa persona sube con el resto sin tocar nada acá. */
      return lista.slice().sort(function (a, b) {
        return (b.foto ? 1 : 0) - (a.foto ? 1 : 0);
      });
    }

    var cols = em.columnas || {};

    /* LOS DOS GRUPOS SE DIBUJAN SIEMPRE, aunque uno esté vacío.
       -----------------------------------------------------------------
       Un hueco pelado se lee como un error de maquetado; un hueco CON UNA
       LÍNEA QUE EXPLICA se lee como una sección en construcción, que es la
       verdad. Así que el grupo vacío muestra su texto de espera y listo. */
    var cuerpo =
      '<div class="embajadores__grupos">' +
        [['embajador', grupo('embajador')],
         ['nutricionista', grupo('nutricionista')]].map(function (par) {
          var meta = cols[par[0]] || {};
          var gente = par[1];
          return '<section class="embajadores__grupo">' +
                   '<div class="embajadores__cabecera">' +
                     '<h3 class="embajadores__columna-titulo">' +
                       (meta.titulo || par[0]) + '</h3>' +
                     (meta.texto
                       ? '<p class="embajadores__columna-texto">' + meta.texto + '</p>'
                       : '') +
                     (gente.length
                       ? '<span class="embajadores__cuenta">' + gente.length + '</span>'
                       : '') +
                   '</div>' +
                   (gente.length
                     ? '<div class="embajadores__grid">' +
                         gente.map(fichaEmbajador).join('') +
                       '</div>'
                     : '<p class="embajadores__vacio">' +
                         (meta.vacio || 'Todavía no hay nadie cargado en este grupo.') +
                       '</p>') +
                 '</section>';
        }).join('') +
      '</div>';

    contEmb.innerHTML =
      '<div class="contenedor">' +
        '<div class="encabezado-seccion centrado">' +
          '<p class="eyebrow">' + (em.eyebrow || 'Olimp Team') + '</p>' +
          '<h2>' + em.titulo + '</h2>' +
          '<p class="embajadores__intro">' + em.texto + '</p>' +
        '</div>' +
        cuerpo +
      '</div>';
  }

  /* ---------- CIENCIA REAL: los tres pilares de Olimp ----------
     Textos e íconos salen de VITALICA_CONFIG.ciencia (data.js), que a su vez
     viene del brief de marketing. */
  var contCiencia = document.querySelector('[data-ciencia]');
  if (contCiencia && VITALICA_CONFIG.ciencia) {
    var ci = VITALICA_CONFIG.ciencia;
    var pilares = (ci.pilares || []).map(function (pl) {
      return '<article class="pilar">' +
               // Sin width/height fijos: cada ícono tiene su propia proporción
               // (uno es vertical y dos son logotipos apaisados). El CSS les da
               // alto común y deja el ancho libre.
               // La foto real del laboratorio o de la planta. Se emite
               // siempre que exista; en el diseño actual el CSS la esconde y
               // deja el ícono gris, como estaba.
               (pl.foto
                 ? '<img class="pilar__foto" src="' + pl.foto + '" alt="" ' +
                   'width="700" height="500" loading="lazy">'
                 : '') +
               '<img class="pilar__icono" src="' + pl.icono + '" alt="" loading="lazy" width="34" height="34">' +
               '<h3 class="pilar__titulo">' + pl.titulo + '</h3>' +
               '<p class="pilar__texto">' + pl.texto + '</p>' +
             '</article>';
    }).join('');

    /* VIDEO VERTICAL DE LA PLANTA
       ------------------------------------------------------------------
       Va aca y no en el hero por una razon de formato: la pieza que mando
       Olimp es 1080x1920, hecha para Instagram. En el hero, que es una
       banda ancha, se perderia el 72% del cuadro y quedaria una franja sin
       sentido. Aca se muestra completa, con la forma que le corresponde.

       Y ademas es donde corresponde por contenido: el video es de la planta
       de Olimp y esta seccion habla justamente de como fabrican.

       Mismas reglas que el hero: no se descarga hasta que se ve, no arranca
       con "reducir movimiento" ni con datos limitados, y la imagen de
       respaldo es el poster. */
    var video = (ci.video || '').trim();

    contCiencia.innerHTML =
      '<div class="contenedor">' +
        '<div class="encabezado-seccion centrado">' +
          '<p class="eyebrow">' + (ci.eyebrow || 'Respaldo') + '</p>' +
          '<h2>' + ci.titulo + '</h2>' +
          '<p class="ciencia__intro">' + ci.texto + '</p>' +
        '</div>' +
        (video
          ? '<div class="ciencia-con-video">' +
              '<figure class="ciencia-video">' +
                '<video data-ciencia-video muted playsinline loop preload="none" ' +
                       'poster="' + (ci.videoPoster || '') + '" aria-hidden="true" tabindex="-1">' +
                  '<source src="' + video + '" type="video/mp4">' +
                '</video>' +
              '</figure>' +
              '<div class="pilares-grid pilares-grid--angosta">' + pilares + '</div>' +
            '</div>'
          : '<div class="pilares-grid">' + pilares + '</div>') +
      '</div>';

    /* Se enciende cuando entra en pantalla, no antes. Un video que se
       descarga al abrir la pagina le cuesta megabytes a todo el mundo,
       incluida la mayoria que nunca baja hasta aca. */
    var vid = contCiencia.querySelector('[data-ciencia-video]');
    if (vid) {
      var permitido = true;
      try { permitido = !window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
      var con = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (con && (con.saveData || /(^|-)(2g|3g)$/.test(String(con.effectiveType || '')))) permitido = false;

      if (permitido && 'IntersectionObserver' in window) {
        var ojo = new IntersectionObserver(function (entradas) {
          entradas.forEach(function (e) {
            if (e.isIntersecting) {
              if (!vid.dataset.arrancado) { vid.dataset.arrancado = '1'; vid.load(); }
              var pr = vid.play();
              if (pr && pr.catch) pr.catch(function () {});
            } else if (!vid.paused) {
              vid.pause();
            }
          });
        }, { threshold: 0.35 });
        ojo.observe(vid);
      }
    }
  }

  /* ---------- ALIADOS COMERCIALES ----------
     Logos de los locales donde se consigue la línea Olimp. Cada uno lleva su
     propia altura (vienen con proporciones muy distintas entre sí). */
  var contAliados = document.querySelector('[data-aliados]');
  if (contAliados && typeof VITALICA_TIENDAS !== 'undefined') {
    contAliados.innerHTML = VITALICA_TIENDAS.map(function (t) { return Vitalica.logoAliado(t); }).join('');
    var al = VITALICA_CONFIG.aliados || {};
    var tit = document.querySelector('[data-aliados-titulo]');
    if (tit && al.titulo) tit.textContent = al.titulo;
    var txt = document.querySelector('[data-aliados-texto]');
    if (txt && al.texto) txt.textContent = al.texto;
  }

})();
