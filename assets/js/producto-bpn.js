/* ==========================================================================
   VITALICA · Ficha de producto, parte de abajo estilo BPN  ·  nov 2026
   --------------------------------------------------------------------------
   Corre DESPUÉS de pages/producto.js y reacomoda lo que ese archivo ya
   pintó. No cambia ningún texto: usa los mismos datos de siempre.

     1. "¿Qué hace por vos?"  las 3 tarjetas pasan de ícono a FOTO cuadrada.
     2. "Cómo se toma"        bloque nuevo: texto (1/3) + foto grande (2/3).
                              Sale de Datos.guia(id): comoTomar, pasos y
                              queEsperar. Si el producto no tiene guía, no
                              aparece.
     1b. "Para tu entrenamiento"  franja de 3 fotos de gente entrenando,
                              compartidas por categoría (VITALICA_FOTOS_ENTRENO).
                              Solo aparece si la categoría tiene sus 3 fotos.
     3. Preguntas frecuentes  salen del desplegable de la columna de compra
                              a una sección propia, con WhatsApp al costado.
                              Se muda TODO lo que había adentro (preguntas,
                              "lo que sí / lo que no", expectativas).

   Fotos: VITALICA_FOTOS_FICHA (assets/js/data-fotos-ficha.js). Si a un
   producto le falta una foto, se usa el envase sobre fondo suave: la
   página nunca queda con un hueco.
   ========================================================================== */
(function () {
  'use strict';
  if (typeof Datos === 'undefined') return;

  var id = new URLSearchParams(location.search).get('id');
  var p = id ? Datos.producto(id) : null;
  var mk = document.querySelector('[data-producto-marketing]');
  // Si producto.js no llegó a pintar la parte de abajo, no se toca nada
  if (!p || !mk || !mk.children.length) return;
  /* Se activa producto por producto: solo en los que marketing ya aprobó
     (VITALICA_FICHA_NUEVA en data-fotos-ficha.js). El resto queda como hoy. */
  if (typeof VITALICA_FICHA_NUEVA === 'undefined' || VITALICA_FICHA_NUEVA.indexOf(p.id) === -1) return;

  var g = Datos.guia(p.id) || {};
  var fotos = (typeof VITALICA_FOTOS_FICHA !== 'undefined' && VITALICA_FOTOS_FICHA[p.id]) || {};
  var envase = p.imagen || '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function foto(src, alt, clase) {
    var usaEnvase = !src;
    src = src || envase;
    if (!src) return '<div class="' + clase + '"></div>';
    return '<div class="' + clase + (usaEnvase ? ' ' + clase + '--envase' : '') + '">' +
             '<img src="' + esc(src) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async">' +
           '</div>';
  }


  /* ---------- A. Arriba: imagen que invita a bajar ----------
     La columna de la foto es más corta que la de compra y quedaba un hueco.
     Se llena con una imagen grande del producto (fotos.invitacion; si no hay,
     la del bloque "Cómo se toma") que ocupa justo ese espacio. Al tocarla, la
     página baja sola hasta la parte de abajo. Solo en computadora. */
  (function invitacion() {
    var col = document.querySelector('.producto__col-media');
    var src = fotos.invitacion || fotos.bloque;
    if (!col || !src || col.querySelector('.pbn-invita')) return;
    col.insertAdjacentHTML('beforeend',
      '<a class="pbn-invita" href="#pbn-abajo" aria-label="Ver todo sobre ' + esc(p.nombre) + '">' +
        '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async"' +
          (fotos.invitacionPos ? ' style="object-position:' + esc(fotos.invitacionPos) + '"' : '') + '>' +
        '<span class="pbn-invita__pie">' +
          '<span class="pbn-invita__txt"><strong>Mirá todo lo que hace por vos</strong>' +
            '<small>Beneficios, cómo se toma y preguntas</small></span>' +
          '<span class="pbn-invita__flecha" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>' +
          '</span>' +
        '</span>' +
      '</a>');
    col.querySelector('.pbn-invita').addEventListener('click', function (e) {
      var destino = document.getElementById('pbn-abajo');
      if (!destino) return;
      e.preventDefault();
      destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  })();

  /* ---------- 0. Foto de fondo de la franja con la frase ----------
     Hoy todos los productos usan la misma (banda-producto.jpg, con Iso Plus).
     Si el producto tiene la suya en VITALICA_FOTOS_FICHA[id].banda, se usa
     esa con el mismo oscurecido; si no, queda la de siempre. */
  var banda = mk.querySelector('.prod-banda');
  var ancla = banda || mk.firstElementChild;
  if (ancla && !document.getElementById('pbn-abajo')) { ancla.id = 'pbn-abajo'; ancla.style.scrollMarginTop = '96px'; }
  if (banda && fotos.banda) {
    // Modo 'izquierda': foto con el producto a la izquierda y el resto negro;
    // se muestra entera (alto completo) y la frase cae sobre la parte negra.
    // Modo por defecto: la foto cubre toda la franja, oscurecida.
    // Dirección completa: una url() dentro de una variable CSS se resuelve
    // contra la hoja de estilos (assets/css/), no contra la página.
    var urlBanda = fotos.banda;
    try { urlBanda = new URL(fotos.banda, location.href).href; } catch (e) {}
    banda.style.setProperty('--pbn-banda-img', 'url("' + urlBanda + '")');
    banda.classList.add(fotos.bandaModo === 'izquierda' ? 'pbn-banda--izquierda' : 'pbn-banda--cubre');
  }


  /* ---------- 0b. Íconos en la frase de la franja ----------
     La frase ya viene separada por "·" (p.bandaBeneficio): cada parte pasa a
     ser un renglón con un ícono naranja, elegido por palabras clave. El texto
     no cambia. (La misma lista está en recursos/iconos-banda.js del boceto.) */
  var ICONOS_BANDA = [
    [/fr[ií]o/i, '<path d="M12 2v20M4.9 6l14.2 12M19.1 6 4.9 18"/><path d="m9 3 3 2 3-2M9 21l3-2 3 2"/>'],
    [/recuper/i, '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'],
    [/hidrataci|electrol|isot[oó]n/i, '<path d="M12 2.7s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/>'],
    [/foco|mental|concentraci/i, '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'],
    [/bombeo/i, '<path d="M22 12h-4l-3 8L9 4l-3 8H2"/>'],
    [/energ|explosiv|cafe[ií]na|pre-entreno|intensidad/i, '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>'],
    [/fatiga|series|carnosina/i, '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>'],
    [/vegetal|arveja|calabaza|arroz/i, '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6"/>'],
    [/articul|condroit|hialur|col[aá]geno/i, '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'],
    [/vitamin|mineral|albion|multivit|omega|epa|dha|palmetto|ashwagandha/i, '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7z"/><path d="m8.5 8.5 7 7"/>'],
    [/estudiad|microniz|mesh|activos|concentrado/i, '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7 15h10"/>'],
    [/\d[\d.,]*\s?(g|mg)\b|porci|amino/i, '<path d="M12 3v18M5 7h14M5 7l-3 7a4 4 0 0 0 6 0zM19 7l-3 7a4 4 0 0 0 6 0z"/>'],
    [/suero|prote[ií]na|aislado|premium/i, '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 8 5-3 5 3-1.5-8"/>'],
    [/./, '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>']
  ];
  var TRAZO = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  var txtBanda = banda && banda.querySelector('.prod-banda__txt');
  /* Si el producto tiene los 4 diferenciales del catálogo (data-fichas.js) y
     sus íconos del catálogo (VITALICA_FOTOS_FICHA[id].iconos), la franja los
     muestra como en el catálogo: ícono en un cuadrado + título en etiqueta
     inclinada + texto. La frase queda arriba, chica. Textos sin tocar. */
  var dif = (typeof VITALICA_FICHAS_TECNICAS !== 'undefined' && VITALICA_FICHAS_TECNICAS[p.id] &&
             VITALICA_FICHAS_TECNICAS[p.id].diferenciales) || [];
  var icos = fotos.iconos || [];
  if (txtBanda && dif.length && icos.length) {
    txtBanda.outerHTML =
      '<div class="pbn-dif">' +
        /* Título propio del producto (fotos.bandaTitulo, texto de marketing);
           si no hay, va la frase de siempre en chico. */
        (fotos.bandaTitulo ? '<h2 class="pbn-dif__titular">' + esc(fotos.bandaTitulo) + '</h2>'
          : (p.bandaBeneficio ? '<p class="pbn-dif__frase">' + esc(p.bandaBeneficio) + '</p>' : '')) +
        '<ul class="pbn-dif__lista">' + dif.map(function (d, i) {
          return '<li class="pbn-dif__item">' +
                   '<span class="pbn-dif__icono">' + (icos[i] ? '<img src="' + esc(icos[i]) + '" alt="" loading="lazy">' : '') + '</span>' +
                   '<span class="pbn-dif__cuerpo">' +
                     '<span class="pbn-dif__titulo">' + esc(d.titulo) + '</span>' +
                     '<span class="pbn-dif__texto">' + esc(d.texto) + '</span>' +
                   '</span>' +
                 '</li>';
        }).join('') + '</ul>' +
      '</div>';
    banda.classList.add('pbn-banda--dif');
  } else if (txtBanda && p.bandaBeneficio) {
    var partes = String(p.bandaBeneficio).split('·').map(function (x) { return x.trim(); }).filter(Boolean);
    if (partes.length > 1) {
      txtBanda.outerHTML = '<ul class="pbn-banda__lista">' + partes.map(function (t) {
        var d = '';
        for (var i = 0; i < ICONOS_BANDA.length; i++) { if (ICONOS_BANDA[i][0].test(t)) { d = ICONOS_BANDA[i][1]; break; } }
        return '<li><svg class="pbn-banda__icono" viewBox="0 0 24 24" width="22" height="22" ' + TRAZO + '>' + d + '</svg><span>' + esc(t) + '</span></li>';
      }).join('') + '</ul>';
      banda.classList.add('pbn-banda--iconos');
    }
  }

  /* ---------- 1. Beneficios con foto ---------- */
  var grilla = mk.querySelector('.beneficios-grid');
  var secBenef = grilla ? grilla.closest('section') : null;
  if (secBenef && p.beneficios && p.beneficios.length) {
    var fb = fotos.beneficios || [];
    var tarjetas = p.beneficios.map(function (b, i) {
      return '<article class="pbn-tarjeta">' +
               foto(fb[i], b.titulo + ' · ' + p.nombre, 'pbn-tarjeta__foto') +
               '<h3>' + b.titulo + '</h3>' +
               '<p>' + b.texto + '</p>' +
             '</article>';
    });
    /* Tarjetas extra del producto (VITALICA_FOTOS_FICHA[id].extra): foto +
       título + texto aprobados por marketing. Con 4 tarjetas la grilla pasa
       a 4 columnas en computadora. */
    (fotos.extra || []).forEach(function (x) {
      if (!x || !x.src) return;
      tarjetas.push('<article class="pbn-tarjeta">' +
        foto(x.src, (x.titulo || '') + ' · ' + p.nombre, 'pbn-tarjeta__foto') +
        (x.titulo ? '<h3>' + x.titulo + '</h3>' : '') +
        (x.texto ? '<p>' + x.texto + '</p>' : '') +
      '</article>');
    });
    grilla.outerHTML = '<div class="pbn-tarjetas' + (tarjetas.length === 4 ? ' pbn-tarjetas--4' : '') + '">' + tarjetas.join('') + '</div>';
  }

  /* ---------- 1b. Franja "Para tu entrenamiento" ----------
     Fotos de situaciones reales (sin producto ni textos de beneficios), las
     mismas para todos los productos de una categoría. Con menos de 3 fotos
     no se muestra: una franja a medias se ve peor que no tenerla. */
  var entrenoHTML = '';
  // Un producto puede tener su propia franja (fotos.entreno); si no, la de su categoría
  var fe = fotos.entreno ||
           (typeof VITALICA_FOTOS_ENTRENO !== 'undefined' && VITALICA_FOTOS_ENTRENO[p.categoria]) || [];
  fe = fe.filter(function (f) { return f && f.src; });
  if (fe.length >= 3) {
    var cat = Datos.categoria ? Datos.categoria(p.categoria) : null;
    entrenoHTML =
      '<section class="seccion pbn pbn-entreno"><div class="contenedor">' +
        '<div class="encabezado-seccion"><p class="eyebrow">' + esc(cat ? cat.nombre : 'En acción') + '</p>' +
          '<h2>Para tu entrenamiento</h2></div>' +
        '<div class="pbn-entreno__fila">' +
          fe.slice(0, 3).map(function (f) {
            return '<figure class="pbn-entreno__foto">' +
                     '<img src="' + esc(f.src) + '" alt="' + esc(f.alt || '') + '" loading="lazy" decoding="async">' +
                   '</figure>';
          }).join('') +
        '</div>' +
      '</div></section>';
  }

  /* ---------- 2. Bloque "Cómo se toma" ---------- */
  var bloqueHTML = '';
  if (g.comoTomar) {
    var titulo = fotos.titulo || 'Cómo se toma';
    var pasos = (g.pasos && g.pasos.length)
      ? '<ol class="pbn-pasos">' + g.pasos.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>'
      : '';
    var esperar = (g.queEsperar && g.queEsperar.length)
      ? '<div class="pbn-esperar">' + g.queEsperar.map(function (e) {
          return '<div><strong>' + e.etapa + '</strong>' + e.texto + '</div>';
        }).join('') + '</div>'
      : '';
    bloqueHTML =
      '<section class="seccion pbn pbn-bloque"><div class="contenedor pbn-bloque__grilla">' +
        '<div class="pbn-bloque__texto">' +
          '<div class="encabezado-seccion"><p class="eyebrow">Cómo se toma</p>' +
            '<h2>' + titulo + '</h2></div>' +
          '<p class="pbn-bloque__dosis">' + g.comoTomar + '</p>' +
          pasos + esperar +
        '</div>' +
        foto(fotos.bloque, 'Cómo se toma ' + p.nombre, 'pbn-bloque__foto') +
      '</div></section>';
  }

  /* ---------- 3. Preguntas frecuentes en sección propia ---------- */
  var preguntasHTML = '';
  var acordeonFaq = null;
  document.querySelectorAll('details.acordeon').forEach(function (d) {
    var s = d.querySelector('.acordeon__cabecera span');
    if (s && s.textContent.trim() === 'Preguntas frecuentes') acordeonFaq = d;
  });
  if (acordeonFaq) {
    var cuerpo = acordeonFaq.querySelector('.acordeon__cuerpo');
    var items = [];
    var otros = [];

    // Las preguntas sueltas van primero
    cuerpo.querySelectorAll('details.faq-item').forEach(function (f) {
      var q = f.querySelector('summary');
      f.removeChild(q);
      items.push({ q: q.innerHTML, a: f.innerHTML });
      f.remove();
    });
    // "Lo que sí hace / lo que no"
    var sino = cuerpo.querySelector('.sino-grid');
    if (sino) {
      otros.push({ q: 'Lo que sí hace (y lo que no)', a: sino.outerHTML });
      sino.remove();
    }
    // Lo que quede: bloques con subtítulo (ej. "Gestión de expectativas")
    var actual = null;
    Array.prototype.slice.call(cuerpo.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && n.classList.contains('ficha-sub')) {
        var t = n.textContent.trim();
        actual = { q: t.charAt(0) + t.slice(1).toLowerCase(), a: '' };
        otros.push(actual);
      } else if (actual) {
        actual.a += n.nodeType === 1 ? n.outerHTML : n.textContent;
      }
    });
    items = items.concat(otros.filter(function (x) { return x.a.trim(); }));

    if (items.length) {
      var lista = items.map(function (it, i) {
        return '<details' + (i === 0 ? ' open' : '') + '><summary>' + it.q + '</summary>' +
               '<div class="pbn-resp">' + it.a + '</div></details>';
      }).join('');
      var wa = (typeof Vitalica !== 'undefined' && Vitalica.linkWhatsapp)
        ? Vitalica.linkWhatsapp('Hola Vitalica, tengo una consulta sobre ' + p.nombre + '.')
        : '#';
      preguntasHTML =
        '<section class="seccion seccion--suave pbn pbn-preguntas"><div class="contenedor pbn-preguntas__grilla">' +
          '<div class="pbn-preguntas__lado">' +
            '<div class="encabezado-seccion"><p class="eyebrow">Preguntas frecuentes</p>' +
              '<h2>Lo que más nos preguntan</h2></div>' +
            '<p>¿No encontrás lo que buscás? <a href="' + wa + '" target="_blank" rel="noopener">Escribinos por WhatsApp</a> y te asesoramos.</p>' +
          '</div>' +
          '<div class="pbn-lista">' + lista + '</div>' +
        '</div></section>';
      acordeonFaq.remove();
    }
  }

  /* ---------- Ubicación: después de beneficios, antes del cierre ---------- */
  var nuevo = entrenoHTML + bloqueHTML + preguntasHTML;
  if (!nuevo) return;
  var cierre = mk.querySelector('.banda-sinatajos');
  if (secBenef) secBenef.insertAdjacentHTML('afterend', nuevo);
  else if (cierre) cierre.insertAdjacentHTML('beforebegin', nuevo);
  else mk.insertAdjacentHTML('beforeend', nuevo);
})();
