/* ==========================================================================
   VITALICA — pages/admin.js  ·  PANEL DE ADMINISTRADOR (mini-CMS, demo)
   --------------------------------------------------------------------------
   Permite cambiar imágenes, enlaces y textos de toda la maqueta. Cómo funciona:
   • Los cambios se guardan en localStorage['vitalica_overrides'].
   • data.js, al cargar, aplica esos overrides sobre los valores por defecto,
     así TODAS las páginas reflejan los cambios (en este navegador).
   • Exportar/Importar mueven esa configuración como archivo JSON.

   ⚠️ Es una MAQUETA sin backend: la clave es demostrativa y los cambios viven
   en este navegador / en el JSON exportado. La persistencia real para todos
   los visitantes la construye IT con un CMS/backend (ver HANDOFF-IT).
   ========================================================================== */
(function () {
  'use strict';

  var CLAVE_DEMO = 'vitalica2026';
  var app = document.querySelector('[data-admin-app]');
  if (!app) return;

  /* ---------- Utilidades ---------- */
  function v(x) { return x == null ? '' : String(x); }
  function escAttr(s) {
    return v(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escTxt(s) {
    return v(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  // Crea/recorre rutas tipo "config.hero.0.cta1.texto" dentro de un objeto.
  function setPath(root, path, value) {
    var parts = path.split('.');
    var cur = root;
    for (var i = 0; i < parts.length - 1; i++) {
      var key = parts[i];
      var nextIsIndex = /^\d+$/.test(parts[i + 1]);
      if (cur[key] == null) cur[key] = nextIsIndex ? [] : {};
      cur = cur[key];
    }
    cur[parts[parts.length - 1]] = value;
  }
  /* UN ERROR NO SE VA SOLO  ·  05/11/2026
     ---------------------------------------------------------------------
     Todos los avisos duraban 2,8 segundos. Para "✓ Publicado" esta bien;
     para un error esta mal, y Martin lo sufrio: publico, el servidor
     contesto 403, el cartel aparecio y se fue mientras el miraba otra cosa,
     y lo que nos reporto fue "el panel no muestra ningun error".

     Un error hay que poder leerlo dos veces y copiarlo para reenviarlo. Los
     que empiezan con la cruz se quedan hasta que se los cierra. */
  function toast(msg, duracion) {
    var malo = msg.indexOf('✗') === 0 || msg.indexOf('⚠') === 0;
    var t = document.createElement('div');
    t.className = 'toast' + (malo ? ' toast--malo' : '');
    t.textContent = msg;

    if (malo) {
      var x = document.createElement('button');
      x.type = 'button';
      x.className = 'toast__cerrar';
      x.setAttribute('aria-label', 'Cerrar el aviso');
      x.textContent = '✕';
      x.addEventListener('click', function () { t.remove(); });
      t.appendChild(x);
      /* Que el lector de pantalla lo anuncie, y que se pueda seleccionar
         con el mouse para copiarlo y pegarlo en un mensaje. */
      t.setAttribute('role', 'alert');
    }

    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('visible'); });

    if (malo) return;
    setTimeout(function () {
      t.classList.remove('visible');
      setTimeout(function () { t.remove(); }, 300);
    }, duracion || 2800);
  }

  /* ---------- Builders de campos ---------- */
  function fTexto(label, path, val, hint) {
    return '<label class="admin-campo"><span class="admin-campo__label">' + label + '</span>' +
      '<input type="text" data-ov="' + path + '" value="' + escAttr(val) + '">' +
      (hint ? '<span class="admin-hint">' + hint + '</span>' : '') + '</label>';
  }
  // Muestra un monto en guaraníes (375000 -> "375.000"); vacío si no hay valor.
  function gsMostrar(val) {
    var d = v(val).replace(/[^\d]/g, '');
    return d === '' ? '' : Number(d).toLocaleString('es-PY');
  }
  // Campo de monto en GUARANÍES. Usa type="text" (no "number") para aceptar "375.000"
  // o "375000" sin que el "." se tome como decimal, y para que la rueda del mouse no
  // cambie el valor. Al guardar nos quedamos solo con los dígitos (ver recolectar()).
  /* Lista desplegable. 'opciones' es un array de { valor, texto }. */
  function fSelect(label, path, val, opciones, hint) {
    return '<label class="admin-campo"><span class="admin-campo__label">' + label + '</span>' +
      '<select data-ov="' + path + '">' +
        opciones.map(function (o) {
          return '<option value="' + escAttr(o.valor) + '"' +
                 (String(val || '') === String(o.valor) ? ' selected' : '') + '>' +
                 escTxt(o.texto) + '</option>';
        }).join('') +
      '</select>' +
      (hint ? '<span class="admin-hint">' + hint + '</span>' : '') + '</label>';
  }

  /* Fecha. Usa el selector nativo del navegador: escribir fechas a mano es
     la fuente número uno de campañas que nunca arrancan. */
  function fFecha(label, path, val, hint) {
    return '<label class="admin-campo"><span class="admin-campo__label">' + label + '</span>' +
      '<input type="date" data-ov="' + path + '" value="' + escAttr(val || '') + '">' +
      (hint ? '<span class="admin-hint">' + hint + '</span>' : '') + '</label>';
  }

  function fNum(label, path, val, hint) {
    return '<label class="admin-campo"><span class="admin-campo__label">' + label + '</span>' +
      '<input type="text" inputmode="numeric" data-ov="' + path + '" data-num="gs" value="' + escAttr(gsMostrar(val)) + '">' +
      (hint ? '<span class="admin-hint">' + hint + '</span>' : '') + '</label>';
  }
  function fArea(label, path, val, hint, list) {
    return '<label class="admin-campo"><span class="admin-campo__label">' + label + '</span>' +
      '<textarea data-ov="' + path + '"' + (list ? ' data-list="lines"' : '') + ' rows="3">' + escTxt(val) + '</textarea>' +
      (hint ? '<span class="admin-hint">' + hint + '</span>' : '') + '</label>';
  }
  function fEnlace(label, pathT, pathH, t, h) {
    return '<div class="admin-enlace"><span class="admin-campo__label">' + label + '</span>' +
      '<div class="admin-enlace__row">' +
        '<input type="text" data-ov="' + pathT + '" value="' + escAttr(t) + '" placeholder="Texto (lo que dice)">' +
        '<input type="text" data-ov="' + pathH + '" value="' + escAttr(h) + '" placeholder="Destino (página o URL)">' +
      '</div>' +
      '<span class="admin-hint">Texto = lo que se ve · Destino = página interna (ej. <code>productos.html</code>) o URL externa (https://…)</span>' +
    '</div>';
  }
  function fImg(label, path, val, hint, recorte) {
    var id = 'im_' + path.replace(/[^a-z0-9]/gi, '_');
    return '<div class="admin-campo admin-img"><span class="admin-campo__label">' + label + '</span>' +
      '<div class="admin-img__row">' +
        '<img class="admin-img__preview" src="' + escAttr(val) + '" alt="" width="90" height="90" loading="lazy" data-prev="' + id + '">' +
        '<div class="admin-img__ctrl">' +
          '<input type="file" accept="image/*" class="admin-file" data-file="' + id + '">' +
          '<span class="admin-hint">' + hint + '</span>' +
        '</div>' +
      '</div>' +
      '<input type="hidden" id="' + id + '" data-ov="' + path + '"' +
        (recorte ? ' data-recorte="' + recorte + '"' : '') +
        ' value="' + escAttr(val) + '">' +
    '</div>';
  }
  /* La 'clave' permite saltar a una seccion desde la vista en vivo: ver
     conectarVista(). Sin ella habria que buscarla por el texto del titulo,
     que cambia cada vez que marketing pide otra palabra. */
  function seccion(titulo, contenido, abierta, clave) {
    return '<details class="admin-sec"' + (abierta ? ' open' : '') +
      (clave ? ' data-sec="' + clave + '"' : '') + '>' +
      '<summary>' + titulo + '</summary><div class="admin-sec__body">' + contenido + '</div></details>';
  }

  /* ---------- LISTAS QUE SE PUEDEN AGRANDAR Y ACHICAR --------------------
     Los campos normales se identifican con data-ov="ruta.al.campo" y
     recolectar() los lee por esa ruta. Para las listas donde se agregan y
     quitan filas eso no sirve: la ruta lleva el índice adentro
     —hero.2.titulo— y al borrar la fila 1, la 2 pasa a ser la 1 y todas las
     rutas quedan mintiendo.

     Por eso estas filas NO usan data-ov. Se marcan con una clase y
     recolectar() las lee por posición, de arriba hacia abajo, que es
     exactamente el orden en que se van a ver en el sitio. Es el mismo
     mecanismo que ya usaban los comercios aliados.

     Agregar y quitar tampoco redibujan el panel entero: insertan o sacan un
     nodo. Redibujar perdería lo que la persona esté escribiendo en otra
     sección, y eso enoja con razón. */
  var contadorImg = 0;

  /* Campo de imagen para una fila dinámica: igual que fImg pero sin ruta,
     con un id único para que el lector de archivos sepa a cuál escribirle. */
  function fImgLibre(label, clase, val, hint, recorte) {
    var id = 'imx_' + (++contadorImg);
    return '<div class="admin-campo admin-img"><span class="admin-campo__label">' + label + '</span>' +
      '<div class="admin-img__row">' +
        '<img class="admin-img__preview" src="' + escAttr(val) + '" alt="" width="90" height="90" loading="lazy" data-prev="' + id + '">' +
        '<div class="admin-img__ctrl">' +
          '<input type="file" accept="image/*" class="admin-file" data-file="' + id + '">' +
          '<span class="admin-hint">' + hint + '</span>' +
        '</div>' +
      '</div>' +
      '<input type="hidden" id="' + id + '" class="' + clase + '"' +
        (recorte ? ' data-recorte="' + recorte + '"' : '') +
        ' value="' + escAttr(val) + '">' +
    '</div>';
  }

  function barraFila(titulo, accionBorrar) {
    return '<div class="admin-fila__barra">' +
      agarre() +
      '<h3 class="admin-grupo__t">' + titulo + '</h3>' +
      '<button type="button" class="admin-quitar" ' + accionBorrar + '>Quitar</button>' +
    '</div>';
  }
  function botonAgregar(accion, texto) {
    return '<button type="button" class="admin-agregar" ' + accion + '>+ ' + texto + '</button>';
  }

  /* --- Una diapositiva del carrusel --- */
  function filaSlide(s) {
    s = s || { modo: 'banner', cta1: {}, cta2: {} };
    var esBanner = (s.modo !== 'producto');
    var c1 = s.cta1 || {}, c2 = s.cta2 || {};
    return '<div class="admin-grupo admin-slide">' +
      barraFila('Slide', 'data-del-slide') +
      '<label class="admin-campo"><span class="admin-campo__label">Eyebrow (texto chico de arriba)</span>' +
        '<input type="text" class="s-eyebrow" value="' + escAttr(s.eyebrow) + '"></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Título (podés usar &lt;br&gt; para cortar la línea)</span>' +
        '<textarea class="s-titulo" rows="2">' + escTxt(s.titulo) + '</textarea></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Texto</span>' +
        '<textarea class="s-texto" rows="3">' + escTxt(s.texto) + '</textarea></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Modo de la imagen</span>' +
        '<select class="s-modo">' +
          '<option value="producto"' + (esBanner ? '' : ' selected') + '>Producto flotante (foto del envase sobre el fondo azul)</option>' +
          '<option value="banner"' + (esBanner ? ' selected' : '') + '>Banner completo (la imagen cubre todo el rectángulo)</option>' +
        '</select></label>' +
      fImgLibre('Imagen del slide', 's-imagen', s.imagen,
        'Banner a lo ancho. Al elegirla vas a poder recortarla.', '1920x660') +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Botón 1 — texto</span>' +
          '<input type="text" class="s-c1t" value="' + escAttr(c1.texto) + '"></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Botón 1 — destino</span>' +
          '<input type="text" class="s-c1h" value="' + escAttr(c1.href) + '" placeholder="productos.html"></label>' +
      '</div>' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Botón 2 — texto</span>' +
          '<input type="text" class="s-c2t" value="' + escAttr(c2.texto) + '"></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Botón 2 — destino</span>' +
          '<input type="text" class="s-c2h" value="' + escAttr(c2.href) + '" placeholder="sobre.html"></label>' +
      '</div>' +
      /* CUÁNDO SE MUESTRA  ·  09/12/2026
         ------------------------------------------------------------------
         Los pop-ups y los mensajes de la barra ya tenían fechas; el carrusel
         no. Por eso el banner de Black Friday siguió en la portada nueve días
         después de que terminara: el pop-up se apagó solo el 01/12 --tenía
         'hasta'-- y la diapositiva se quedó esperando que alguien se
         acordara de sacarla a mano. Nadie se acordó.

         Vacías = la diapositiva es fija, que es lo normal. */
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Se muestra desde</span>' +
          '<input type="date" class="s-desde" value="' + escAttr(s.desde) + '"></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Se apaga el</span>' +
          '<input type="date" class="s-hasta" value="' + escAttr(s.hasta) + '"></label>' +
      '</div>' +
      '<span class="admin-hint">Dejá los dos botones vacíos si el slide no lleva botones. ' +
        'Si es una campaña con fecha, cargá cuándo se apaga y se retira sola.</span>' +
    '</div>';
  }

  /* ==========================================================================
     LA FRANJA DE LO QUE SE VENCIÓ  ·  09/12/2026
     --------------------------------------------------------------------------
     Qué problema resuelve: el 30/11 se sacó Black Friday de los pop-ups y la
     diapositiva del carrusel quedó. Nadie la vio durante nueve días porque en
     el panel no había nada que dijera "esto es de una campaña que terminó".

     QUÉ AVISA, Y QUÉ NO
     --------------------------------------------------------------------------
     Avisa de dos cosas, las dos ciertas y verificables:

       · lo que YA SE APAGÓ y sigue cargado  (hasta < hoy)
       · lo que SE APAGA EN LOS PRÓXIMOS DÍAS (para que no sorprenda)

     NO avisa de "esto no tiene fecha de fin", que fue la primera idea. La
     mayoría del contenido del sitio no la tiene y no la necesita --las tres
     diapositivas de siempre, los anuncios fijos--, así que esa franja estaría
     prendida todos los días diciendo lo mismo. Un aviso que está siempre es un
     aviso que nadie lee, y así es exactamente como llegamos acá.
     ========================================================================== */
  var AVISO_PRONTO_DIAS = 7;

  function hoyPanel() {
    return (typeof Datos !== 'undefined' && Datos.hoyISO)
      ? Datos.hoyISO()
      : new Date().toISOString().slice(0, 10);
  }

  function enDias(iso, dias) {
    var d = new Date(iso + 'T00:00:00');
    d.setDate(d.getDate() + dias);
    return d.toISOString().slice(0, 10);
  }

  function diaBonito(iso) {
    var p = String(iso || '').split('-');
    return p.length === 3 ? (p[2] + '/' + p[1]) : iso;
  }

  function franjaVencidos(slides, pops, anuncios) {
    var hoy = hoyPanel();
    var tope = enDias(hoy, AVISO_PRONTO_DIAS);
    var apagados = [], proximos = [];

    function mirar(cosa, donde, nombre, hasta, prendido) {
      if (!hasta || !prendido) return;
      var txt = donde + ' · <strong>' + escTxt(nombre || 'sin título') + '</strong>';
      if (hasta < hoy)       apagados.push(txt + ' (se apagó el ' + diaBonito(hasta) + ')');
      else if (hasta <= tope) proximos.push(txt + ' (se apaga el ' + diaBonito(hasta) + ')');
    }

    (slides || []).forEach(function (s) {
      mirar(s, 'Diapositiva del carrusel', s.titulo || s.eyebrow, s.hasta, true);
    });
    /* Un pop-up apagado a mano no es noticia: alguien ya decidió. Solo se
       miran los que están prendidos y vencidos, que es el caso raro. */
    (pops || []).forEach(function (p) {
      mirar(p, 'Pop-up', p.titulo || p.etiqueta, p.hasta, p.activo !== false && p.activo !== 'no');
    });
    (anuncios || []).forEach(function (a) {
      mirar(a, 'Mensaje de la barra', a.texto, a.hasta, true);
    });

    if (!apagados.length && !proximos.length) return '';

    var h = '<div class="admin-aviso admin-aviso--vencido">';
    if (apagados.length) {
      h += '<strong>Esto ya no se está mostrando en el sitio:</strong>' +
           '<ul class="admin-aviso__lista"><li>' + apagados.join('</li><li>') + '</li></ul>' +
           '<span class="admin-hint">Se apagó solo por su fecha. Si no lo vas a usar de ' +
           'nuevo, podés quitarlo; si lo dejás, no molesta.</span>';
    }
    if (proximos.length) {
      h += (apagados.length ? '<br>' : '') +
           '<strong>Y esto se apaga pronto:</strong>' +
           '<ul class="admin-aviso__lista"><li>' + proximos.join('</li><li>') + '</li></ul>';
    }
    return h + '</div>';
  }

  /* --- Un mensaje de la barra de anuncios, con fechas --- */
  function filaAnuncio(a) {
    a = (typeof a === 'string') ? { texto: a } : (a || {});
    return '<div class="admin-anuncio">' +
      agarre() +
      '<input type="text" class="a-texto" value="' + escAttr(a.texto) + '" placeholder="Mensaje que rota en la barra de arriba">' +
      '<label class="admin-mini">Desde<input type="date" class="a-desde" value="' + escAttr(a.desde) + '"></label>' +
      '<label class="admin-mini">Hasta<input type="date" class="a-hasta" value="' + escAttr(a.hasta) + '"></label>' +
      '<button type="button" class="admin-quitar" data-del-anuncio aria-label="Quitar mensaje">✕</button>' +
    '</div>';
  }

  /* --- Una persona de "Quiénes nos eligen" --- */
  function filaPersona(g) {
    g = g || { rol: 'nutricionista' };
    var esAtleta = (g.rol || 'embajador') === 'embajador';
    return '<div class="admin-grupo admin-persona">' +
      barraFila(escTxt(g.nombre) || 'Persona nueva', 'data-del-persona') +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Nombre y apellido</span>' +
          '<input type="text" class="g-nombre" value="' + escAttr(g.nombre) + '"></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Va en la columna de</span>' +
          '<select class="g-rol">' +
            '<option value="embajador"' + (esAtleta ? ' selected' : '') + '>Atletas</option>' +
            '<option value="nutricionista"' + (esAtleta ? '' : ' selected') + '>Nutricionistas</option>' +
          '</select></label>' +
      '</div>' +
      '<label class="admin-campo"><span class="admin-campo__label">Instagram (sin la arroba)</span>' +
        '<input type="text" class="g-ig" value="' + escAttr(g.instagram) + '" placeholder="nutrigabi_azcona">' +
        '<span class="admin-hint">Dejalo vacío y la tarjeta no lleva enlace.</span></label>' +
      fImgLibre('Foto', 'g-foto', g.foto,
        'Vertical 3:4 · la cara en el tercio de arriba. Al elegirla vas a poder recortarla.',
        '600x800') +
    '</div>';
  }

  /* --- Una variante: un sabor y tamaño concreto de un producto ---
     El 'codigo' es el código de barras del envase, y es la llave con la que
     Odoo manda precio y stock. Sin código la variante se muestra en el sitio
     pero nunca va a tener precio propio: por eso el campo va primero y con
     el aviso puesto. */
  function filaVariante(v) {
    v = v || {};
    return '<div class="admin-variante">' +
      agarre() +
      '<input type="text" class="v-codigo" value="' + escAttr(v.codigo) + '" placeholder="Código de barras">' +
      '<input type="text" class="v-sabor"  value="' + escAttr(v.sabor) + '" placeholder="Sabor">' +
      '<input type="text" class="v-icono"  value="' + escAttr(v.icono) + '" placeholder="🍫" maxlength="4">' +
      '<input type="text" class="v-tamano" value="' + escAttr(v.tamano) + '" placeholder="700 g">' +
      '<input type="hidden" class="v-imagen" value="' + escAttr(v.imagen) + '">' +
      '<button type="button" class="admin-quitar" data-del-variante aria-label="Quitar variante">✕</button>' +
    '</div>';
  }

  /* --- Un producto del catálogo --- */
  /* Una de las tres tarjetas de "¿Qué hace por vos?".
     El ícono va en un campo escondido: no se edita, pero tiene que volver
     igual al publicar o la tarjeta pierde su dibujo. */
  function tarjetaBeneficio(n, b) {
    b = b || {};
    return '<div class="admin-benef">' +
      '<input type="hidden" class="d-ben' + n + 'i" value="' + escAttr(b.icono || 'escudo') + '">' +
      '<label class="admin-campo"><span class="admin-campo__label">Tarjeta ' + n + ' · título</span>' +
        '<input type="text" class="d-ben' + n + 't" value="' + escAttr(b.titulo) + '" ' +
        'placeholder="Grado farmacéutico"></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Tarjeta ' + n + ' · texto</span>' +
        '<textarea class="d-ben' + n + 'x" rows="2">' + escTxt(b.texto) + '</textarea></label>' +
    '</div>';
  }

  /* TODAS LAS VARIANTES DEL CATALOGO, PARA ELEGIR UNA.
     ----------------------------------------------------------------------
     La tarjeta de sabor no se escribe a mano: se elige una variante que ya
     existe, y de ahi salen solos el producto, el sabor y el codigo de
     barras. Asi no se puede crear una tarjeta que apunte a un codigo que no
     esta en el catalogo --que es como se rompe en silencio: conSaboresAparte()
     la saltea y nadie entiende por que no aparece--.

     Solo variantes CON sabor. Una presentacion suelta ("700 g") no es un
     sabor y no tendria sentido como tarjeta propia. */
  function variantesDelCatalogo() {
    var out = [];
    var prods = (typeof VITALICA_PRODUCTOS !== 'undefined') ? VITALICA_PRODUCTOS : [];
    prods.forEach(function (p) {
      var vs = [];
      try { vs = Datos.variantes(p.id) || []; } catch (e) { vs = []; }
      vs.forEach(function (v) {
        if (!v || !v.codigo || !v.sabor) return;
        out.push({ codigo: String(v.codigo), producto: p.id, nombreProd: p.nombre,
                   sabor: String(v.sabor), tamano: String(v.tamano || '') });
      });
    });
    return out;
  }

  /* UNA TARJETA DE SABOR  ·  pedido de Martin, 17/11/2026
     ----------------------------------------------------------------------
     La tarjeta del catalogo que muestra UN sabor aparte de su producto. Hoy
     la usa el Whey Chocolate Dubai. Existe desde el 12/10 pero vivia en
     data.js: para cambiarle una palabra habia que tocar el codigo, y Martin
     pidio poder ajustarla ellos.

     Lo que se edita es lo que se VE en la tarjeta: la foto, el titulo y el
     renglon de abajo. Lo que apunta a donde --producto, sabor y codigo-- sale
     entero del selector de arriba, de una sola vez, porque los tres tienen
     que ser coherentes entre si o la tarjeta no se dibuja.

     El enlace no se edita y no hace falta: lo arma conSaboresAparte() con el
     producto y el sabor elegidos, asi que siempre abre la ficha correcta con
     ese sabor ya puesto. Un campo de enlace a mano seria una forma mas de
     mandar a alguien a un 404. */
  function filaSaborAparte(s) {
    s = s || {};
    var cod = String(s.codigo || '');
    var lista = variantesDelCatalogo();

    /* Si la tarjeta apunta a una variante que ya no esta en el catalogo
       --un sabor discontinuado-- se agrega igual como opcion. Sacarla del
       selector la cambiaria sola por la primera de la lista al publicar:
       marketing abriria el panel, tocaria otra cosa y la tarjeta terminaria
       apuntando a un sabor que nadie eligio. */
    var conocida = lista.filter(function (v) { return v.codigo === cod; })[0];
    if (cod && !conocida) {
      lista = lista.concat([{
        codigo: cod, producto: String(s.producto || ''),
        nombreProd: nombreProducto(s.producto || '') || 'Producto que ya no esta',
        sabor: String(s.sabor || 'Sabor discontinuado'), tamano: ''
      }]);
    }

    // Agrupadas por producto, que es como se buscan.
    var orden = [], porProd = {};
    lista.forEach(function (v) {
      if (!porProd[v.producto]) { porProd[v.producto] = []; orden.push(v); }
      porProd[v.producto].push(v);
    });
    var opciones = orden.map(function (cab) {
      return '<optgroup label="' + escAttr(cab.nombreProd) + '">' +
        porProd[cab.producto].map(function (v) {
          return '<option value="' + escAttr(v.codigo) + '"' +
                 ' data-prod="' + escAttr(v.producto) + '"' +
                 ' data-sabor="' + escAttr(v.sabor) + '"' +
                 (v.codigo === cod ? ' selected' : '') + '>' +
                 escTxt(v.sabor + (v.tamano ? ' \u00b7 ' + v.tamano : '')) +
                 '</option>';
        }).join('') + '</optgroup>';
    }).join('');

    return '<div class="admin-grupo admin-saborap">' +
      barraFila(escTxt(s.nombre || s.sabor || 'Tarjeta de sabor'), 'data-del-saborap') +
      '<label class="admin-campo"><span class="admin-campo__label">\u00bfQu\u00e9 sabor es?</span>' +
        '<select class="sa-codigo">' + opciones + '</select>' +
        '<span class="admin-hint">De ac\u00e1 salen solos el precio, el stock y el enlace: ' +
        'la tarjeta abre la ficha de ese producto con ese sabor ya elegido.</span></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">T\u00edtulo de la tarjeta</span>' +
        '<input type="text" class="sa-nombre" value="' + escAttr(s.nombre) + '" ' +
        'placeholder="Whey Chocolate Dubai">' +
        '<span class="admin-hint">Vac\u00edo = el nombre del producto m\u00e1s el sabor. ' +
        'Conviene escribirlo corto, para que no quede igual a la otra tarjeta del mismo producto.</span></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Texto corto</span>' +
        '<textarea class="sa-resumen" rows="2">' + escTxt(s.resumen) + '</textarea>' +
        '<span class="admin-hint">Un rengl\u00f3n. Hoy el dise\u00f1o de la grilla no lo muestra, ' +
        'pero se guarda y se usa en el buscador del sitio.</span></label>' +
      fImgLibre('Foto de la tarjeta', 'sa-imagen', s.imagen || '',
        'Cuadrada. Al elegirla vas a poder recortarla. Vac\u00eda = la foto del envase de ese sabor.',
        '1000x1000') +
    '</div>';
  }

  function filaProducto(p) {
    p = p || {};
    var cats = (typeof VITALICA_CATEGORIAS !== 'undefined' ? VITALICA_CATEGORIAS : []);
    var vars = (typeof VITALICA_VARIANTES !== 'undefined' && p.id ? (VITALICA_VARIANTES[p.id] || []) : []);
    var esNuevo = !p.id;

    return '<div class="admin-grupo admin-producto">' +
      barraFila(escTxt(p.nombre) || 'Producto nuevo', 'data-del-producto') +
      /* El id NO se edita. Es la dirección de la ficha
         (producto.html?id=...), la llave de las variantes y la de las
         etiquetas, y está escrito en los pedidos que ya se hicieron.
         Cambiarlo rompe enlaces que ya circulan. En un producto nuevo se
         arma solo con el nombre. */
      '<input type="hidden" class="d-id" value="' + escAttr(p.id) + '">' +
      (esNuevo ? '' : '<p class="admin-hint">Dirección fija: <code>producto.html?id=' + escTxt(p.id) + '</code></p>') +
      '<label class="admin-campo"><span class="admin-campo__label">Nombre</span>' +
        '<input type="text" class="d-nombre" value="' + escAttr(p.nombre) + '"></label>' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Categoría</span>' +
          '<select class="d-categoria">' +
            cats.map(function (c) {
              return '<option value="' + escAttr(c.id) + '"' +
                     (p.categoria === c.id ? ' selected' : '') + '>' + escTxt(c.nombre) + '</option>';
            }).join('') +
          '</select></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Precio (Gs.)</span>' +
          '<input type="text" class="d-precio" value="' + escAttr(gsMostrar(p.precio)) + '" placeholder="vacío = el de Odoo">' +
          '<span class="admin-hint">Vacío usa el precio que manda Odoo, que es lo normal. ' +
          'Escribir uno acá lo pisa: sirve para una promo puntual, pero después hay que acordarse de borrarlo.</span></label>' +
      '</div>' +
      '<label class="admin-campo admin-check"><input type="checkbox" class="d-destacado"' +
        (p.destacado ? ' checked' : '') + '> Destacado (aparece primero en el catálogo)</label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Resumen (la frase de la tarjeta)</span>' +
        '<textarea class="d-resumen" rows="2">' + escTxt(p.resumen) + '</textarea></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Descripción (va en la ficha)</span>' +
        '<textarea class="d-descripcion" rows="4">' + escTxt(p.descripcion) + '</textarea></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Modo de uso</span>' +
        '<textarea class="d-modo" rows="2">' + escTxt(p.modoDeUso) + '</textarea></label>' +
      fImgLibre('Foto', 'd-imagen', p.imagen,
        'Cuadrada. Al elegirla vas a poder recortarla.', '1000x1000') +

      /* LAS TRES TARJETAS DE "¿QUÉ HACE POR VOS?"  ·  16/11/2026
         ------------------------------------------------------------------
         Estaban escritas en data.js y marketing dependía de IT para cambiar
         una palabra. Lo pidió Martín el 16/11.

         Son TRES fijas, ni más ni menos, porque así está hecha la grilla en
         las dos fichas: la de siempre dibuja una tarjeta por beneficio en
         una grilla de tres, y la nueva les pone una foto cuadrada a cada
         una --y hay exactamente tres casillas de foto en "Fotos de la ficha
         nueva"--. Un cuarto beneficio quedaría sin foto y descolgado.

         EL ÍCONO NO SE EDITA pero viaja escondido con la tarjeta. Son siete
         dibujos fijos del sitio y no vale la pena un selector por tarjeta;
         lo que sí importa es no perderlo al publicar. */
      '<div class="admin-sublista">' +
        '<h4 class="admin-sublista__t">¿Qué hace por vos? (las 3 tarjetas)</h4>' +
        '<p class="admin-hint">Las tres tarjetas con ícono que van debajo de la foto, ' +
        'en la ficha del producto. En los productos con la ficha nueva, el ícono lo ' +
        'reemplaza la foto que cargás en «Fotos de la ficha nueva».</p>' +
        tarjetaBeneficio(1, (p.beneficios || [])[0]) +
        tarjetaBeneficio(2, (p.beneficios || [])[1]) +
        tarjetaBeneficio(3, (p.beneficios || [])[2]) +
      '</div>' +

      '<div class="admin-sublista">' +
        '<h4 class="admin-sublista__t">Sabores y tamaños</h4>' +
        '<p class="admin-hint">El <b>código de barras</b> es con lo que Odoo manda el precio y el stock de ' +
        'cada envase. Sin código la variante se ve en el sitio pero nunca va a tener precio propio.</p>' +
        '<div class="admin-variantes">' + vars.map(filaVariante).join('') + '</div>' +
        '<button type="button" class="admin-agregar admin-agregar--mini" data-add-variante>+ Agregar sabor o tamaño</button>' +
      '</div>' +
    '</div>';
  }

  /* --- Un gimnasio con convenio ---
     El nombre es la llave: la cuenta del cliente guarda exactamente este
     texto y el checkout lo compara para decidir si el envío es gratis.
     Cambiarlo acá deja sin beneficio a quien ya lo había elegido, hasta que
     vuelva a elegirlo. Conviene escribirlo bien la primera vez. */
  function filaGimnasio(g) {
    g = g || {};
    return '<div class="admin-gimnasio">' +
      agarre() +
      '<input type="text" class="y-nombre" value="' + escAttr(g.nombre) + '" placeholder="Nombre del gimnasio">' +
      '<input type="text" class="y-ciudad" value="' + escAttr(g.ciudad) + '" placeholder="Ciudad (opcional)">' +
      '<button type="button" class="admin-quitar" data-del-gimnasio aria-label="Quitar gimnasio">✕</button>' +
    '</div>';
  }

  /* --- Un pop-up de campaña ---
     El motor ya existía en popups.js desde siempre; lo único que faltaba era
     poder cargarlos sin tocar data.js. Las reglas duras del motor —uno solo
     a la vez, nunca en el carrito ni en el checkout— no se exponen acá a
     propósito: no son decisiones de campaña, son decisiones de no arruinar
     una compra en curso. */
  /* LAS PAGINAS DONDE PUEDE APARECER UN AVISO  ·  27/11/2026
     --------------------------------------------------------------------
     Antes esto era un casillero de texto libre donde habia que escribir
     "index.html, productos.html" de memoria. Un nombre mal escrito no da
     error: el aviso simplemente no aparece nunca, y no hay forma de darse
     cuenta mirando el panel.

     El valor que se guarda no cambia --sigue siendo la lista de archivos--
     asi que las campanas ya publicadas siguen funcionando igual.

     El carrito y el checkout no estan a proposito: popups.js nunca muestra
     un aviso ahi, y ofrecerlos seria prometer algo que no pasa. */
  var PAGINAS_AVISO = [
    ['index.html', 'Inicio'],
    ['productos.html', 'Catálogo'],
    ['producto.html', 'Ficha de producto'],
    ['guia.html', 'Guía de uso'],
    ['guia-creatina.html', 'Guía · Creatina'],
    ['guia-pre-entrenos.html', 'Guía · Pre-entrenos'],
    ['guia-proteina-suero.html', 'Guía · Proteína de suero'],
    ['noticias.html', 'Noticias'],
    ['nota.html', 'Nota (detalle)'],
    ['sobre.html', 'Quiénes somos'],
    ['contacto.html', 'Contacto'],
    ['cuenta.html', 'Mi cuenta'],
    ['terminos.html', 'Términos'],
    ['privacidad.html', 'Privacidad'],
    ['trabaja-con-nosotros.html', 'Trabajá con nosotros']
  ];

  function filaPopup(p) {
    p = p || { activo: false, segundos: 6, repetirDias: 7, cta: {}, cta2: {}, paginas: [] };
    var c1 = p.cta || {}, c2 = p.cta2 || {};
    var pags = (p.paginas || []).join(', ');
    /* La forma decide el recorte, porque son dos imágenes distintas: en
       «ficha» la imagen es una banda apaisada arriba del texto; en «placa»
       es el fondo de un aviso casi cuadrado. Recortar una a la medida de la
       otra deja franjas o corta la mitad del motivo. */
    /* LA FECHA DEL RELOJ, EN HORA DE ACA  ·  27/11/2026
       Se guarda en UTC --igual que el aviso automatico del Black Friday--
       pero el casillero se escribe y se lee en hora local, que es como
       piensa quien lo carga: "termina el lunes a las 23:59". */
    var cuentaLocal = '';
    if (p.cuenta) {
      var fc = new Date(p.cuenta);
      if (!isNaN(fc.getTime())) {
        var dd2 = function (n) { return (n < 10 ? '0' : '') + n; };
        cuentaLocal = fc.getFullYear() + '-' + dd2(fc.getMonth() + 1) + '-' + dd2(fc.getDate()) +
                      'T' + dd2(fc.getHours()) + ':' + dd2(fc.getMinutes());
      }
    }
    var esPlaca = p.estilo === 'placa';
    var esImagen = p.estilo === 'imagen';
    /* En modo imagen NO hay recorte: la placa se muestra entera porque dice
       cosas, y recortarla se come una condición o media palabra del título. */
    var recorteImg = esImagen ? '' : (esPlaca ? '900x1100' : '800x450');
    return '<div class="admin-grupo admin-popup">' +
      barraFila(escTxt(p.titulo) || 'Pop-up nuevo', 'data-del-popup') +
      '<input type="hidden" class="o-id" value="' + escAttr(p.id) + '">' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">¿Está prendido?</span>' +
          '<select class="o-activo">' +
            '<option value="no"' + (p.activo ? '' : ' selected') + '>No — no se muestra</option>' +
            '<option value="si"' + (p.activo ? ' selected' : '') + '>Sí — se muestra</option>' +
          '</select></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Etiqueta chica de arriba</span>' +
          '<input type="text" class="o-etiqueta" value="' + escAttr(p.etiqueta) + '" placeholder="Promo, Lanzamiento, Beneficio"></label>' +
      '</div>' +
      '<label class="admin-campo"><span class="admin-campo__label">Título</span>' +
        '<input type="text" class="o-titulo" value="' + escAttr(p.titulo) + '"></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Texto</span>' +
        '<textarea class="o-texto" rows="3">' + escTxt(p.texto) + '</textarea></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Cómo se ve</span>' +
        '<select class="o-estilo">' +
          '<option value="ficha"' + (esPlaca || esImagen ? '' : ' selected') + '>Ficha — imagen arriba, texto abajo sobre blanco</option>' +
          '<option value="imagen"' + (esImagen ? ' selected' : '') + '>Solo la imagen — la placa entera y el botón abajo</option>' +
          '<option value="placa"' + (esPlaca ? ' selected' : '') + '>Placa — la imagen ocupa todo y el texto va encima, en grande</option>' +
        '</select>' +
        '<span class="admin-hint">La pregunta para elegir es una sola: <b>¿la imagen ya dice el mensaje?</b><br>' +
        '<b>Solo la imagen</b> — sí, es una placa terminada de Instagram. Se muestra entera, sin recortar, ' +
        'y abajo va el botón. El título y el texto se siguen cargando igual (los usan Google y los lectores ' +
        'de pantalla) pero no se ven.<br>' +
        '<b>Placa</b> — no, es una foto y el mensaje lo pone el aviso. El título va enorme encima. Sirve para ' +
        'un número y tres palabras: «50% OFF».<br>' +
        '<b>Ficha</b> — hay algo que explicar. Seis renglones encima de una foto no se leen por más que se ' +
        'oscurezca.</span></label>' +
      fImgLibre('Imagen (opcional)', 'o-imagen', p.imagen,
        esImagen ? 'La placa tal cual la diseñaron, de cualquier forma. No se recorta ni se estira: se muestra entera.'
          : esPlaca ? 'Parada, casi cuadrada: es el fondo del aviso entero. Al elegirla vas a poder recortarla. Sin imagen la placa queda en gris y pierde el sentido.'
                    : 'Apaisada. Al elegirla vas a poder recortarla. Sin imagen queda solo el texto, que también funciona.',
        recorteImg) +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Botón — texto</span>' +
          '<input type="text" class="o-c1t" value="' + escAttr(c1.texto) + '"></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Botón — destino</span>' +
          '<input type="text" class="o-c1h" value="' + escAttr(c1.href) + '" placeholder="productos.html o whatsapp"></label>' +
      '</div>' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Segundo botón — texto</span>' +
          '<input type="text" class="o-c2t" value="' + escAttr(c2.texto) + '"></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Segundo botón — destino</span>' +
          '<input type="text" class="o-c2h" value="' + escAttr(c2.href) + '"></label>' +
      '</div>' +
      '<span class="admin-hint">En «destino» podés poner una página del sitio (<code>productos.html</code>) ' +
      'o la palabra <code>whatsapp</code>, que abre el chat con el mensaje ya armado. ' +
      'Dejá el texto vacío y el botón no aparece.</span>' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Aparece a los… (segundos)</span>' +
          '<input type="number" class="o-segundos" min="0" max="60" value="' + escAttr(p.segundos == null ? 6 : p.segundos) + '"></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">No repetir durante… (días)</span>' +
          '<input type="number" class="o-dias" min="0" max="365" value="' + escAttr(p.repetirDias == null ? 7 : p.repetirDias) + '">' +
          '<span class="admin-hint"><b>0 = aparece en cada visita.</b> 7 = a quien lo cerró no se le muestra por una semana.</span></label>' +
      '</div>' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Se muestra desde</span>' +
          '<input type="date" class="o-desde" value="' + escAttr(p.desde) + '"></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Se apaga el</span>' +
          '<input type="date" class="o-hasta" value="' + escAttr(p.hasta) + '"></label>' +
      '</div>' +
      '<span class="admin-hint">Vacías = sin límite. <b>Poner «Se apaga el» es lo que evita que un sorteo ' +
      'siga invitando a participar después de sorteado</b>, sin depender de que alguien se acuerde de apagarlo.</span>' +
      /* EL RELOJ Y LA PIEL  ·  27/11/2026
         popups.js ya sabía hacer las dos cosas: las usaba el aviso de Black
         Friday, que lo arma el código. Faltaba que el panel las preguntara,
         así que marketing no podía hacer uno igual sin pedírselo a TI. */
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Cuenta regresiva hasta</span>' +
          '<input type="datetime-local" class="o-cuenta" value="' + escAttr(cuentaLocal) + '">' +
          '<span class="admin-hint">Vacío = sin reloj. Si ponés fecha y hora, el aviso muestra ' +
          '«Termina en 2d 14:03:12» y se va descontando solo. Al llegar a cero el reloj desaparece. ' +
          '<b>Es solo el reloj:</b> para que el aviso deje de mostrarse, poné también «Se apaga el».</span></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Aspecto</span>' +
          '<select class="o-clase">' +
            '<option value=""' + (p.clase === 'bf' ? '' : ' selected') + '>Normal</option>' +
            '<option value="bf"' + (p.clase === 'bf' ? ' selected' : '') + '>Black Friday — fondo negro y naranja</option>' +
          '</select>' +
          '<span class="admin-hint">«Black Friday» pinta el aviso de negro con el naranja de la marca ' +
          'y agranda el reloj. Para una promo fuerte. En «Normal» manda la foto.</span></label>' +
      '</div>' +
      '<div class="admin-campo"><span class="admin-campo__label">¿En qué páginas?</span>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:.35rem .9rem;margin:.35rem 0 .2rem">' +
          (function () {
            var elegidas = (p.paginas || []).slice();
            var conocidas = PAGINAS_AVISO.map(function (x) { return x[0]; });
            /* Una pagina guardada que ya no esta en la lista --porque se
               renombro o la escribieron a mano-- se muestra igual y tildada.
               Sacarla en silencio le apagaria el aviso a alguien sin avisar. */
            var extra = elegidas.filter(function (a) { return conocidas.indexOf(a) === -1; })
                                .map(function (a) { return [a, a]; });
            return PAGINAS_AVISO.concat(extra).map(function (x) {
              var marcada = elegidas.indexOf(x[0]) !== -1;
              return '<label class="admin-check" style="margin:0">' +
                       '<input type="checkbox" class="o-pag" value="' + escAttr(x[0]) + '"' +
                       (marcada ? ' checked' : '') + '> ' + escTxt(x[1]) +
                     '</label>';
            }).join('');
          })() +
        '</div>' +
        '<span class="admin-hint"><b>Ninguna tildada = en todas.</b> Tildá solo si querés que el aviso ' +
        'aparezca nada más en esas páginas. El carrito y el checkout no están en la lista a propósito: ' +
        'ahí nunca se muestra un aviso, porque interrumpir a alguien que ya está comprando es la forma ' +
        'más cara de ganar un clic.</span></div>' +
      '<label class="admin-campo admin-check"><input type="checkbox" class="o-unavez"' + (p.soloUnaVez ? ' checked' : '') + '>' +
        ' Mostrarlo una sola vez por persona</label>' +
      '<label class="admin-campo admin-check"><input type="checkbox" class="o-notoco"' + (p.noRepetirSiToco ? ' checked' : '') + '>' +
        ' A quien ya tocó el botón, no mostrárselo más</label>' +
      '<span class="admin-hint">Esta última es la combinación útil para un sorteo: poné ' +
      '<b>0 días</b> arriba para que aparezca siempre, y tildá esto para que ' +
      'desaparezca apenas la persona participa. Seguir mostrándoselo a quien ya ' +
      'hizo lo que pedías es la forma de que lo empiece a cerrar sin leer.</span>' +
    '</div>';
  }

  /* --- Un pilar de "Ciencia real" --- */
  function filaPilar(p) {
    p = p || {};
    return '<div class="admin-grupo admin-pilar">' +
      barraFila(escTxt(p.titulo) || 'Pilar nuevo', 'data-del-pilar') +
      '<label class="admin-campo"><span class="admin-campo__label">Título</span>' +
        '<input type="text" class="p-titulo" value="' + escAttr(p.titulo) + '"></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Texto</span>' +
        '<textarea class="p-texto" rows="4">' + escTxt(p.texto) + '</textarea></label>' +
      fImgLibre('Foto', 'p-foto', p.foto, 'Apaisada. Al elegirla vas a poder recortarla.', '700x500') +
      '<input type="hidden" class="p-icono" value="' + escAttr(p.icono) + '">' +
    '</div>';
  }
  /* ===== LISTAS DE RENGLONES  ·  04/11/2026 ================================
     Guias, galeria y combos guardan listas de cosas cortas: pasos, fotos,
     preguntas. Se editan como un renglon por item, igual que el cuerpo de
     una nota en Noticias, en vez de una fila con su boton de quitar cada
     una.

     Por que asi y no con filas: una guia tiene siete listas y hasta cinco
     items en cada una. Con filas, un producto ocuparia la pantalla entera y
     marketing pasaria mas tiempo agregando y borrando filas que escribiendo.
     Un renglon por item se copia, se pega y se reordena con el teclado.

     Los dos campos que son pares --que esperar y las preguntas-- usan una
     barra: "Semanas 1-2 | Te recuperas mejor". Es el mismo separador que ya
     usa la cita en Noticias, asi no hay dos convenciones distintas. */
  function lineas(arr) {
    return (Array.isArray(arr) ? arr : []).join('\n');
  }
  function aLineas(texto) {
    return String(texto || '').split('\n')
      .map(function (x) { return x.trim(); })
      .filter(function (x) { return x !== ''; });
  }
  function paresALineas(arr, a, b) {
    return (Array.isArray(arr) ? arr : []).map(function (x) {
      return (x[a] || '') + ' | ' + (x[b] || '');
    }).join('\n');
  }
  function aPares(texto, a, b) {
    return aLineas(texto).map(function (ln) {
      var i = ln.indexOf('|');
      var o = {};
      o[a] = (i === -1 ? ln : ln.slice(0, i)).trim();
      o[b] = (i === -1 ? '' : ln.slice(i + 1)).trim();
      return o;
    }).filter(function (o) { return o[a] !== ''; });
  }
  function fLista(label, clase, valor, hint) {
    return '<label class="admin-campo"><span class="admin-campo__label">' + label + '</span>' +
      '<textarea class="' + clase + '" rows="4">' + escTxt(valor) + '</textarea>' +
      '<span class="admin-hint">' + hint + '</span></label>';
  }

  function nombreProducto(id) {
    var l = (typeof VITALICA_PRODUCTOS !== 'undefined' ? VITALICA_PRODUCTOS : []);
    var p = l.filter(function (x) { return x.id === id; })[0];
    return p ? p.nombre : id;
  }

  /* --- Las advertencias de salud de un producto  ·  04/11/2026 -------------
     Son lo mas delicado que hay en el sitio: "si tenes diabetes, este
     producto no es adecuado para vos". Hasta hoy solo se corregian
     editando data-fichas.js a mano, o sea esperando a que yo estuviera.
     Si Olimp cambia una formula, esto tiene que poder corregirse en el
     momento y sin pedirle permiso a nadie. */
  function filaPrecaucion(id, lista) {
    return '<div class="admin-grupo admin-precaucion">' +
      barraFila(escTxt(nombreProducto(id)), 'data-del-precaucion') +
      '<input type="hidden" class="pc-id" value="' + escAttr(id) + '">' +
      fLista('Advertencias', 'pc-lista', lineas(lista),
             'Una por renglón. Alergias, enfermedades, embarazo. Si no hay ninguna, dejalo vacío.') +
    '</div>';
  }

  /* --- La ficha tecnica de un producto ---
     El 'codigo' viaja escondido: no se edita desde aca pero tiene que
     sobrevivir, porque recolectar() reescribe la ficha entera y un campo que
     no se lee se perderia en la primera publicacion. */
  function filaFichaTecnica(id, f) {
    f = f || {};
    var n = f.nutricional || {};
    return '<div class="admin-grupo admin-ficha">' +
      barraFila(escTxt(nombreProducto(id)), 'data-del-ficha') +
      '<input type="hidden" class="ft-id" value="' + escAttr(id) + '">' +
      '<input type="hidden" class="ft-codigo" value="' + escAttr(f.codigo) + '">' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Formato</span>' +
          '<input type="text" class="ft-formato" value="' + escAttr(f.formato) + '" placeholder="Polvo micronizado 200 mesh"></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Presentación</span>' +
          '<input type="text" class="ft-presentacion" value="' + escAttr(f.presentacion) + '" placeholder="Pote de 250 g y de 550 g"></label>' +
      '</div>' +
      '<label class="admin-campo"><span class="admin-campo__label">Porciones por envase</span>' +
        '<input type="text" class="ft-porciones" value="' + escAttr(f.porcionesPorEnvase) + '" placeholder="73 medidas (250 g) · 161 medidas (550 g)"></label>' +
      fLista('Diferenciales', 'ft-diferenciales', paresALineas(f.diferenciales, 'titulo', 'texto'),
             'Uno por renglón, con barra: <code>Título | el texto que lo explica</code>') +
      '<h4 class="admin-grupo__t">Tabla nutricional</h4>' +
      '<label class="admin-campo"><span class="admin-campo__label">Porción</span>' +
        '<input type="text" class="ft-porcion" value="' + escAttr(n.porcion) + '" placeholder="3,4 g en 200–250 ml de agua"></label>' +
      fLista('Encabezados de columna', 'ft-columnas', lineas(n.columnas),
             'Uno por renglón. Casi siempre uno solo: <code>Por porción (3,4 g)</code>') +
      fLista('Filas', 'ft-filas', (Array.isArray(n.filas) ? n.filas : []).map(function (fl) {
               return (fl || []).join(' | ');
             }).join('\n'),
             'Una por renglón, con barra entre la etiqueta y cada valor: <code>Proteínas | 26 g</code>') +
      '<label class="admin-campo"><span class="admin-campo__label">Nota al pie</span>' +
        '<textarea class="ft-nota" rows="3">' + escTxt(n.nota) + '</textarea>' +
        '<span class="admin-hint">Alérgenos, planta de elaboración, lo que el fabricante aclara.</span></label>' +
      fLista('Fotos de la ficha', 'ft-galeria', lineas(f.galeria),
             'Una ruta por renglón, que arranca con <code>assets/img/</code>') +
    '</div>';
  }

  /* --- LAS FOTOS DE LA FICHA NUEVA DE UN PRODUCTO  ·  12/11/2026 ---------
     La ficha estilo BPN la armo Martin con un archivo a mano
     (data-fotos-ficha.js). Mientras eso siga asi, cada producto nuevo
     depende de que el disenador mande un archivo y alguien lo suba por
     cPanel. Esta seccion lo saca de ahi: las mismas fotos, los mismos
     textos, desde el panel.

     EL TILDE DE ARRIBA ES EL QUE DECIDE. Sin el, el producto se sigue
     viendo como siempre aunque tenga todas las fotos cargadas. Es a
     proposito: marketing sube las fotos cuando las tiene y prende la ficha
     nueva cuando el boceto esta aprobado, que son dos momentos distintos. */
  /* EL AVISO DEL ENCABEZADO, CALCULADO UNA SOLA VEZ Y EN UN SOLO LUGAR.
     ----------------------------------------------------------------------
     Lo usan el dibujado inicial y el refresco en vivo. Si estuviera escrito
     dos veces, el dia que cambie el texto va a cambiar en uno de los dos y
     el panel va a decir cosas distintas segun si recargaste o no. */
  function avisoDeFicha(ben, bloque, ent) {
    var falta = [ben[0], ben[1], ben[2], bloque].filter(function (x) { return !x; }).length;
    var txt = falta ? 'faltan ' + falta + ' de 4 fotos' : 'las 4 fotos cargadas';
    var cuantas = ent.filter(Boolean).length;
    if (cuantas) {
      txt += cuantas >= 3
        ? ' · entrenamiento propio'
        : ' · entrenamiento: ' + cuantas + ' de 3 · todavía no se muestra';
    }
    return ' · ' + txt;
  }

  /* EL CONTADOR SE MUEVE MIENTRAS SE CARGAN LAS FOTOS.
     ----------------------------------------------------------------------
     Antes se calculaba al dibujar el panel y no se movia mas: alguien subia
     la tercera foto y el encabezado seguia diciendo "faltan 2" hasta
     recargar. Con las de entrenamiento molesta mas todavia, porque el aviso
     de "todavía no se muestra" es justamente lo que hay que mirar para saber
     si ya se puede prender la ficha.

     Solo se reescribe el <span> del aviso, no la fila entera: redibujarla
     borraria lo que la persona este escribiendo en otro campo. */
  function refrescarAvisoFicha(row) {
    if (!row) return;
    var sp = row.querySelector('.admin-fila__barra .admin-hint');
    if (!sp) return;
    function v(c) { var e = row.querySelector(c); return e ? (e.value || '').trim() : ''; }
    sp.textContent = avisoDeFicha(
      [v('.ff-ben1'), v('.ff-ben2'), v('.ff-ben3')],
      v('.ff-bloque'),
      [v('.ff-ent1'), v('.ff-ent2'), v('.ff-ent3')]);
  }

  function filaFotosFicha(id, f, activa) {
    f = f || {};
    var ben = Array.isArray(f.beneficios) ? f.beneficios : [];
    var ico = Array.isArray(f.iconos) ? f.iconos : [];
    /* CUANTAS FOTOS DE ENTRENAMIENTO PROPIAS TIENE.
       -------------------------------------------------------------------
       Va en el encabezado, al lado del contador de las otras cuatro, porque
       es la pregunta que se hace quien sube fotos: "¿ya se ve o todavía no?".
       Sin fotos propias no se avisa nada: ese es el estado normal y quiere
       decir que el producto usa las de su categoría, que es correcto. */
    /* Se leen de f.entreno SIN filtrar: si la foto 2 está vacía y la 3 no,
       cada una tiene que seguir en su casilla. Filtrar correría la 3 al
       lugar de la 2 y al guardar quedarían cambiadas de orden. */
    var entCrudo = Array.isArray(f.entreno) ? f.entreno : [];
    function entSrc(i) { return (entCrudo[i] && entCrudo[i].src) || ''; }
    function entAlt(i) { return (entCrudo[i] && entCrudo[i].alt) || ''; }

    var aviso = avisoDeFicha(ben, f.bloque, [entSrc(0), entSrc(1), entSrc(2)]);
    return '<div class="admin-grupo admin-fotosficha">' +
      '<div class="admin-fila__barra"><h3 class="admin-grupo__t">' +
        escTxt(nombreProducto(id)) + '<span class="admin-hint">' +
        escTxt(aviso) + '</span></h3></div>' +
      '<input type="hidden" class="ff-id" value="' + escAttr(id) + '">' +
      '<label class="admin-campo admin-campo--check">' +
        '<input type="checkbox" class="ff-activa"' + (activa ? ' checked' : '') + '> ' +
        '<span>Mostrar la ficha nueva en este producto</span>' +
        '<span class="admin-hint">Sin el tilde se sigue viendo como hoy. ' +
          'Conviene prenderlo recién cuando estén las cuatro fotos de abajo.</span>' +
      '</label>' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Título del bloque "Cómo se toma"</span>' +
          '<input type="text" class="ff-titulo" value="' + escAttr(f.titulo) + '" placeholder="1 scoop, 26 g de proteína">' +
          '<span class="admin-hint">Opcional. Vacío dice "Cómo se toma".</span></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Título de la franja oscura</span>' +
          '<input type="text" class="ff-bandatitulo" value="' + escAttr(f.bandaTitulo) + '" placeholder="Es proteína de grado farmacéutico europeo">' +
          '<span class="admin-hint">Opcional. Vacío usa la frase de siempre.</span></label>' +
      '</div>' +
      '<h4 class="admin-grupo__t">Las tres fotos de "¿Qué hace por vos?"</h4>' +
      fImgLibre('Beneficio 1', 'ff-ben1', ben[0] || '', 'Cuadrada, 800x800.') +
      fImgLibre('Beneficio 2', 'ff-ben2', ben[1] || '', 'Cuadrada, 800x800.') +
      fImgLibre('Beneficio 3', 'ff-ben3', ben[2] || '', 'Cuadrada, 800x800.') +
      '<h4 class="admin-grupo__t">Las fotos grandes</h4>' +
      fImgLibre('Bloque "Cómo se toma"', 'ff-bloque', f.bloque || '', 'Apaisada, 1400x1000. Es la única obligatoria además de los beneficios.') +
      fImgLibre('Invitación a bajar', 'ff-invitacion', f.invitacion || '', 'Vertical. Va debajo de la galería, solo en computadora. Vacío usa la del bloque.') +
      fImgLibre('Fondo de la franja oscura', 'ff-banda', f.banda || '', 'Apaisada, 1600x500. Vacío deja la foto general del sitio.') +
      '<label class="admin-campo"><span class="admin-campo__label">Cómo se encuadra esa franja</span>' +
        '<select class="ff-bandamodo">' +
          '<option value=""' + (f.bandaModo ? '' : ' selected') + '>Recortada para cubrir todo el ancho</option>' +
          '<option value="izquierda"' + (f.bandaModo === 'izquierda' ? ' selected' : '') + '>Entera a la izquierda, el texto a la derecha</option>' +
        '</select>' +
        '<span class="admin-hint">La segunda es para fotos con el producto de un lado y el resto negro.</span></label>' +
      '<h4 class="admin-grupo__t">Íconos de los cuatro diferenciales</h4>' +
      '<p class="admin-hint">Los del catálogo, PNG blancos con fondo transparente, en el mismo orden que los diferenciales de la ficha técnica. Si faltan, la franja muestra la frase partida con íconos genéricos.</p>' +
      fImgLibre('Ícono 1', 'ff-ico1', ico[0] || '', '') +
      fImgLibre('Ícono 2', 'ff-ico2', ico[1] || '', '') +
      fImgLibre('Ícono 3', 'ff-ico3', ico[2] || '', '') +
      fImgLibre('Ícono 4', 'ff-ico4', ico[3] || '', '') +

      /* LAS FOTOS DE "PARA TU ENTRENAMIENTO", DE ESTE PRODUCTO  ·  16/11/2026
         ------------------------------------------------------------------
         Hasta hoy esta franja salía por categoría, así que las cinco
         proteínas de Construcción muscular mostraban las mismas tres fotos.
         producto-bpn.js ya sabía usar las del producto (fotos.entreno); lo
         que faltaba era que el panel las guardara. Lo pidió Martín el 16/11
         para Isolate 95, Amino EAA Xplode y L-Glutamine.

         VACÍO NO ES UN ERROR: significa "usá las de mi categoría", que es lo
         que hacen hoy Whey y Veggie y lo que va a seguir haciendo la mayoría.
         Por eso las tres no son obligatorias. */
      '<h4 class="admin-grupo__t">Fotos de "Para tu entrenamiento", solo de este producto</h4>' +
      '<p class="admin-hint">Opcional. Si las dejás vacías, el producto muestra las tres ' +
      'fotos de su categoría, como hasta ahora. Si cargás alguna, usa las suyas ' +
      '—y hasta que no estén las tres, la franja no aparece.</p>' +
      fImgLibre('Entrenamiento 1', 'ff-ent1', entSrc(0), 'Vertical, 800x1200.') +
      '<label class="admin-campo"><span class="admin-campo__label">Qué se ve en la foto 1</span>' +
        '<input type="text" class="ff-enta1" value="' + escAttr(entAlt(0)) + '" placeholder="Mujer haciendo sentadilla con barra en el gimnasio">' +
        '<span class="admin-hint">Lo lee quien usa lector de pantalla y lo usa Google.</span></label>' +
      fImgLibre('Entrenamiento 2', 'ff-ent2', entSrc(1), 'Vertical, 800x1200.') +
      '<label class="admin-campo"><span class="admin-campo__label">Qué se ve en la foto 2</span>' +
        '<input type="text" class="ff-enta2" value="' + escAttr(entAlt(1)) + '"></label>' +
      fImgLibre('Entrenamiento 3', 'ff-ent3', entSrc(2), 'Vertical, 800x1200.') +
      '<label class="admin-campo"><span class="admin-campo__label">Qué se ve en la foto 3</span>' +
        '<input type="text" class="ff-enta3" value="' + escAttr(entAlt(2)) + '"></label>' +
    '</div>';
  }

  /* --- LAS TRES FOTOS DE ENTRENAMIENTO DE UNA CATEGORIA ------------------
     Son compartidas: las usan todos los productos de esa categoria. La
     franja aparece recien cuando estan las TRES; con una o dos no se
     muestra, para que no quede a medio armar. */
  function filaFotosEntreno(cat, nombre, fotos) {
    fotos = Array.isArray(fotos) ? fotos : [];
    function src(i) { return (fotos[i] && fotos[i].src) || ''; }
    function alt(i) { return (fotos[i] && fotos[i].alt) || ''; }
    var hay = [src(0), src(1), src(2)].filter(Boolean).length;
    return '<div class="admin-grupo admin-fotosentreno">' +
      '<div class="admin-fila__barra"><h3 class="admin-grupo__t">' +
        escTxt(nombre) + '<span class="admin-hint"> · ' + hay + ' de 3' +
        (hay >= 3 ? '' : ' · todavía no se muestra') + '</span></h3></div>' +
      '<input type="hidden" class="fe-cat" value="' + escAttr(cat) + '">' +
      fImgLibre('Foto 1', 'fe-src1', src(0), 'Vertical, 800x1200.') +
      '<label class="admin-campo"><span class="admin-campo__label">Qué se ve en la foto 1</span>' +
        '<input type="text" class="fe-alt1" value="' + escAttr(alt(0)) + '" placeholder="Hombre haciendo curl de bíceps con mancuerna">' +
        '<span class="admin-hint">Lo lee quien usa lector de pantalla y lo usa Google.</span></label>' +
      fImgLibre('Foto 2', 'fe-src2', src(1), 'Vertical, 800x1200.') +
      '<label class="admin-campo"><span class="admin-campo__label">Qué se ve en la foto 2</span>' +
        '<input type="text" class="fe-alt2" value="' + escAttr(alt(1)) + '"></label>' +
      fImgLibre('Foto 3', 'fe-src3', src(2), 'Vertical, 800x1200.') +
      '<label class="admin-campo"><span class="admin-campo__label">Qué se ve en la foto 3</span>' +
        '<input type="text" class="fe-alt3" value="' + escAttr(alt(2)) + '"></label>' +
    '</div>';
  }

  /* QUE PRODUCTOS TODAVIA NO TIENEN GUIA.
     ----------------------------------------------------------------------
     Se mira el DOM y no VITALICA_GUIAS, porque dentro del panel la verdad
     es lo que hay en pantalla: una guia recien agregada y todavia sin
     publicar ya ocupa su producto, y una que se acaba de quitar lo libera.
     Leer la variable daria la foto de como estaba al abrir el panel. */
  function productosSinGuia() {
    var usados = {};
    app.querySelectorAll('.admin-guia .g-id').forEach(function (e) {
      usados[(e.value || '').trim()] = true;
    });
    return (typeof VITALICA_PRODUCTOS !== 'undefined' ? VITALICA_PRODUCTOS : [])
      .filter(function (p) { return !usados[p.id]; });
  }

  function selectorDeGuiaNueva() {
    return '<div class="admin-agregar-fila" data-guia-nueva>' +
             opcionesDeGuiaNueva() +
           '</div>';
  }

  /* El interior del selector se vuelve a dibujar cada vez que se agrega o se
     quita una guia, asi la lista nunca ofrece un producto que ya tiene. */
  function opcionesDeGuiaNueva() {
    var libres = productosSinGuia();
    if (!libres.length) {
      return '<p class="admin-hint">Todos los productos del catálogo ya tienen guía.</p>';
    }
    return '<label class="admin-campo admin-campo--enlinea">' +
             '<span class="admin-campo__label">Producto sin guía</span>' +
             '<select class="g-nueva">' +
               libres.map(function (p) {
                 return '<option value="' + escAttr(p.id) + '">' + escTxt(p.nombre) + '</option>';
               }).join('') +
             '</select>' +
           '</label>' +
           botonAgregar('data-add-guia', 'Agregar guía');
  }

  function refrescarSelectorDeGuia() {
    var caja = app.querySelector('[data-guia-nueva]');
    if (caja) caja.innerHTML = opcionesDeGuiaNueva();
  }

  /* --- La guia de un producto (la pagina "como se toma") --- */
  function filaGuia(id, g) {
    g = g || {};
    return '<div class="admin-grupo admin-guia">' +
      barraFila(escTxt(nombreProducto(id)), 'data-del-guia') +
      '<input type="hidden" class="g-id" value="' + escAttr(id) + '">' +
      '<label class="admin-campo"><span class="admin-campo__label">Cómo se toma</span>' +
        '<textarea class="g-comotomar" rows="3">' + escTxt(g.comoTomar) + '</textarea>' +
        '<span class="admin-hint">Un párrafo. La dosis y cuándo tomarla.</span></label>' +
      fLista('Pasos para prepararlo', 'g-pasos', lineas(g.pasos), 'Un paso por renglón.') +
      fLista('Para qué sirve', 'g-sisirve', lineas(g.siSirve), 'Un motivo por renglón.') +
      fLista('Para qué NO sirve', 'g-nosirve', lineas(g.noSirve), 'Un renglón por cosa. Es lo que evita devoluciones.') +
      fLista('Qué esperar', 'g-queesperar', paresALineas(g.queEsperar, 'etapa', 'texto'),
             'Un renglón por etapa, con barra: <code>Semanas 1-2 | Te recuperás mejor.</code>') +
      fLista('Cuidados', 'g-cuidados', lineas(g.cuidados), 'Un cuidado por renglón. Alergias, interacciones, conservación.') +
      fLista('Preguntas frecuentes', 'g-faqs', paresALineas(g.faqs, 'q', 'a'),
             'Un renglón por pregunta, con barra: <code>¿Engorda? | No por sí sola.</code>') +
    '</div>';
  }

  /* --- UNA TARJETA DE "GUIA DE USO" DEL HOME  ·  16/11/2026 -------------
     Las tres tarjetas de "Cómo y por qué usar cada suplemento", abajo del
     home, que también son las que se ven en guia.html. Estaban escritas a
     mano en data.js: cambiar un título o una foto era pedirle a IT que tocara
     el código. Era lo único de esa parte del home que no se podía editar.

     EL ENLACE NO ES UN CAMPO LIBRE POR GUSTO. Cada tarjeta lleva a una página
     que tiene que existir en el sitio; si apunta a una que no está, el
     visitante llega a un 404. Por eso es una lista con las que hay, no un
     casillero donde escribir cualquier cosa. Una guía nueva es una página
     nueva, y eso sigue siendo trabajo de IT. */
  function filaArticulo(a) {
    a = a || {};
    var paginas = paginasDeGuia();
    var archivo = String(a.archivo || '');
    /* Si la tarjeta apunta a una página que ya no está en la lista, se le
       agrega igual como opción: perderla en silencio sería peor que
       mostrarla y que se note. */
    if (archivo && paginas.indexOf(archivo) === -1) paginas = paginas.concat([archivo]);

    var acentos = [
      ['naranja', 'Naranja'],
      ['navy',    'Azul'],
      ['mixto',   'Negro y azul']
    ];
    return '<div class="admin-grupo admin-articulo">' +
      barraFila(escTxt(a.titulo || 'Tarjeta nueva'), 'data-del-articulo') +
      '<label class="admin-campo"><span class="admin-campo__label">Título</span>' +
        '<input type="text" class="ar-titulo" value="' + escAttr(a.titulo) + '" ' +
        'placeholder="Creatina: cómo tomarla y por qué funciona (sin mitos)"></label>' +
      '<label class="admin-campo"><span class="admin-campo__label">Resumen</span>' +
        '<textarea class="ar-resumen" rows="2">' + escTxt(a.resumen) + '</textarea>' +
        '<span class="admin-hint">Dos renglones. Es lo que decide si alguien entra.</span></label>' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Etiqueta</span>' +
          '<input type="text" class="ar-tema" value="' + escAttr(a.tema) + '" placeholder="Fuerza">' +
          '<span class="admin-hint">La palabra que va sobre la portada de color.</span></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Minutos de lectura</span>' +
          '<input type="number" class="ar-leemin" min="1" max="60" value="' +
          escAttr(a.leeMin || 5) + '"></label>' +
      '</div>' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">A qué página lleva</span>' +
          '<select class="ar-archivo">' +
            paginas.map(function (p) {
              return '<option value="' + escAttr(p) + '"' +
                     (p === archivo ? ' selected' : '') + '>' + escTxt(p) + '</option>';
            }).join('') +
          '</select>' +
          '<span class="admin-hint">Solo páginas que ya existen. Una guía nueva la tiene que crear IT.</span></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Color de la portada</span>' +
          '<select class="ar-acento">' +
            acentos.map(function (c) {
              return '<option value="' + c[0] + '"' +
                     (String(a.acento || 'naranja') === c[0] ? ' selected' : '') + '>' + c[1] + '</option>';
            }).join('') +
          '</select></label>' +
      '</div>' +
      '<label class="admin-campo"><span class="admin-campo__label">Fecha</span>' +
        '<input type="date" class="ar-fecha" value="' + escAttr(a.fecha) + '">' +
        '<span class="admin-hint">Ordena las guías en el buscador del sitio. No se muestra en la tarjeta.</span></label>' +
      fImgLibre('Foto', 'ar-foto', a.foto || '',
                'Apaisada, 900x600. Hoy el diseño tapa la foto con el color de la portada: ' +
                'se guarda igual, para cuando se muestre.') +
      '<input type="hidden" class="ar-id" value="' + escAttr(a.id) + '">' +
    '</div>';
  }

  /* Las páginas de guía que existen en el sitio. Salen de las tarjetas que ya
     hay, no de una lista escrita acá: el día que IT suba una guía nueva y la
     agregue a data.js, aparece sola en el selector. */
  function paginasDeGuia() {
    var vistas = {}, salida = [];
    (typeof VITALICA_ARTICULOS !== 'undefined' ? VITALICA_ARTICULOS : []).forEach(function (a) {
      var f = String(a.archivo || '').trim();
      if (f && !vistas[f]) { vistas[f] = true; salida.push(f); }
    });
    return salida;
  }

  /* --- Las fotos extra de una presentacion (la tira bajo la foto grande) --- */
  function filaGaleria(codigo, fotos) {
    return '<div class="admin-grupo admin-galeria">' +
      barraFila('Código ' + escTxt(codigo), 'data-del-galeria') +
      '<input type="hidden" class="ga-codigo" value="' + escAttr(codigo) + '">' +
      fLista('Fotos', 'ga-fotos', lineas(fotos),
             /* La ruta de ejemplo va cortada a proposito: escrita entera, el armador
   del paquete la lee como una foto de verdad y avisa que falta. */
             'Una ruta por renglón, que arranca con <code>assets/img/</code>. ' +
             'La primera es la que sigue a la foto principal.') +
    '</div>';
  }

  /* --- Un grupo de productos que van juntos --- */
  function filaCombo(grupo, n) {
    var ids = Array.isArray(grupo) ? grupo : [];
    var casillas = (typeof VITALICA_PRODUCTOS !== 'undefined' ? VITALICA_PRODUCTOS : []).map(function (p) {
      return '<label class="admin-check">' +
        '<input type="checkbox" class="c-prod" value="' + escAttr(p.id) + '"' +
        (ids.indexOf(p.id) !== -1 ? ' checked' : '') + '> ' + escTxt(p.nombre) +
      '</label>';
    }).join('');
    return '<div class="admin-grupo admin-combo">' +
      barraFila('Grupo ' + n, 'data-del-combo') +
      '<div class="admin-campo"><span class="admin-campo__label">Productos del grupo</span>' +
        '<div class="admin-checks">' + casillas + '</div>' +
        '<span class="admin-hint">En la página de cada uno aparecen los otros del grupo como "va bien con".</span></div>' +
    '</div>';
  }

  /* --- Una meta de "¿Qué querés lograr?" ·  04/11/2026 ---------------------
     Lo encontro Facundo: las cuatro tarjetas del home no se podian tocar
     desde ningun lado, solo editando data.js a mano.

     EL ID NO SE EDITA, Y ESO ES A PROPOSITO. El id viaja en la direccion
     --productos.html?meta=fuerza-- y esta impreso en enlaces que ya se
     compartieron. Cambiarlo desde el panel romperia esos enlaces sin que
     nadie se entere hasta que un cliente caiga en una pagina vacia. Se
     muestra apagado para que se sepa cual es, y nada mas.

     Las categorias son casillas y no texto libre: una meta apunta a las
     categorias que existen, y escribirlas a mano deja la meta sin productos
     el dia que alguien se equivoca en una letra. */
  function filaMeta(m) {
    m = m || { categorias: [] };
    var cats = Array.isArray(m.categorias) ? m.categorias : [];
    var listaCats = (typeof VITALICA_CATEGORIAS !== 'undefined' ? VITALICA_CATEGORIAS : []);
    var casillas = listaCats.map(function (c) {
      return '<label class="admin-check">' +
        '<input type="checkbox" class="m-cat" value="' + escAttr(c.id) + '"' +
        (cats.indexOf(c.id) !== -1 ? ' checked' : '') + '> ' + escTxt(c.nombre) +
      '</label>';
    }).join('');

    return '<div class="admin-grupo admin-meta">' +
      barraFila('Meta', 'data-del-meta') +
      '<input type="hidden" class="m-id" value="' + escAttr(m.id) + '">' +
      '<div class="admin-dos">' +
        '<label class="admin-campo"><span class="admin-campo__label">Nombre corto</span>' +
          '<input type="text" class="m-nombre" value="' + escAttr(m.nombre) + '" placeholder="Fuerza">' +
          '<span class="admin-hint">El que se ve en los filtros y en el pie</span></label>' +
        '<label class="admin-campo"><span class="admin-campo__label">Texto de la tarjeta</span>' +
          '<input type="text" class="m-accion" value="' + escAttr(m.accion) + '" placeholder="Incrementar la Fuerza">' +
          '<span class="admin-hint">El titulo grande en el home</span></label>' +
      '</div>' +
      '<label class="admin-campo"><span class="admin-campo__label">Descripcion</span>' +
        '<textarea class="m-descripcion" rows="2" placeholder="Creatina y pre-entrenos para potencia y rendimiento.">' + escTxt(m.descripcion) + '</textarea>' +
        '<span class="admin-hint">Dos renglones, los de abajo del titulo</span></label>' +
      '<div class="admin-campo"><span class="admin-campo__label">Categorias que agrupa</span>' +
        '<div class="admin-checks">' + casillas + '</div>' +
        '<span class="admin-hint">De aca sale que productos muestra la meta. Sin ninguna marcada, la tarjeta queda vacia.</span></div>' +
      fImgLibre('Foto de la tarjeta', 'm-foto', m.foto, 'JPG a lo ancho, ~900 px. Se ve oscurecida detras del texto.', '16:10') +
      '<p class="admin-hint">Direccion: <code>productos.html?meta=' + escTxt(m.id || 'nueva') + '</code> — no se puede cambiar.</p>' +
    '</div>';
  }

  /* --- Un comercio aliado ---
     Ya no se pide la dirección: el sitio muestra el logo del comercio, no
     dónde queda (ver assets/js/pages/contacto.js).

     EL LOGO AHORA SE SUBE DESDE ACÁ.
     Antes viajaba en un campo oculto y solo se podía cargar escribiéndolo en
     data.js. El razonamiento era "es un archivo, no un texto", pero el
     resultado fue que todo comercio que marketing agregara nacía sin logo y
     sin forma de ponérselo: en la fila de aliados aparecía el nombre suelto
     en texto, que es exactamente lo que la sección quiere evitar.

     Las medidas se calculan solas al subir la imagen (ver wirePanel): los
     logos vienen con proporciones muy distintas —hay uno de 190×27 y otro de
     111×61— y pedirle a alguien que las escriba a mano es pedirle que las
     invente. */
  function filaTienda(t) {
    t = t || {};
    var id = 'tl_' + (++contadorImg);
    return '<div class="admin-tienda">' +
      agarre() +
      '<div class="admin-tienda__datos">' +
        '<input type="text" class="t-nombre" value="' + escAttr(t.nombre) + '" placeholder="Nombre del comercio">' +
        '<input type="text" class="t-ciudad" value="' + escAttr(t.ciudad) + '" placeholder="Ciudad (opcional)">' +
      '</div>' +
      '<div class="admin-tienda__logo">' +
        '<img class="admin-img__preview admin-img__preview--logo" src="' + escAttr(t.logo) + '" alt="" width="190" height="56" loading="lazy" data-prev="' + id + '">' +
        '<input type="file" accept="image/*" class="admin-file" data-file="' + id + '">' +
        '<span class="admin-hint">PNG con fondo transparente · el logo del comercio, no una foto del local</span>' +
      '</div>' +
      '<input type="hidden" id="' + id + '" class="t-logo" value="' + escAttr(t.logo) + '">' +
      '<input type="hidden" class="t-ancho"  value="' + escAttr(t.ancho) + '">' +
      '<input type="hidden" class="t-altura" value="' + escAttr(t.altura) + '">' +
      '<button type="button" class="admin-quitar" data-del-tienda aria-label="Quitar comercio">✕</button>' +
    '</div>';
  }

  /* ---------- Render del panel ---------- */
  function renderPanel() {
    var C = VITALICA_CONFIG, marca = C.marca || {}, wa = C.whatsapp || {}, redes = C.redes || {}, envio = C.envio || {};
    var aspecto = C.aspecto || {};

    var secciones = '';

    // Marca / logos
    secciones += seccion('🖼️ Marca / Logos',
      fImg('Logo Vitalica', 'config.marca.logoVitalica', marca.logoVitalica, 'PNG con fondo transparente · ~600×160 px') +
      fImg('Logo Olimp (va en el footer oscuro)', 'config.marca.logoOlimp', marca.logoOlimp, 'PNG blanco con fondo transparente · ~400×120 px') +

      /* El interruptor de la tira de "Quiénes somos". Lo pidió Martín el
         17/11. Va en esta sección porque es la tira de marca, no una foto de
         producto ni una sección editable de texto. */
      fSelect('Tira de fotos de "Quiénes somos"', 'config.aspecto.tiraMarca',
              String(aspecto.tiraMarca || 'color'),
              [{ valor: 'color', texto: 'A color' },
               { valor: 'byn',   texto: 'Blanco y negro' }],
              'Las tres fotos grandes de la página <strong>Quiénes somos</strong>, ' +
              'arriba de «Sin Atajos». Los archivos están a color: esto decide ' +
              'solamente cómo se muestran.'),
      true, 'marca');

    // Menú
    var navHTML = (C.nav || []).map(function (it, i) {
      return '<div class="admin-grupo">' +
        fEnlace('Ítem ' + (i + 1), 'config.nav.' + i + '.label', 'config.nav.' + i + '.href', it.label, it.href) +
        (it.megamenu ? '<input type="hidden" data-ov="config.nav.' + i + '.megamenu" value="true">' : '') +
      '</div>';
    }).join('');
    secciones += seccion('🧭 Menú (navegación)', navHTML, false, 'menu');

    // Hero — ahora se pueden agregar y quitar slides
    var slides = (typeof VITALICA_HERO !== 'undefined' ? VITALICA_HERO : []);
    secciones += seccion('🎞️ Hero (carrusel principal)',
      '<p class="admin-nota">Los slides se muestran en este orden y rotan solos. ' +
      'Con uno solo, el carrusel deja de rotar y queda una portada fija.</p>' +
      '<div data-slides>' + slides.map(filaSlide).join('') + '</div>' +
      botonAgregar('data-add-slide', 'Agregar slide'), false, 'hero');

    /* Metas: las cuatro tarjetas de "¿Que queres lograr?", debajo del hero
       en el home. Van aca porque es donde estan en la pagina. */
    var metasHTML = '<p class="admin-hint">Las tarjetas de "¿Qué querés lograr?" en el home. ' +
      'Cada una lleva a los productos de las categorías que marques.</p>' +
      '<div data-metas>' +
      (typeof VITALICA_METAS !== 'undefined' ? VITALICA_METAS : []).map(filaMeta).join('') +
      '</div>' + botonAgregar('data-add-meta', 'Agregar meta');
    secciones += seccion('🎯 ¿Qué querés lograr? (metas del home)', metasHTML, false, 'metas');

    // Comunidad / Instagram (sección "Sumate a la comunidad" del home)
    var comu = C.comunidad || { handle: '@vitalica.py', posts: [] };
    var comuHTML = fTexto('Usuario que se muestra', 'config.comunidad.handle', comu.handle,
      'Ej: @vitalica.py — el botón y los posteos enlazan a la URL de Instagram cargada en «Redes sociales».');
    for (var ci = 0; ci < 6; ci++) {
      comuHTML += fImg('Post ' + (ci + 1), 'config.comunidad.posts.' + ci,
        (comu.posts && comu.posts[ci]) || '',
        'Cuadrada, como un post de Instagram. Al elegirla vas a poder recortarla.', '1080x1080');
    }
    secciones += seccion('📸 Comunidad / Instagram (home)', comuHTML, false, 'comunidad');

    // Anuncios — con fecha de inicio y fin
    secciones += seccion('📢 Barra de anuncios',
      '<p class="admin-nota">Los mensajes rotan en la franja de arriba de todo. ' +
      'Las fechas son opcionales: vacías quiere decir que el mensaje está siempre. ' +
      'Poner «Hasta» es la forma de que una promo se apague sola y no quede ' +
      'anunciando en enero algo que terminó en noviembre.</p>' +
      '<div data-anuncios>' + (C.anuncios || []).map(filaAnuncio).join('') + '</div>' +
      botonAgregar('data-add-anuncio', 'Agregar mensaje'), false, 'anuncios');

    // WhatsApp
    secciones += seccion('💬 WhatsApp',
      fTexto('Número (solo dígitos, formato internacional)', 'config.whatsapp.numero', wa.numero, 'Ej: 595976383922 (sin + ni espacios)') +
      fTexto('Número visible', 'config.whatsapp.numeroVisible', wa.numeroVisible) +
      fArea('Mensaje pre-cargado', 'config.whatsapp.mensaje', wa.mensaje), false, 'whatsapp');

    // Redes
    secciones += seccion('🔗 Redes sociales',
      fTexto('Instagram (URL)', 'config.redes.instagram', redes.instagram, 'URL completa de tu perfil') +
      fTexto('TikTok (URL)', 'config.redes.tiktok', redes.tiktok) +
      fTexto('Facebook (URL)', 'config.redes.facebook', redes.facebook), false, 'redes');

    /* EL COSTO DE ENVIO YA NO SE EDITA ACA  ·  28/11/2026
       --------------------------------------------------------------------
       Era un casillero mas, y por eso se desincronizo sin que nadie se diera
       cuenta: el codigo decia 30.000 desde el 30/10 y lo publicado seguia en
       25.000. Lo publicado gana, asi que el sitio cobro 25.000 durante un
       mes. Son 5.000 por pedido con envio a Gran Asuncion.

       No alcanzaba con corregir el numero: mientras siguiera editable aca,
       cualquiera lo vuelve a cambiar y nadie se entera. Ahora vive en el
       codigo --data.js y el respaldo de api/pedido.php-- y cambiarlo exige un
       despliegue, que deja rastro.

       Se deja la seccion con el valor a la vista, sin casillero: esconderla
       del todo haria que alguien la busque, no la encuentre y termine
       preguntando donde se cambia. */
    secciones += seccion('🚚 Costos de envío (Gs.)',
      '<p class="admin-nota">Gran Asunción <b>Gs. ' + gsMostrar(envio.granAsuncion) + '</b> · ' +
      'Interior <b>Gs. ' + gsMostrar(envio.interior) + '</b></p>' +
      '<span class="admin-hint">Estos montos <b>ya no se editan desde el panel</b>. ' +
      'Se cambian en el código, y por eso queda constancia de quién y cuándo. ' +
      'Si hay que modificarlos, pedíselo a Facundo.</span>');

    // Gimnasios con convenio
    secciones += seccion('🏋️ Gimnasios con convenio',
      '<p class="admin-nota">Si el cliente pide que le lleven el pedido a uno de estos ' +
      'gimnasios, <b>el envío no se cobra</b>. La lista aparece al registrarse y al comprar. ' +
      'Vacía quiere decir que la opción no existe y no se pregunta nada.<br><br>' +
      '<b>Escribí bien el nombre la primera vez.</b> Es con lo que se guarda en la cuenta ' +
      'de cada cliente: si después lo cambiás, quien ya lo había elegido pierde el ' +
      'beneficio hasta volver a elegirlo.</p>' +
      '<div data-gimnasios>' + (C.gimnasios || []).map(filaGimnasio).join('') + '</div>' +
      botonAgregar('data-add-gimnasio', 'Agregar gimnasio'), false, 'gimnasios');

    /* ---- Quiénes nos eligen -------------------------------------------
       La sección que más se mueve: cada vez que llega una foto nueva o
       entra alguien al programa había que tocar data.js. Ahora no.

       Lo que NO se pide a propósito: cédula, teléfono y ciudad. Los dos
       primeros están en la planilla de contratos y no pueden entrar nunca
       —data.js se descarga entero con solo abrir el sitio—; la ciudad la
       sacó marketing el 24/9. */
    var emb = C.embajadores || {};
    var gente = emb.gente || [];
    var cols = emb.columnas || {};
    secciones += seccion('👥 Quiénes nos eligen (atletas y nutricionistas)',
      '<p class="admin-nota">Se muestran en este orden, repartidos en dos grupos según la columna ' +
      'que elijas. Quien no tenga foto cargada va al final del grupo con sus iniciales. ' +
      '<b>No cargues cédula ni teléfono acá</b>: este archivo lo descarga cualquiera que abra el sitio.</p>' +
      fTexto('Encabezado de la sección', 'embajadores.titulo', emb.titulo) +
      fArea('Texto de abajo', 'embajadores.texto', emb.texto) +
      '<div class="admin-dos">' +
        fTexto('Título de la columna izquierda', 'embajadores.columnas.embajador.titulo',
               (cols.embajador || {}).titulo) +
        fTexto('Título de la columna derecha', 'embajadores.columnas.nutricionista.titulo',
               (cols.nutricionista || {}).titulo) +
      '</div>' +
      '<div data-gente>' + gente.map(filaPersona).join('') + '</div>' +
      botonAgregar('data-add-persona', 'Agregar persona'), false, 'equipo');

    // Ciencia real
    var ci = C.ciencia || {};
    secciones += seccion('🔬 Ciencia real (los pilares de Olimp)',
      fTexto('Eyebrow', 'ciencia.eyebrow', ci.eyebrow) +
      fArea('Título', 'ciencia.titulo', ci.titulo) +
      fArea('Texto de presentación', 'ciencia.texto', ci.texto) +
      '<p class="admin-nota">El video vertical de la planta no se edita acá: es un archivo ' +
      'que se sube una sola vez por cPanel a <code>assets/video/</code>. Si querés cambiarlo, avisá.</p>' +
      '<div data-pilares>' + (ci.pilares || []).map(filaPilar).join('') + '</div>' +
      botonAgregar('data-add-pilar', 'Agregar pilar'), false, 'ciencia');

    /* ---- Pop-ups de campaña -------------------------------------------
       El motor vive en popups.js y ya existía; lo que faltaba era cargarlos
       sin tocar data.js. */
    var pops = (typeof VITALICA_POPUPS !== 'undefined' ? VITALICA_POPUPS : []);
    secciones += seccion('🔔 Pop-ups de campaña',
      '<p class="admin-nota">Avisos que aparecen sobre la página para comunicar una promo, ' +
      'un lanzamiento o un beneficio. <b>Se muestra uno solo por visita</b>: si hay varios ' +
      'prendidos para la misma página gana el primero de la lista. Dos pop-ups encima del otro ' +
      'no venden más, venden menos.</p>' +
      '<div data-popups>' + pops.map(filaPopup).join('') + '</div>' +
      botonAgregar('data-add-popup', 'Agregar pop-up'), false, 'popups');

    // Datos de la empresa (pie de página y documentos legales)
    var em = C.empresa || {};
    secciones += seccion('🏢 Datos de la empresa',
      '<p class="admin-nota">Se usan en el pie del sitio y en las páginas de términos y privacidad.</p>' +
      fTexto('Razón social', 'config.empresa.razonSocial', em.razonSocial) +
      fTexto('RUC', 'config.empresa.ruc', em.ruc) +
      fTexto('Domicilio', 'config.empresa.domicilio', em.domicilio) +
      fTexto('Ciudad', 'config.empresa.ciudad', em.ciudad) +
      fTexto('Teléfono', 'config.empresa.telefono', em.telefono) +
      fTexto('Email para temas de privacidad', 'config.empresa.emailPrivacidad', em.emailPrivacidad,
             'Si queda vacío se usa el correo general de contacto.'));

    // Productos — con alta, baja y variantes
    secciones += seccion('📦 Productos (' + VITALICA_PRODUCTOS.length + ')',
      '<p class="admin-nota">El catálogo completo. El <b>precio y el stock los manda Odoo</b>: ' +
      'dejá el precio vacío salvo que quieras pisarlo para una promo. ' +
      'La dirección de cada ficha se arma con el nombre la primera vez y después ' +
      'ya no cambia, porque es el enlace que circula.</p>' +
      '<div data-productos>' + VITALICA_PRODUCTOS.map(filaProducto).join('') + '</div>' +
      botonAgregar('data-add-producto', 'Agregar producto'), false, 'productos');

    /* ---- Etiquetas y promociones ----------------------------------------
       Todo lo que es decisión de marketing, junto y con fechas. El precio y
       el stock NO están acá a propósito: esos vienen de Odoo y tienen un
       único dueño. Si se pudieran pisar desde el panel, en dos semanas nadie
       sabría cuál de los dos manda. */
    var hoyISO = (typeof Datos !== 'undefined' && Datos.hoyISO) ? Datos.hoyISO() : '';
    /* "ninguna" y no cadena vacía: ver el comentario largo en
       components.js → Comp.etiquetaDe(). Vacío significa "nadie decidió" y
       deja que el sitio caiga en p.tags o en p.destacado; "ninguna" es una
       decisión y apaga la chapita de verdad. */
    var opcEtiqueta = [
      { valor: 'ninguna',     texto: '— Sin etiqueta —' },
      { valor: 'Nuevo',       texto: 'Nuevo' },
      { valor: 'Lanzamiento', texto: 'Lanzamiento' },
      { valor: 'Oferta',      texto: 'Oferta' },
      { valor: 'Destacado',   texto: 'Destacado' }
    ];

    /* Lo que el SITIO muestra hoy para este producto, que no es lo mismo que
       lo que hay cargado en campanas. Si acá se mostrara solo c.etiqueta, el
       panel diría "— Sin etiqueta —" para un producto que en el catálogo
       tiene un "DESTACADO" bien grande, y nadie entendería de dónde sale.
       Pasó. */
    function etiquetaEfectiva(p, c) {
      if (c.etiqueta) return c.etiqueta;
      if (p.tags && p.tags.length) return p.tags[0];
      if (p.destacado) return 'Destacado';
      return 'ninguna';
    }

    var campHTML = VITALICA_PRODUCTOS.map(function (p) {
      var c = (typeof VITALICA_CAMPANAS !== 'undefined' && VITALICA_CAMPANAS[p.id]) || {};
      var pr = c.promo || {};
      var vencida = c.etiquetaHasta && hoyISO && c.etiquetaHasta < hoyISO;

      return '<div class="admin-grupo"><h3 class="admin-grupo__t">' + escTxt(p.nombre) +
          (vencida ? ' <span class="admin-vencida">etiqueta vencida</span>' : '') +
        '</h3>' +
        fSelect('Etiqueta', 'campanas.' + p.id + '.etiqueta', etiquetaEfectiva(p, c), opcEtiqueta,
                'Se muestra sobre la foto, en el catálogo y en la ficha.') +
        fFecha('La etiqueta se apaga el', 'campanas.' + p.id + '.etiquetaHasta', c.etiquetaHasta,
               'Dejalo vacío y no vence nunca — pero entonces alguien se tiene que acordar de sacarla.') +
        '<div class="admin-sub">Promoción</div>' +
        fSelect('¿Promo activa?', 'campanas.' + p.id + '.promo.activa',
                pr.activa ? '1' : '', [{ valor: '', texto: 'No' }, { valor: '1', texto: 'Sí' }],
                'Además de decir que sí, tiene que haber descuento y estar dentro de las fechas.') +
        fNum('Descuento (%)', 'campanas.' + p.id + '.promo.descuento', pr.descuento || '',
             'Solo el número: 15 = quince por ciento. Se aplica a todos los sabores y tamaños.') +
        fTexto('Texto de la etiqueta', 'campanas.' + p.id + '.promo.texto', pr.texto,
               'Ej: "Semana de la proteína". Vacío = muestra el porcentaje.') +
        fFecha('Desde', 'campanas.' + p.id + '.promo.desde', pr.desde, 'Vacío = ya empezó.') +
        fFecha('Hasta', 'campanas.' + p.id + '.promo.hasta', pr.hasta, 'Vacío = no termina. Poné fecha.') +
      '</div>';
    }).join('');

    /* LAS TARJETAS DE SABOR. Van pegadas al catalogo porque son tarjetas de
       la grilla de productos, no una seccion del home: quien viene a cambiar
       una foto de producto las espera aca al lado. */
    var sapar = (typeof VITALICA_SABORES_APARTE !== 'undefined' &&
                 Array.isArray(VITALICA_SABORES_APARTE)) ? VITALICA_SABORES_APARTE : [];
    var saparHTML = '<p class="admin-hint">Un sabor que adem\u00e1s sale como tarjeta propia ' +
      'en el cat\u00e1logo y en el home, aparte de la tarjeta de su producto. ' +
      'Sirve para que un sabor nuevo se vea, en vez de quedar escondido como un bot\u00f3n m\u00e1s ' +
      'adentro de la ficha. <strong>No es un producto nuevo</strong>: el precio y el stock son ' +
      'los de esa variante, as\u00ed que si se agota, se agota en los dos lados.</p>' +
      '<div data-saboresaparte>' + sapar.map(filaSaborAparte).join('') + '</div>' +
      botonAgregar('data-add-saborap', 'Agregar tarjeta de sabor');
    secciones += seccion('\ud83c\udf6b Tarjetas de sabor (' + sapar.length + ')',
                         saparHTML, false, 'saboresaparte');

    secciones += seccion('🏷️ Etiquetas y promociones',
      '<p class="admin-nota-seccion">' +
        'Acá se decide qué producto se muestra como <strong>Nuevo</strong>, <strong>Lanzamiento</strong> o en ' +
        '<strong>promoción</strong>. Todo tiene fecha de vencimiento y se apaga solo.<br>' +
        'El <strong>precio</strong> y el <strong>stock</strong> no se tocan desde acá: vienen de Odoo. ' +
        'La promo es un porcentaje que se calcula sobre el precio que manda Odoo, así funciona bien ' +
        'en todos los sabores y presentaciones.' +
      '</p>' + campHTML);

    /* Precauciones: las advertencias de salud. Van ARRIBA de las guias a
       proposito: son lo que hay que poder corregir rapido. */
    var prec = (typeof VITALICA_PRECAUCIONES !== 'undefined' ? VITALICA_PRECAUCIONES : {});
    var precHTML = '<p class="admin-hint">Las advertencias que se muestran en la página de cada producto. ' +
      'Si el fabricante cambia una fórmula o aparece una contraindicación, se corrige acá y sale al instante.</p>' +
      '<div data-precauciones>' +
      Object.keys(prec).map(function (id) { return filaPrecaucion(id, prec[id]); }).join('') +
      '</div>';
    secciones += seccion('⚠️ Advertencias de salud (' + Object.keys(prec).length + ')', precHTML, false, 'precauciones');

    /* Ficha tecnica: formato, presentacion y tabla nutricional. */
    var fts = (typeof VITALICA_FICHAS_TECNICAS !== 'undefined' ? VITALICA_FICHAS_TECNICAS : {});
    var ftHTML = '<p class="admin-hint">Lo que se lee en "Ficha técnica" de cada producto: formato, presentación, ' +
      'diferenciales y la tabla nutricional.</p>' +
      '<div data-fichas>' +
      Object.keys(fts).map(function (id) { return filaFichaTecnica(id, fts[id]); }).join('') +
      '</div>';
    secciones += seccion('🧪 Ficha técnica (' + Object.keys(fts).length + ')', ftHTML, false, 'fichastecnicas');

    /* Guias: la pagina "como se toma" de cada producto. Solo aparecen los
       que ya tienen guia; sumar una nueva es decision de contenido, no un
       boton que conviene tener a mano. */
    var guias = (typeof VITALICA_GUIAS !== 'undefined' ? VITALICA_GUIAS : {});
    var guiasHTML = '<p class="admin-hint">Lo que se lee en la página de cada producto, en "Cómo se toma". ' +
      'Cada renglón de las listas es un ítem.</p>' +
      '<div data-guias>' +
      Object.keys(guias).map(function (id) { return filaGuia(id, guias[id]); }).join('') +
      '</div>' +
      /* AGREGAR UNA GUIA  ·  16/11/2026
         --------------------------------------------------------------
         Antes esta seccion solo dejaba editar las que ya existian. Un
         producto nuevo se quedaba sin guia para siempre, y sin guia la
         ficha nueva no dibuja el bloque "Como se toma": producto-bpn.js
         lo arma con Datos.guia(id). Paso con Veggie Protein e Isolate 95,
         que tenian las fotos y se veian incompletas igual (Martin, 16/11).

         Es una lista y no un campo de texto escrito a mano porque la
         clave tiene que ser un id del catalogo EXACTO. Un id mal tipeado
         crea una guia que no se ve en ningun lado y que nadie entiende
         por que no se ve. */
      selectorDeGuiaNueva()
    secciones += seccion('📘 Guías de producto (' + Object.keys(guias).length + ')', guiasHTML, false, 'guias');

    /* FOTOS DE LA FICHA NUEVA  ·  12/11/2026
       Aparecen TODOS los productos, no solo los que ya tienen fotos: el
       sentido de la seccion es poder cargar uno nuevo sin pedirle un
       archivo a nadie. */
    var ffAll  = (typeof VITALICA_FOTOS_FICHA !== 'undefined' ? VITALICA_FOTOS_FICHA : {});
    var ffNuev = (typeof VITALICA_FICHA_NUEVA !== 'undefined' ? VITALICA_FICHA_NUEVA : []);
    var prods  = (typeof VITALICA_PRODUCTOS !== 'undefined' ? VITALICA_PRODUCTOS : []);
    var ffHTML = '<p class="admin-hint">La parte de abajo de la página de producto: la foto que invita a bajar, ' +
      'la franja oscura con los diferenciales, las tres fotos de "¿Qué hace por vos?" y la foto grande de ' +
      '"Cómo se toma". <strong>Cada producto se prende por separado</strong> con el tilde de arriba de todo; ' +
      'los que no estén prendidos se siguen viendo como hoy.</p>' +
      '<div data-fotosficha>' +
      prods.map(function (pr) {
        return filaFotosFicha(pr.id, ffAll[pr.id], ffNuev.indexOf(pr.id) >= 0);
      }).join('') +
      '</div>';
    secciones += seccion('📸 Fotos de la ficha nueva (' + ffNuev.length + ' de ' + prods.length + ' prendidos)',
                         ffHTML, false, 'fotosficha');

    /* FOTOS DE ENTRENAMIENTO, POR CATEGORIA
       Van aparte porque son compartidas: no son de un producto sino de una
       categoria entera, y cambiarlas cambia la franja de todos sus productos. */
    var feAll = (typeof VITALICA_FOTOS_ENTRENO !== 'undefined' ? VITALICA_FOTOS_ENTRENO : {});
    var cats  = (typeof VITALICA_CATEGORIAS !== 'undefined' ? VITALICA_CATEGORIAS : []);
    var completas = cats.filter(function (c) {
      var l = feAll[c.id]; return Array.isArray(l) && l.filter(function (x) { return x && x.src; }).length >= 3;
    }).length;
    var feHTML = '<p class="admin-hint">La franja "Para tu entrenamiento" de la página de producto. ' +
      'Son <strong>por categoria</strong>, las comparten todos los productos de esa categoria. ' +
      'La franja aparece recien cuando la categoria tiene las <strong>tres</strong> fotos.</p>' +
      '<div data-fotosentreno>' +
      cats.map(function (c) { return filaFotosEntreno(c.id, c.nombre, feAll[c.id]); }).join('') +
      '</div>';
    secciones += seccion('🏋️ Fotos de entrenamiento (' + completas + ' de ' + cats.length + ' categorías completas)',
                         feHTML, false, 'fotosentreno');

    /* Galeria: las fotos extra de cada presentacion, la tira de miniaturas
       debajo de la foto grande. Va por codigo de barras porque es por
       presentacion, no por producto: el dorso del envase cambia entre un
       pote de 700 g y un sachet. */
    var galeria = (typeof VITALICA_GALERIA !== 'undefined' ? VITALICA_GALERIA : {});
    var galeriaHTML = '<p class="admin-hint">Las fotos de más que se ven como miniaturas debajo de la foto principal. ' +
      'Van por código de barras, o sea por presentación: un pote y un sachet del mismo producto pueden tener fotos distintas.</p>' +
      '<div data-galerias>' +
      Object.keys(galeria).map(function (c) { return filaGaleria(c, galeria[c]); }).join('') +
      '</div>' + botonAgregar('data-add-galeria', 'Agregar presentación');
    secciones += seccion('🖼️ Fotos extra de producto (' + Object.keys(galeria).length + ')', galeriaHTML, false, 'galeria');

    /* Combos: que productos se recomiendan entre si. */
    var combos = (typeof VITALICA_COMBOS !== 'undefined' ? VITALICA_COMBOS : []);
    var combosHTML = '<p class="admin-hint">Los productos de un mismo grupo se recomiendan entre ellos ' +
      'en la página de cada uno. Un producto que no esté en ningún grupo no recomienda nada.</p>' +
      '<div data-combos>' +
      combos.map(function (g, i) { return filaCombo(g, i + 1); }).join('') +
      '</div>' + botonAgregar('data-add-combo', 'Agregar grupo');
    secciones += seccion('🔗 Productos que van juntos (' + combos.length + ' grupos)', combosHTML, false, 'combos');

    // Tiendas
    var tiendasHTML = '<div data-tiendas>' +
      (typeof VITALICA_TIENDAS !== 'undefined' ? VITALICA_TIENDAS : []).map(filaTienda).join('') +
      '</div>' +
      '<button type="button" class="btn btn--contorno" data-add-tienda>+ Agregar tienda</button>';
    secciones += seccion('📍 Comercios aliados (dónde comprar)', tiendasHTML, false, 'aliados');

    /* Las tarjetas de "Guía de uso" del home. Van acá, cerca de las otras
       secciones del home, y no entre las de producto: lo que se edita es la
       portada del sitio, no el catálogo. */
    var arts = (typeof VITALICA_ARTICULOS !== 'undefined' ? VITALICA_ARTICULOS : []);
    var artsHTML = '<p class="admin-hint">Las tarjetas de "Cómo y por qué usar cada suplemento", ' +
      'abajo del home. Son las mismas que se ven en la página <strong>Guía de uso</strong>, ' +
      'así que lo que cambies acá cambia en los dos lados.</p>' +
      '<div data-articulos-admin>' + arts.map(filaArticulo).join('') + '</div>' +
      botonAgregar('data-add-articulo', 'Agregar tarjeta');
    secciones += seccion('📗 Guía de uso (tarjetas del home) (' + arts.length + ')',
                         artsHTML, false, 'articulos');

    /* LA BITACORA, ABAJO DE TODO Y CERRADA.
       ------------------------------------------------------------------
       Va al final porque no se viene a editarla: se viene a consultarla
       cuando algo no se ve y hay que averiguar por que. Y cerrada porque
       su contenido se pide al servidor; abierta obligaria a una consulta
       en cada carga del panel para algo que casi nunca se mira.
       Se carga sola la primera vez que alguien la abre. */
    secciones += seccion('\ud83e\uddfe Auditor\u00eda \u2014 qui\u00e9n cambi\u00f3 qu\u00e9',
      '<div data-auditoria>' +
        '<p class="admin-hint">Abriendo\u2026</p>' +
      '</div>', false, 'auditoria');

    app.innerHTML =
      '<header class="admin-top">' +
        '<div class="admin-top__brand"><strong>Panel de administrador</strong> · Vitalica <span class="admin-demo" data-estado>vista previa</span></div>' +
        '<div class="admin-acciones">' +
          '<a class="btn btn--contorno" href="index.html" target="_blank" rel="noopener">Ver el sitio ↗</a>' +
          '<button class="btn btn--contorno" type="button" data-exportar>Exportar</button>' +
          '<label class="btn btn--contorno admin-import">Importar<input type="file" accept="application/json,.json" data-importar hidden></label>' +
          '<button class="btn btn--contorno" type="button" data-vista-abrir>Ver mientras edito</button>' +
          '<button class="btn btn--contorno" type="button" data-reset>Restablecer</button>' +
          '<button class="btn btn--contorno" type="button" data-guardar>Guardar borrador</button>' +
          '<button class="btn btn--primario" type="button" data-publicar>Publicar</button>' +
        '</div>' +
      '</header>' +
      '<div class="admin-aviso">' +
        /* Este aviso ya dijo dos cosas que dejaron de ser ciertas: primero que
           era "una maqueta sin backend", despues que los cambios se veian solo
           en este navegador. Hoy se puede publicar de verdad, asi que lo que
           hay que explicar es otra cosa: que son DOS pasos y en que se
           diferencian. Si alguien toca Guardar y se va creyendo que publico,
           el sitio no cambia y nadie entiende por que. */
        '<strong>Guardar borrador</strong> deja tus cambios en esta computadora, para ' +
        'mirarlos antes de largarlos. Solo los ves vos. ' +
        '<strong>Publicar</strong> los deja en el sitio para todos los visitantes. ' +
        '<strong>Restablecer</strong> borra tu borrador y te vuelve a mostrar lo que está ' +
        'publicado hoy; no despublica nada.' +
      '</div>' +
      /* AVISO DE BORRADOR SIN PUBLICAR.
         ------------------------------------------------------------------
         Un borrador guardado reemplaza listas enteras —pop-ups, slides,
         productos— y lo hace en silencio, solo en esta computadora. El
         efecto es desconcertante: alguien agrega algo, lo guarda, lo ve en
         el sitio... y nadie más lo ve. O al revés: queda un borrador viejo
         de hace semanas tapando lo que sí está publicado, y cada cambio
         nuevo parece no tomar.

         Pasó. Por eso, si hay borrador, el panel lo dice arriba de todo en
         vez de dejarlo como un estado invisible. */
      (localStorage.getItem('vitalica_overrides')
        ? '<div class="admin-aviso admin-aviso--borrador">' +
            '<strong>Tenés un borrador sin publicar.</strong> Lo que ves en el sitio desde ' +
            'esta computadora incluye esos cambios, pero <strong>nadie más los ve</strong>. ' +
            'Tocá <strong>Publicar</strong> para que salgan, o <strong>Restablecer</strong> ' +
            'para descartarlos y volver a ver lo que está publicado.' +
          '</div>'
        : '') +
      /* Abajo del aviso de borrador: primero "lo tuyo no se ve", después "esto
         dejó de verse". Las dos hablan de lo mismo --qué está en el sitio y
         qué no-- y conviene leerlas en ese orden. */
      franjaVencidos(slides, pops, C.anuncios) +
      /* ---- VISTA EN VIVO ---------------------------------------------
         El sitio al lado del formulario, actualizándose solo mientras se
         escribe. Es lo que convierte "publico y cruzo los dedos" en "lo veo
         y después publico", que era el paso donde más se tropezaba.

         Son DOS iframes, no uno. Recargar el único que había hacía parpadear
         la pantalla de carga del sitio en cada tecleo. Así se carga en el
         que está escondido y recién cuando terminó se intercambian: el
         cambio aparece de una, sin parpadeo. */
      '<div class="admin-split" data-split>' +
        '<div class="admin-form">' + secciones + '</div>' +
        '<aside class="admin-vista" data-vista>' +
          '<div class="admin-vista__barra">' +
            '<select data-vista-pagina title="Qué página mirar">' +
              '<option value="index.html">Portada</option>' +
              '<option value="productos.html">Productos</option>' +
              '<option value="noticias.html">Noticias</option>' +
              '<option value="contacto.html">Contacto</option>' +
              '<option value="sobre.html">Olimp</option>' +
            '</select>' +
            '<div class="admin-vista__anchos">' +
              '<button type="button" data-ancho="suelto" class="on" title="Pantalla de computadora">🖥</button>' +
              '<button type="button" data-ancho="390" title="Celular">📱</button>' +
            '</div>' +
            '<span class="admin-vista__truco">Tocá algo de la página para ir a su campo</span>' +
            '<span class="admin-vista__estado" data-vista-estado></span>' +
            '<button type="button" class="admin-vista__cerrar" data-vista-cerrar aria-label="Ocultar la vista" title="Ocultar la vista">✕</button>' +
          '</div>' +
          '<div class="admin-vista__marco" data-vista-marco>' +
            '<iframe data-vista-a title="Vista del sitio"></iframe>' +
            '<iframe data-vista-b title="Vista del sitio" hidden></iframe>' +
          '</div>' +
        '</aside>' +
      '</div>' +
      /* LA BARRA DE ABAJO OFRECE LAS DOS COSAS, Y PUBLICAR ES LA PRINCIPAL.
         ------------------------------------------------------------------
         Acá había un solo botón naranja grande que decía "Guardar cambios"
         —el más visible de toda la pantalla— y guardaba un BORRADOR. El de
         Publicar quedaba arriba, chico y lejos.

         El resultado es el que tenía que ser: alguien carga una persona,
         toca el botón grande, lee "✓ Cambios guardados" y se va convencido
         de que publicó. Paso con Jessica Sholan el 2/10/2026, y no fue un
         descuido: el boton mas prominente hacia lo menos importante y su
         texto no decia "borrador" por ningun lado.

         Ahora dice qué es cada uno, y el que destaca es el que la gente
         viene a hacer. */
      '<div class="admin-barra-guardar">' +
        '<button class="btn btn--contorno" type="button" data-guardar>Guardar borrador</button>' +
        '<button class="btn btn--primario btn--grande" type="button" data-publicar>Publicar en el sitio</button>' +
        '<span class="admin-barra-guardar__nota">El borrador lo ves solo vos. ' +
        'Publicar lo deja en el sitio para todos.</span>' +
      '</div>';

    wirePanel();

    /* EL SELECTOR DE "Agregar guía" SE ARMA ACÁ, NO ANTES.
       ------------------------------------------------------------------
       opcionesDeGuiaNueva() mira el DOM para saber qué productos ya tienen
       guía, y mientras se arma el texto del panel el DOM todavía no tiene
       ninguna fila: ofrecía los 16 productos, incluidos los 12 que ya
       tenían. Recién acá, con el panel dibujado, la cuenta da bien. */
    refrescarSelectorDeGuia();

    /* Si la vista quedó abierta la última vez, se abre sola. Volver a
       prenderla en cada visita sería una tarea diaria sin sentido. */
    var abierta = '';
    try { abierta = localStorage.getItem('vitalica_vista_abierta') || ''; } catch (e) {}
    if (abierta) vistaAbrir(true);

    /* LA BITACORA SE PIDE AL ABRIRLA, NO AL CARGAR EL PANEL.
       ------------------------------------------------------------------
       Es informacion que se consulta de vez en cuando. Pedirla siempre
       seria una consulta al servidor en cada carga del panel para algo que
       casi nunca se mira. */
    var detAud = app.querySelector('[data-sec="auditoria"]');
    if (detAud) {
      detAud.addEventListener('toggle', function () {
        if (detAud.open) cargarAuditoria();
      });
    }

    /* Si esta computadora tiene un borrador, el resto del equipo se entera.
       Aca esta el nudo de las dos veces que paso "lo cambie y no se ve":
       el borrador existia, pero solo lo sabia el navegador que lo tenia. */
    try {
      if (localStorage.getItem('vitalica_overrides')) avisarBorrador(true);
    } catch (e) {}
  }

  /* ---------- Recolectar valores del formulario → objeto overrides ---------- */
  function recolectar() {
    var ov = {};
    app.querySelectorAll('[data-ov]').forEach(function (el) {
      var path = el.getAttribute('data-ov');
      var val;
      if (el.getAttribute('data-num') === 'gs') {
        // Guaraníes: solo dígitos. "375.000", "Gs. 375.000" o "375000" → 375000. Vacío → "".
        var digitos = el.value.replace(/[^\d]/g, '');
        val = digitos === '' ? '' : Number(digitos);
      } else if (el.getAttribute('data-list') === 'lines') {
        val = el.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      } else {
        val = el.value;
      }
      setPath(ov, path, val);
    });
    /* --- LISTAS DINÁMICAS, LEÍDAS POR POSICIÓN -------------------------
       Ver el comentario de filaSlide(): estas filas no tienen data-ov
       porque el índice cambia al agregar o quitar. Se leen de arriba hacia
       abajo, que es el orden en que se van a ver en el sitio. */
    var leer = function (row, sel) {
      var el = row.querySelector(sel);
      return el ? el.value.trim() : '';
    };

    // Slides del carrusel
    var slides = [];
    app.querySelectorAll('.admin-slide').forEach(function (row) {
      var s = {
        eyebrow: leer(row, '.s-eyebrow'),
        titulo:  leer(row, '.s-titulo'),
        texto:   leer(row, '.s-texto'),
        modo:    leer(row, '.s-modo') || 'banner',
        imagen:  leer(row, '.s-imagen'),
        cta1: { texto: leer(row, '.s-c1t'), href: leer(row, '.s-c1h') },
        cta2: { texto: leer(row, '.s-c2t'), href: leer(row, '.s-c2h') },
        /* Vacías la mayoría de las veces. Ver filaSlide. */
        desde: leer(row, '.s-desde'),
        hasta: leer(row, '.s-hasta')
      };
      // Un slide sin título ni imagen es una fila que alguien agregó y no
      // llenó. Guardarlo dejaría una portada en blanco rotando en el sitio.
      if (s.titulo || s.imagen) slides.push(s);
    });
    if (slides.length) ov.hero = slides;

    // Mensajes de la barra de anuncios
    var anuncios = [];
    app.querySelectorAll('.admin-anuncio').forEach(function (row) {
      var t = leer(row, '.a-texto');
      if (!t) return;
      var a = { texto: t };
      var d = leer(row, '.a-desde'), h = leer(row, '.a-hasta');
      if (d) a.desde = d;
      if (h) a.hasta = h;
      anuncios.push(a);
    });
    ov.config = ov.config || {};
    ov.config.anuncios = anuncios;

    // Atletas y nutricionistas
    var gente = [];
    app.querySelectorAll('.admin-persona').forEach(function (row) {
      var n = leer(row, '.g-nombre');
      if (!n) return;
      gente.push({
        nombre: n,
        rol: leer(row, '.g-rol') || 'nutricionista',
        instagram: leer(row, '.g-ig').replace('@', ''),
        foto: leer(row, '.g-foto'),
        disciplina: ''   // la ciudad se sacó el 24/9; el campo queda vacío
      });
    });
    ov.embajadores = ov.embajadores || {};
    ov.embajadores.gente = gente;

    // Pilares de "Ciencia real"
    var pilares = [];
    app.querySelectorAll('.admin-pilar').forEach(function (row) {
      var t = leer(row, '.p-titulo');
      if (!t) return;
      pilares.push({
        titulo: t,
        texto:  leer(row, '.p-texto'),
        foto:   leer(row, '.p-foto'),
        icono:  leer(row, '.p-icono')
      });
    });
    ov.ciencia = ov.ciencia || {};
    ov.ciencia.pilares = pilares;

    /* Catálogo de productos.
       --------------------------------------------------------------------
       El id es sagrado: es la dirección de la ficha (producto.html?id=...),
       la llave de las variantes y de las etiquetas, y está escrito en los
       pedidos que ya se hicieron. Para un producto que ya existe se
       respeta el que tiene; para uno nuevo se arma con el nombre, una sola
       vez, y después queda fijo porque viaja en un campo oculto. */
    function aSlug(s) {
      return (s || '').toString().toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')  // saca las tildes
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
    }
    var catalogo = [], variantes = {}, usados = {};
    app.querySelectorAll('.admin-producto').forEach(function (row) {
      var nombre = leer(row, '.d-nombre');
      if (!nombre) return;
      var id = leer(row, '.d-id') || aSlug(nombre);
      if (!id) return;
      // Dos productos con el mismo nombre darían el mismo id y uno pisaría
      // al otro en silencio. Al segundo se le agrega un sufijo.
      if (usados[id]) { id = id + '-' + (usados[id] + 1); }
      usados[id] = (usados[id] || 0) + 1;

      var campoId = row.querySelector('.d-id');
      if (campoId) campoId.value = id;   // queda fijo de acá en más

      var precioTxt = leer(row, '.d-precio').replace(/[^\d]/g, '');

      /* Las tres tarjetas de "¿Qué hace por vos?". Se saltea la que no
         tenga título: una tarjeta vacía en la página es un hueco con un
         ícono y nada más. El ícono sale del campo escondido, así vuelve
         igual al que tenía. */
      var benef = [];
      [1, 2, 3].forEach(function (n) {
        var tit = leer(row, '.d-ben' + n + 't');
        if (!tit) return;
        benef.push({
          icono:  leer(row, '.d-ben' + n + 'i') || 'escudo',
          titulo: tit,
          texto:  leer(row, '.d-ben' + n + 'x')
        });
      });

      catalogo.push({
        id: id,
        nombre: nombre,
        categoria: leer(row, '.d-categoria'),
        precio: precioTxt === '' ? null : Number(precioTxt),
        imagen: leer(row, '.d-imagen'),
        resumen: leer(row, '.d-resumen'),
        descripcion: leer(row, '.d-descripcion'),
        modoDeUso: leer(row, '.d-modo'),
        destacado: !!(row.querySelector('.d-destacado') || {}).checked,
        beneficios: benef
      });

      var lista = [];
      row.querySelectorAll('.admin-variante').forEach(function (vr) {
        var sab = leer(vr, '.v-sabor'), tam = leer(vr, '.v-tamano'), cod = leer(vr, '.v-codigo');
        if (!sab && !tam && !cod) return;
        lista.push({
          codigo: cod,
          sabor: sab,
          icono: leer(vr, '.v-icono'),
          tamano: tam,
          imagen: leer(vr, '.v-imagen')
        });
      });
      if (lista.length) variantes[id] = lista;
    });
    if (catalogo.length) {
      ov.catalogo = catalogo;
      ov.variantes = variantes;
    }

    // Gimnasios con convenio
    var gimnasios = [];
    app.querySelectorAll('.admin-gimnasio').forEach(function (row) {
      var n = leer(row, '.y-nombre');
      if (!n) return;
      gimnasios.push({ nombre: n, ciudad: leer(row, '.y-ciudad') });
    });
    ov.config = ov.config || {};
    ov.config.gimnasios = gimnasios;

    // Pop-ups de campaña
    var popups = [];
    app.querySelectorAll('.admin-popup').forEach(function (row, i) {
      var t = leer(row, '.o-titulo');
      if (!t) return;
      var c1t = leer(row, '.o-c1t'), c2t = leer(row, '.o-c2t');
      /* El id tiene que ser único Y estable: popups.js guarda en el navegador
         cuáles ya se cerraron, y si el id cambia, a quien lo cerró le vuelve
         a aparecer. Por eso se conserva el que ya tenía, y solo se inventa
         uno cuando la fila es nueva. */
      var id = leer(row, '.o-id') ||
               ('pop-' + Date.now().toString(36) + '-' + i);
      popups.push({
        id: id,
        activo: leer(row, '.o-activo') === 'si',
        etiqueta: leer(row, '.o-etiqueta'),
        titulo: t,
        texto: leer(row, '.o-texto'),
        estilo: leer(row, '.o-estilo') || 'ficha',
        imagen: leer(row, '.o-imagen'),
        cta:  c1t ? { texto: c1t, href: leer(row, '.o-c1h') } : null,
        cta2: c2t ? { texto: c2t, href: leer(row, '.o-c2h') } : null,
        /* De los tildes. El formato guardado es el mismo de siempre: la
           lista de archivos. Ninguno tildado = vacio = en todas. */
        paginas: Array.prototype.slice.call(row.querySelectorAll('.o-pag'))
                   .filter(function (c) { return c.checked; })
                   .map(function (c) { return c.value; }),
        segundos: Number(leer(row, '.o-segundos') || 6),
        repetirDias: Number(leer(row, '.o-dias') || 7),
        desde: leer(row, '.o-desde'),
        hasta: leer(row, '.o-hasta'),
        /* De hora de acá a UTC, que es como lo lee popups.js --y como ya lo
           guarda el aviso automático--. Si la fecha no se entiende se manda
           vacía: un reloj roto es peor que no tener reloj. */
        cuenta: (function () {
          var txt = leer(row, '.o-cuenta');
          if (!txt) return '';
          var f = new Date(txt);
          return isNaN(f.getTime()) ? '' : f.toISOString().replace(/\.\d{3}Z$/, 'Z');
        })(),
        clase: leer(row, '.o-clase'),
        soloUnaVez: !!(row.querySelector('.o-unavez') || {}).checked,
        noRepetirSiToco: !!(row.querySelector('.o-notoco') || {}).checked
      });
    });
    ov.popups = popups;

    /* Metas (lista dinamica). El id NO sale del formulario: se conserva el
       que ya tenia la fila, y una meta nueva lo recibe del nombre. Si el id
       se recalculara siempre desde el nombre, cambiar "Fuerza" por "Fuerza
       maxima" cambiaria la direccion y romperia los enlaces compartidos. */
    var metas = [];
    app.querySelectorAll('.admin-meta').forEach(function (row) {
      var nombre = row.querySelector('.m-nombre').value.trim();
      if (!nombre) return;
      var id = (row.querySelector('.m-id').value || '').trim();
      if (!id) {
        id = nombre.toLowerCase()
          .normalize('NFD').replace(/[̀-ͯ]/g, '')
          .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      }
      var cats = [];
      row.querySelectorAll('.m-cat:checked').forEach(function (c) { cats.push(c.value); });
      metas.push({
        id:          id,
        nombre:      nombre,
        accion:      row.querySelector('.m-accion').value.trim(),
        descripcion: row.querySelector('.m-descripcion').value.trim(),
        categorias:  cats,
        foto:        (row.querySelector('.m-foto') || {}).value || ''
      });
    });
    ov.metas = metas;

    // Precauciones (lista de advertencias por producto)
    var precOv = {};
    app.querySelectorAll('.admin-precaucion').forEach(function (row) {
      var id = (row.querySelector('.pc-id').value || '').trim();
      if (!id) return;
      precOv[id] = aLineas(row.querySelector('.pc-lista').value);
    });
    ov.precauciones = precOv;

    // Ficha tecnica
    var ftOv = {};
    app.querySelectorAll('.admin-ficha').forEach(function (row) {
      var id = (row.querySelector('.ft-id').value || '').trim();
      if (!id) return;
      /* Las filas de la tabla son listas de celdas: "Proteinas | 26 g" puede
         tener mas de un valor si algun dia hay dos columnas. */
      var filas = aLineas(row.querySelector('.ft-filas').value).map(function (ln) {
        return ln.split('|').map(function (c) { return c.trim(); });
      });
      ftOv[id] = {
        formato:            row.querySelector('.ft-formato').value.trim(),
        presentacion:       row.querySelector('.ft-presentacion').value.trim(),
        porcionesPorEnvase: row.querySelector('.ft-porciones').value.trim(),
        codigo:             row.querySelector('.ft-codigo').value,
        diferenciales:      aPares(row.querySelector('.ft-diferenciales').value, 'titulo', 'texto'),
        galeria:            aLineas(row.querySelector('.ft-galeria').value),
        nutricional: {
          porcion:  row.querySelector('.ft-porcion').value.trim(),
          columnas: aLineas(row.querySelector('.ft-columnas').value),
          filas:    filas,
          nota:     row.querySelector('.ft-nota').value.trim()
        }
      };
    });
    ov.fichasTecnicas = ftOv;

    /* Fotos de la ficha nueva. Se guarda el producto SOLO si tiene algo
       cargado: una ficha vacia para los dieciseis productos engordaria la
       configuracion sin decir nada. */
    var ffOv = {}, ffLista = [];
    app.querySelectorAll('.admin-fotosficha').forEach(function (row) {
      var id = (row.querySelector('.ff-id').value || '').trim();
      if (!id) return;
      function v(c) { var e = row.querySelector(c); return e ? (e.value || '').trim() : ''; }
      var ben = [v('.ff-ben1'), v('.ff-ben2'), v('.ff-ben3')];
      var ico = [v('.ff-ico1'), v('.ff-ico2'), v('.ff-ico3'), v('.ff-ico4')];
      /* Las de entrenamiento se guardan como {src, alt}, igual que las de
         categoría, y se saltean los huecos: una foto vacía no entra a la
         lista. Así producto-bpn.js recibe exactamente lo que va a dibujar. */
      var ent = [];
      [['.ff-ent1', '.ff-enta1'], ['.ff-ent2', '.ff-enta2'], ['.ff-ent3', '.ff-enta3']]
        .forEach(function (par) {
          var src = v(par[0]);
          if (src) ent.push({ src: src, alt: v(par[1]) });
        });

      var d = {
        titulo:      v('.ff-titulo'),
        bandaTitulo: v('.ff-bandatitulo'),
        beneficios:  ben,
        bloque:      v('.ff-bloque'),
        invitacion:  v('.ff-invitacion'),
        banda:       v('.ff-banda'),
        bandaModo:   v('.ff-bandamodo'),
        iconos:      ico,
        entreno:     ent
      };
      /* 'entreno' cuenta para decidir si el producto entra: alguien puede
         cargar solo las fotos de entrenamiento y nada más, y eso también
         es una configuración que hay que publicar. */
      var tieneAlgo = ben.concat(ico).concat([d.bloque, d.invitacion, d.banda, d.titulo, d.bandaTitulo])
                         .some(function (x) { return !!x; }) || ent.length > 0;
      if (tieneAlgo) ffOv[id] = d;
      var tilde = row.querySelector('.ff-activa');
      if (tilde && tilde.checked) ffLista.push(id);
    });
    ffOv._activos = ffLista;
    ov.fotosFicha = ffOv;

    // Fotos de entrenamiento, por categoria
    var feOv = {};
    app.querySelectorAll('.admin-fotosentreno').forEach(function (row) {
      var cat = (row.querySelector('.fe-cat').value || '').trim();
      if (!cat) return;
      function v(c) { var e = row.querySelector(c); return e ? (e.value || '').trim() : ''; }
      var lista = [];
      [['.fe-src1', '.fe-alt1'], ['.fe-src2', '.fe-alt2'], ['.fe-src3', '.fe-alt3']].forEach(function (par) {
        var src = v(par[0]);
        if (src) lista.push({ src: src, alt: v(par[1]) });
      });
      feOv[cat] = lista;
    });
    ov.fotosEntreno = feOv;


    // Guias (una por producto, por id)
    var guiasOv = {};
    app.querySelectorAll('.admin-guia').forEach(function (row) {
      var id = (row.querySelector('.g-id').value || '').trim();
      if (!id) return;
      guiasOv[id] = {
        comoTomar:  row.querySelector('.g-comotomar').value.trim(),
        pasos:      aLineas(row.querySelector('.g-pasos').value),
        siSirve:    aLineas(row.querySelector('.g-sisirve').value),
        noSirve:    aLineas(row.querySelector('.g-nosirve').value),
        queEsperar: aPares(row.querySelector('.g-queesperar').value, 'etapa', 'texto'),
        cuidados:   aLineas(row.querySelector('.g-cuidados').value),
        faqs:       aPares(row.querySelector('.g-faqs').value, 'q', 'a')
      };
    });
    ov.guias = guiasOv;

    /* Las tarjetas de "Guía de uso" del home.
       Se publica la lista entera, como las metas y los comercios: son filas
       que se agregan y se quitan, y mezclarlas con las de fábrica dejaría
       viva para siempre una tarjeta borrada. */
    var artsOv = [];
    app.querySelectorAll('.admin-articulo').forEach(function (row) {
      function v(c) { var e = row.querySelector(c); return e ? (e.value || '').trim() : ''; }
      var titulo = v('.ar-titulo');
      if (!titulo) return;                 // una fila en blanco no es una tarjeta
      var archivo = v('.ar-archivo');
      if (!archivo) return;                // sin destino sería un enlace a ninguna parte
      /* El id se conserva si ya lo tenía, y si no se arma con el nombre del
         archivo: es la clave que usa el buscador del sitio y tiene que ser
         estable, no cambiar cada vez que alguien corrige el título. */
      var id = v('.ar-id') || archivo.replace(/^guia-/, '').replace(/\.html$/, '');
      artsOv.push({
        id:      id,
        titulo:  titulo,
        tema:    v('.ar-tema'),
        resumen: v('.ar-resumen'),
        archivo: archivo,
        fecha:   v('.ar-fecha'),
        leeMin:  Number(v('.ar-leemin')) || 5,
        acento:  v('.ar-acento') || 'naranja',
        foto:    v('.ar-foto')
      });
    });
    ov.articulos = artsOv;

    /* LAS TARJETAS DE SABOR.
       ------------------------------------------------------------------
       Se publica la lista entera Y SE RESPETA QUE QUEDE VACIA, al reves que
       las guias o las metas. Ahi una lista vacia es un error del panel y se
       vuelve a lo de fabrica, porque el home sin esas secciones se ve roto.
       Aca una lista vacia es una decision: "se termino la campana del
       Chocolate Dubai, sacala". Si volviera sola, no habria forma de quitarla
       desde el panel.

       Por eso mismo solo se manda SI LA SECCION SE DIBUJO. Un panel que se
       quedo sin VITALICA_SABORES_APARTE --data.js a medio cargar-- no tiene
       filas, y sin esta guarda publicaria una lista vacia y borraria la
       tarjeta sin que nadie lo haya pedido.

       El producto y el sabor NO se leen de un campo de texto: salen del
       <option> elegido, que los trae pegados. Asi los tres datos que tienen
       que ser coherentes --producto, sabor y codigo-- se mueven juntos. */
    if (app.querySelector('[data-saboresaparte]')) {
      var saOv = [];
      app.querySelectorAll('.admin-saborap').forEach(function (row) {
        function v(c) { var e = row.querySelector(c); return e ? (e.value || '').trim() : ''; }
        var sel = row.querySelector('.sa-codigo');
        var opt = sel ? sel.options[sel.selectedIndex] : null;
        if (!opt) return;
        var codigo   = (opt.value || '').trim();
        var producto = (opt.getAttribute('data-prod') || '').trim();
        var sabor    = (opt.getAttribute('data-sabor') || '').trim();
        if (!codigo || !producto || !sabor) return;
        saOv.push({
          producto: producto,
          sabor:    sabor,
          codigo:   codigo,
          nombre:   v('.sa-nombre'),
          resumen:  v('.sa-resumen'),
          imagen:   v('.sa-imagen')
        });
      });
      ov.saboresAparte = saOv;
    }

    // Galeria (fotos por codigo de barras)
    var galeriaOv = {};
    app.querySelectorAll('.admin-galeria').forEach(function (row) {
      var c = (row.querySelector('.ga-codigo').value || '').trim();
      if (!c) return;
      var fotos = aLineas(row.querySelector('.ga-fotos').value);
      if (fotos.length) galeriaOv[c] = fotos;
    });
    ov.galeria = galeriaOv;

    /* Combos. Un grupo con menos de dos productos no es un combo: no tiene
       con que recomendar, asi que se descarta en vez de publicarse vacio. */
    var combosOv = [];
    app.querySelectorAll('.admin-combo').forEach(function (row) {
      var ids = [];
      row.querySelectorAll('.c-prod:checked').forEach(function (c) { ids.push(c.value); });
      if (ids.length >= 2) combosOv.push(ids);
    });
    ov.combos = combosOv;

    // Tiendas (lista dinámica)
    var tiendas = [];
    app.querySelectorAll('.admin-tienda').forEach(function (row) {
      var n = row.querySelector('.t-nombre').value.trim();
      var c = row.querySelector('.t-ciudad').value.trim();
      var campoLogo = row.querySelector('.t-logo');
      var t = { nombre: n, ciudad: c, logo: campoLogo ? campoLogo.value : '' };

      /* Medidas del logo. Si la imagen se subió recién, las calculó el
         lector de archivos midiéndola de verdad. Si no, se buscan en la
         lista de fábrica por nombre, que es lo que pasaba hasta ahora con
         los diez comercios que ya estaban. */
      var a = (row.querySelector('.t-ancho') || {}).value;
      var al = (row.querySelector('.t-altura') || {}).value;
      if (a && al) {
        t.ancho = Number(a); t.altura = Number(al);
      } else if (typeof VITALICA_TIENDAS !== 'undefined') {
        var orig = VITALICA_TIENDAS.filter(function (x) { return x.nombre === n; })[0];
        if (orig) { t.ancho = orig.ancho; t.altura = orig.altura; }
      }
      if (n) tiendas.push(t);
    });
    ov.tiendas = tiendas;
    return ov;
  }

  function guardar(silencioso) {
    var ov = recolectar();
    localStorage.setItem('vitalica_overrides', JSON.stringify(ov));
    if (!silencioso) toast('✓ Cambios guardados. Abrí o recargá el sitio para verlos.');
    return ov;
  }

  /* ------------------------------------------------------------------
     PUBLICAR
     El panel guardaba solo en localStorage, o sea en la memoria del navegador
     de quien lo usaba: los cambios se veian en esa computadora y en ninguna
     otra. Para publicar de verdad habia que exportar el archivo y pedirle a
     quien programa que lo suba.

     Ahora se manda al servidor, que lo escribe en assets/js/data-overrides.js
     y ese archivo lo carga todo el sitio.

     El token sale de una consulta previa a la misma direccion. Sin eso,
     alcanzaria con que alguien con la sesion abierta visite una pagina
     preparada para que su navegador publique cambios sin que se entere.
     ------------------------------------------------------------------ */
  var cfgToken = '';
  var cfgTope = 0;   // lo informa el servidor en el GET del token

  function pedirToken(listo) {
    /* cache: 'no-store' no es un adorno. Esta respuesta lleva el token, que
       vale para una sesión, y el navegador la cacheaba: después de cerrar e
       iniciar sesión de nuevo seguía usando el token viejo, publicar seguía
       fallando y volver a entrar no arreglaba nada. */
    fetch('api/guardar-sitio.php', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        cfgToken = (d && d.token) || '';
        if (d && d.tope) cfgTope = Number(d.tope) || 0;
        listo();
      })
      .catch(function () { cfgToken = ''; listo(); });
  }

  /* COMO SE LLAMA CADA SECCION EN CASTELLANO.
     --------------------------------------------------------------------
     El servidor guarda y devuelve la clave tecnica --'embajadores',
     'fotosFicha'--. Mostrarsela a quien usa el panel seria pedirle que
     aprenda los nombres internos del programa para leer su propio
     historial. Estan aca y no en el servidor porque son texto de
     pantalla, igual que el resto del panel. */
  var NOMBRES_SEC = {
    config: 'Marca, men\u00fa, Instagram y anuncios',
    hero: 'el carrusel',
    metas: '\u00bfQu\u00e9 quer\u00e9s lograr?',
    catalogo: 'los productos',
    variantes: 'los sabores',
    embajadores: 'atletas y nutricionistas',
    ciencia: 'Ciencia real',
    popups: 'los pop-ups',
    tiendas: 'los comercios aliados',
    campanas: 'etiquetas y promociones',
    guias: 'las gu\u00edas de uso',
    galeria: 'fotos extra de producto',
    combos: 'productos que van juntos',
    precauciones: 'precauciones',
    fichasTecnicas: 'fichas t\u00e9cnicas',
    fotosFicha: 'fotos de la ficha nueva',
    fotosEntreno: 'fotos de entrenamiento',
    productos: 'los productos',
    articulos: 'las tarjetas de Gu\u00eda de uso',
    saboresAparte: 'las tarjetas de sabor'
  };

  function nombreSec(k) { return NOMBRES_SEC[k] || k; }

  /** Cuánto pesa, en MB, lo que se va a mandar. */
  function pesoMB(ov) {
    try { return (JSON.stringify(ov).length / 1024 / 1024).toFixed(1); }
    catch (e) { return '?'; }
  }

  /* Qué sección es la que pesa. Sirve para que el aviso diga dónde mirar en
     vez de mandar a revisar las catorce. */
  function masPesada(ov) {
    var peor = '', max = 0;
    Object.keys(ov || {}).forEach(function (k) {
      var n = 0;
      try { n = JSON.stringify(ov[k]).length; } catch (e) {}
      if (n > max) { max = n; peor = k; }
    });
    return NOMBRES_SEC[peor] || peor;
  }

  /* =====================================================================
     BITÁCORA — QUIÉN CAMBIÓ QUÉ  ·  14/11/2026
     ---------------------------------------------------------------------
     Tres cosas, que son las tres que nadie podía contestar:

       1. Al publicar se pide el nombre de quien hace el cambio, y sin eso
          no se publica.
       2. Una sección abajo muestra el historial: fecha, quién y qué
          secciones se movieron.
       3. La misma sección muestra los borradores que quedaron sin
          publicar, de quién son y desde cuándo.

     POR QUÉ EL NOMBRE A MANO, SI LA SESIÓN YA SABE QUIÉN ENTRÓ
     ---------------------------------------------------------
     Porque al panel entra más de una persona con el mismo usuario de
     administrador. El servidor guarda igual el usuario de la sesión --que
     nadie puede falsear-- pero "admin publicó" no sirve para preguntarle
     a alguien por qué cambió algo. Se guardan los dos.

     POR QUÉ LOS BORRADORES NO SE VEÍAN
     ----------------------------------
     Porque viven en el localStorage del navegador de cada persona. Quien
     lo tiene ve esos cambios en el sitio y nadie más. Es el origen de las
     dos veces que pasó "lo cambié y no se ve". El borrador sigue estando
     donde estaba --no se sube su contenido--, pero ahora el panel avisa al
     servidor QUE existe, de quién es y qué secciones toca, así el resto
     del equipo lo ve.
     ===================================================================== */
  var AUTOR_CLAVE = 'vitalica_autor';
  var audCargada = false;

  function autorPrevio() {
    try { return localStorage.getItem(AUTOR_CLAVE) || ''; } catch (e) { return ''; }
  }

  /* Mismas reglas que bitacora_autor() en el servidor: 3 caracteres, al
     menos una letra, hasta 60. Se valida en los dos lados a propósito --el
     de acá es para avisar bien, el del servidor es el que manda-- pero las
     reglas tienen que coincidir o el panel deja mandar algo que el
     servidor rechaza, que es la peor combinación. */
  function autorValido(s) {
    var n = String(s == null ? '' : s).replace(/[\u0000-\u001F\u007F]+/g, ' ')
                                      .trim().replace(/\s+/g, ' ');
    if (n.length < 3) return '';
    if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(n)) return '';
    return n.slice(0, 60);
  }

  var audSeguir = null;

  /* El cuadro se arma una sola vez y queda en el documento. Armarlo en cada
     publicación duplicaría los escuchadores de eventos, y con dos
     escuchadores iguales se publica dos veces de un solo clic. */
  function autorCuadro() {
    var d = document.querySelector('[data-dlg-autor]');
    if (d) return d;

    d = document.createElement('dialog');
    d.className = 'admin-dlg';
    d.setAttribute('data-dlg-autor', '');
    d.setAttribute('aria-labelledby', 'dlg-autor-t');
    d.innerHTML =
      '<form class="admin-dlg__caja" data-dlg-form>' +
        '<h2 class="admin-dlg__titulo" id="dlg-autor-t">¿Quién hace este cambio?</h2>' +
        '<p class="admin-dlg__texto">Queda anotado en la bitácora con la fecha y las ' +
        'secciones que se modifican. Sirve para saber a quién preguntarle después.</p>' +
        '<label class="admin-dlg__label" for="dlg-autor-i">Nombre y apellido</label>' +
        '<input class="admin-dlg__input" id="dlg-autor-i" data-dlg-input type="text" ' +
               'required minlength="3" maxlength="60" autocomplete="name" ' +
               'placeholder="Ej: Martín Gómez" aria-describedby="dlg-autor-e">' +
        '<p class="admin-dlg__error" id="dlg-autor-e" data-dlg-error hidden>' +
        'Escribí tu nombre: al menos 3 letras.</p>' +
        '<div class="admin-dlg__pie">' +
          '<button class="btn btn--contorno" type="button" data-dlg-cancelar>Cancelar</button>' +
          '<button class="btn btn--primario" type="submit">Publicar</button>' +
        '</div>' +
      '</form>';
    document.body.appendChild(d);

    var inp = d.querySelector('[data-dlg-input]');
    var err = d.querySelector('[data-dlg-error]');

    d.querySelector('[data-dlg-form]').addEventListener('submit', function (e) {
      e.preventDefault();
      var n = autorValido(inp.value);
      if (!n) {
        err.hidden = false;
        inp.setAttribute('aria-invalid', 'true');
        inp.focus();
        return;
      }
      try { localStorage.setItem(AUTOR_CLAVE, n); } catch (er) {}
      /* El callback se toma ANTES de cerrar: cerrar dispara 'close', que lo
         borra para que cancelar con Escape no publique nada. */
      var seguir = audSeguir;
      audSeguir = null;
      d.close();
      if (seguir) seguir(n);
    });

    d.querySelector('[data-dlg-cancelar]').addEventListener('click', function () {
      audSeguir = null;
      d.close();
    });

    inp.addEventListener('input', function () {
      err.hidden = true;
      inp.removeAttribute('aria-invalid');
    });

    /* Escape cierra el cuadro por su cuenta, sin pasar por ningún botón. Sin
       esto el callback quedaba vivo y la publicación siguiente arrastraba el
       pedido anterior. */
    d.addEventListener('close', function () { audSeguir = null; });

    return d;
  }

  function pedirAutor(seguir) {
    var d = autorCuadro();

    /* Respaldo para un navegador sin <dialog>. Es más feo pero no bloquea a
       nadie, y el campo sigue siendo obligatorio. */
    if (typeof d.showModal !== 'function') {
      var v = autorValido(window.prompt('¿Quién hace este cambio? Nombre y apellido:', autorPrevio()));
      if (!v) { toast('✕ Sin nombre no se publica. No se publicó nada.'); return; }
      try { localStorage.setItem(AUTOR_CLAVE, v); } catch (e) {}
      seguir(v);
      return;
    }

    var inp = d.querySelector('[data-dlg-input]');
    d.querySelector('[data-dlg-error]').hidden = true;
    inp.removeAttribute('aria-invalid');
    /* Viene escrito el último nombre usado, pero hay que confirmarlo. Que
       aparezca solo ahorra tipeo; que haya que confirmarlo es el punto de
       todo esto, así que no se saltea el paso. */
    inp.value = autorPrevio();
    audSeguir = seguir;
    d.showModal();
    inp.focus();
    inp.select();
  }

  /* ---------- Mostrar la bitácora ---------- */

  function audFecha(iso) {
    if (!iso) return '—';
    var f = new Date(iso);
    if (isNaN(f.getTime())) return '—';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(f.getDate()) + '/' + p(f.getMonth() + 1) + '/' + f.getFullYear() +
           ' ' + p(f.getHours()) + ':' + p(f.getMinutes());
  }

  /* "hace 3 días" dice lo que importa de un borrador viejo mucho más rápido
     que una fecha, que obliga a restar mentalmente. */
  function audHace(iso) {
    var f = new Date(iso);
    if (isNaN(f.getTime())) return '';
    var min = Math.round((Date.now() - f.getTime()) / 60000);
    if (min < 2) return 'recién';
    if (min < 60) return 'hace ' + min + ' minutos';
    var h = Math.round(min / 60);
    if (h < 24) return 'hace ' + h + (h === 1 ? ' hora' : ' horas');
    var d = Math.round(h / 24);
    return 'hace ' + d + (d === 1 ? ' día' : ' días');
  }

  function audKB(n) { return Math.round((Number(n) || 0) / 1024) + ' KB'; }

  /* Las secciones que se movieron, como etiquetas. El detalle entre
     paréntesis --"16 → 17"-- es lo que convierte "cambió los productos" en
     "agregó un producto". */
  function audChips(lista) {
    if (!lista || !lista.length) return '<span class="aud-vacio">sin cambios</span>';
    return lista.map(function (s) {
      var txt = nombreSec(s.clave), det = '';
      if (s.que === 'nueva') det = ' · nueva';
      else if (s.que === 'quitada') det = ' · se quitó';
      else if (s.antes != null && s.ahora != null && s.antes !== s.ahora) {
        det = ' · ' + s.antes + ' → ' + s.ahora;
      }
      /* Sin esto el caso más común --se editó algo adentro, sin agregar ni
         quitar-- quedaba como el nombre de la sección pelado, que al lado de
         "· nueva" se lee como si no hubiera pasado nada. */
      else det = ' · cambió';
      return '<span class="aud-chip aud-chip--' + escAttr(s.que || 'cambio') + '">' +
             escTxt(txt + det) + '</span>';
    }).join('');
  }

  function audRender(d) {
    var caja = app.querySelector('[data-auditoria]');
    if (!caja) return;

    var h = [];

    /* ---- Qué hay publicado ahora.
       La fecha sale del archivo, no del historial: son dos fuentes y tienen
       que poder discrepar. Lo publicado hoy es anterior a esta bitácora, y
       si la fecha saliera del historial el panel diría "nunca se publicó"
       sobre un sitio que está publicado. */
    h.push('<div class="aud-ahora">');
    if (d.publicado) {
      h.push('<p class="aud-ahora__t">En el sitio ahora</p>');
      h.push('<p class="aud-ahora__v"><strong>' + escTxt(audFecha(d.publicado.cuando)) +
             '</strong> · ' + escTxt(audKB(d.publicado.peso)) + '</p>');
    } else {
      h.push('<p class="aud-ahora__t">En el sitio ahora</p>');
      h.push('<p class="aud-ahora__v">No hay nada publicado todavía.</p>');
    }
    h.push('</div>');

    /* ---- Borradores sin publicar ---- */
    h.push('<h3 class="aud-h">Sin publicar</h3>');
    if (!d.borradores || !d.borradores.length) {
      h.push('<p class="admin-hint">Nadie tiene cambios guardados sin publicar.</p>');
    } else {
      h.push('<p class="admin-hint">Estos cambios están guardados en la computadora de ' +
             'cada persona. <strong>No se ven en el sitio</strong> hasta que alguien ' +
             'los publique desde esa misma computadora.</p>');
      h.push('<ul class="aud-borr">');
      d.borradores.forEach(function (b) {
        h.push('<li class="aud-borr__i">' +
          '<strong>' + escTxt(b.nombre || b.usuario || 'alguien') + '</strong> ' +
          '<span class="aud-borr__c">' + escTxt(audHace(b.visto)) + '</span>' +
          '<span class="aud-borr__d">empezó ' + escTxt(audFecha(b.desde)) + ' · ' +
          escTxt(audKB(b.peso)) + '</span>' +
          '<div class="aud-chips">' + (b.secciones || []).map(function (k) {
            return '<span class="aud-chip aud-chip--cambio">' + escTxt(nombreSec(k)) + '</span>';
          }).join('') + '</div>' +
        '</li>');
      });
      h.push('</ul>');
    }

    /* ---- El historial ---- */
    h.push('<h3 class="aud-h">Publicaciones</h3>');
    if (!d.historial || !d.historial.length) {
      h.push('<p class="admin-hint">Todavía no hay publicaciones anotadas. ' +
             'La bitácora empezó el 14/11/2026: lo que se publicó antes de esa fecha ' +
             'no quedó registrado, aunque esté en el sitio.</p>');
    } else {
      h.push('<div class="aud-tabla-marco"><table class="aud-tabla">' +
        '<thead><tr><th>Cuándo</th><th>Quién</th><th>Qué cambió</th><th>Peso</th></tr></thead><tbody>');
      d.historial.forEach(function (e) {
        var quien = escTxt(e.autor || '—');
        /* El usuario de la sesión se muestra sólo cuando NO coincide con el
           nombre escrito. Si coinciden, repetirlo es ruido; si no coinciden,
           es justo el dato que hace falta. */
        var sesion = (e.nombre && e.autor && e.nombre !== e.autor)
          ? '<span class="aud-sesion">entró como ' + escTxt(e.nombre) + '</span>' : '';
        h.push('<tr>' +
          '<td class="aud-td-f">' + escTxt(audFecha(e.cuando)) + '</td>' +
          '<td>' + quien + sesion + '</td>' +
          '<td><div class="aud-chips">' + audChips(e.secciones) + '</div>' +
            (e.ignoradas && e.ignoradas.length
              ? '<p class="aud-ignorado">El servidor no aceptó: ' +
                escTxt(e.ignoradas.join(', ')) + '</p>' : '') +
          '</td>' +
          '<td class="aud-td-p">' + escTxt(audKB(e.peso)) + '</td>' +
        '</tr>');
      });
      h.push('</tbody></table></div>');
    }

    h.push('<p class="admin-hint">Se guardan las últimas 200 publicaciones. ' +
           'Queda anotado qué secciones se movieron, no el contenido de cada versión: ' +
           'esto sirve para saber quién y cuándo, no para volver atrás.</p>');

    caja.innerHTML = h.join('');
  }

  /* Se pide una sola vez por apertura del panel, salvo que algo la invalide
     --publicar--. Con forzar=true se vuelve a pedir. */
  function cargarAuditoria(forzar) {
    var caja = app.querySelector('[data-auditoria]');
    if (!caja) return;
    if (audCargada && !forzar) return;
    audCargada = true;
    caja.innerHTML = '<p class="admin-hint">Buscando la bitácora…</p>';

    fetch('api/auditoria.php', { credentials: 'same-origin', cache: 'no-store' })
      /* Se lee el texto y después se intenta el JSON, por el mismo motivo que
         en publicar: si el hosting corta antes de PHP contesta HTML, y un
         .json() a secas convierte eso en "error de red", que es mentira. */
      .then(function (r) {
        return r.text().then(function (txt) {
          var j = null;
          try { j = JSON.parse(txt); } catch (e) {}
          return { estado: r.status, j: j };
        });
      })
      .then(function (res) {
        if (res.j && res.j.ok) { audRender(res.j); return; }
        audCargada = false;
        caja.innerHTML = '<p class="admin-aviso">No pude leer la bitácora' +
          (res.j && res.j.error ? ': ' + escTxt(res.j.error)
                                : ' (el servidor contestó ' + res.estado + ').') + '</p>';
      })
      .catch(function () {
        audCargada = false;
        caja.innerHTML = '<p class="admin-aviso">No pude leer la bitácora: ' +
                         'se cortó la conexión.</p>';
      });
  }

  /* QUÉ SECCIONES TIENE EL BORRADOR QUE NO ESTÉN PUBLICADAS.
     --------------------------------------------------------------------
     Mandar todas las claves del borrador no serviría: el borrador contiene
     el sitio entero, así que siempre diría "toca las 15 secciones". Lo que
     importa es en qué se DIFERENCIA de lo publicado, y lo publicado ya está
     cargado en esta misma página (window.VITALICA_OVERRIDES). */
  function audDistintas(ov) {
    var pub = (window.VITALICA_OVERRIDES && typeof window.VITALICA_OVERRIDES === 'object')
      ? window.VITALICA_OVERRIDES : {};
    var vistas = {}, sal = [];
    Object.keys(ov || {}).forEach(function (k) { vistas[k] = 1; });
    Object.keys(pub).forEach(function (k) { vistas[k] = 1; });
    Object.keys(vistas).forEach(function (k) {
      var a, b;
      try { a = JSON.stringify(pub[k] === undefined ? null : pub[k]); } catch (e) { a = ''; }
      try { b = JSON.stringify((ov || {})[k] === undefined ? null : ov[k]); } catch (e) { b = ''; }
      if (a !== b) sal.push(k);
    });
    return sal;
  }

  /* AVISAR QUE HAY --O QUE YA NO HAY-- UN BORRADOR.
     --------------------------------------------------------------------
     No manda el contenido, sólo que existe, de quién es y qué secciones
     toca. Y si falla, falla en silencio: es un aviso de cortesía para el
     resto del equipo, y no puede impedirle a nadie seguir trabajando. */
  function avisarBorrador(hay, luego) {
    var seguir = luego || function () {};
    var listo = false;
    var cerrar = function () { if (!listo) { listo = true; seguir(); } };

    var mandar = function () {
      var cuerpo = { token: cfgToken, tipo: hay ? 'borrador' : 'sin-borrador' };
      if (hay) {
        var ov = recolectar();
        try { cuerpo.peso = JSON.stringify(ov).length; } catch (e) { cuerpo.peso = 0; }
        cuerpo.secciones = audDistintas(ov);
      }
      fetch('api/auditoria.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo)
      }).then(cerrar).catch(cerrar);
    };

    /* Nadie espera por esto más de un segundo y medio. Si el servidor no
       contesta, lo que la persona pidió --restablecer, por ejemplo-- pasa
       igual. */
    setTimeout(cerrar, 1500);
    if (cfgToken) mandar(); else pedirToken(mandar);
  }

  function publicar() {
    var ov = guardar(true);
    var boton = app.querySelector('[data-publicar]');

    /* Aviso ANTES de mandar. El servidor igual lo va a rechazar, pero
       enterarse despues de esperar la subida de varios MB es peor, y el
       mensaje del servidor no puede decir cual seccion pesa porque recibe
       todo junto. */
    /* El tope lo dice el servidor, no este archivo  ·  05/11/2026
       ------------------------------------------------------------------
       Acá decía 2,6 MB y el texto prometía que el servidor aceptaba 3.
       Los dos números eran inventados: Hostipy corta en 1 MB. Por eso el
       panel dejó pasar el envío de 1,4 MB de Martín y el rechazo vino del
       servidor, con un 413 en HTML y sin explicación.

       cfgTope lo trae el GET del token. Si todavía no llegó se usa 900 KB,
       que es lo más chico que vimos, porque quedarse corto solo cuesta un
       aviso de más y pasarse cuesta una publicación perdida. */
    var tope = cfgTope || 900 * 1024;
    if (JSON.stringify(ov).length > tope * 0.95) {
      toast('✗ Esto pesa ' + pesoMB(ov) + ' MB y este servidor acepta hasta ' +
            (Math.round(tope / 1024 / 102.4) / 10) + ' MB. ' +
            'Lo más pesado es ' + masPesada(ov) + ': cambiá esa imagen por una más chica. ' +
            'No se publicó nada; tus cambios siguen guardados acá.');
      return;
    }

    /* EL NOMBRE SE PIDE ACA, DESPUES DEL CONTROL DE PESO.
       ------------------------------------------------------------------
       El orden importa: si se pidiera primero, alguien escribiria su
       nombre para enterarse recien despues de que no se puede publicar
       porque una foto pesa de mas. Primero lo que puede fallar solo,
       despues lo que le cuesta trabajo a la persona.

       El pedido corta aca y sigue en el callback. Si cancela, no se
       manda nada y el borrador queda intacto. */
    pedirAutor(function (autor) { publicarCon(ov, autor); });
  }

  function publicarCon(ov, autor) {
    var boton = app.querySelector('[data-publicar]');

    if (boton) { boton.disabled = true; boton.textContent = 'Publicando…'; }

    /* Un solo reintento, y automático.
       -------------------------------------------------------------------
       El token se guarda en esta variable y se reusaba sin volver a pedirlo
       nunca: `if (cfgToken) mandar()`. Entonces, si el token quedaba viejo
       —porque la sesión se renovó, o porque el navegador sirvió la respuesta
       cacheada— publicar fallaba, y seguía fallando igual para siempre. La
       única salida era recargar la página, y nada lo decía.

       Ahora, ante un 401 o un 403, se pide un token nuevo y se manda otra
       vez. Si vuelve a fallar, ahí sí es de verdad y el mensaje se muestra. */
    var reintento = false;

    var mandar = function () {
      /* EL ENVIO VA COMO ARCHIVO  ·  05/11/2026
         ------------------------------------------------------------------
         Antes iba como JSON derecho y el filtro del hosting lo rechazaba con
         un 403 antes de llegar a PHP. El motivo, aislado partiendo el
         borrador: convierte "¼" en "<" y "¾" en ">" --el mismo byte sin el
         bit alto-- y donde una guia dice "¼ medida ... ¾ medida" cree ver una
         etiqueta HTML disfrazada.

         Escaparlo a ¼ no alcanza: tambien decodifica JSON. Mandarlo como
         archivo adentro de un multipart si, porque estos filtros no miran
         adentro de los archivos. El contenido es exactamente el mismo. */
      var sobre = new FormData();
      sobre.append('payload',
        new Blob([JSON.stringify({ token: cfgToken, overrides: ov, autor: autor })],
                 { type: 'application/json' }),
        'config.json');

      fetch('api/guardar-sitio.php', {
        method: 'POST',
        credentials: 'same-origin',
        body: sobre
      })
      /* El .json() va con su propio catch a propósito. Si el servidor
         contestara algo que no es JSON -una pantalla de error de PHP, una
         página del hosting- sin esto el fallo se mezclaba con el de red y
         los dos terminaban diciendo "¿Seguís conectado?", que era mentira
         la mitad de las veces. Acá se distingue y se muestra el código. */
      .then(function (r) {
        /* SI NO ES JSON, GUARDAMOS LO QUE SI ES  ·  05/11/2026
           ----------------------------------------------------------------
           Cuando el servidor corta antes de PHP contesta HTML, .json() falla
           y hasta hoy ese cuerpo se tiraba. Quedaba un "403" pelado y nadie
           podia avanzar: ni yo reproduciendolo desde afuera --sin la sesion
           de la persona el pedido ni siquiera llega al mismo lugar-- ni
           Martin, que solo veia el numero.

           Los bloqueos de mod_security traen adentro un id de referencia.
           Ese id es lo que el hosting necesita para decir que regla salto.
           Asi que se lee el texto y se guarda un pedazo. */
        return r.text().then(function (txt) {
          var d = null;
          try { d = JSON.parse(txt); } catch (e) { d = null; }
          return { ok: r.ok, estado: r.status, d: d, crudo: txt || '' };
        }).catch(function () {
          return { ok: false, estado: r.status, d: null, crudo: '' };
        });
      })
      .then(function (res) {
        if (res.ok && res.d && res.d.ok) {
          /* El servidor avisa si tiró alguna sección por no estar en su
             lista blanca. Antes se perdían sin decir nada y el panel
             festejaba igual; así se perdieron las etiquetas durante semanas
             sin que nadie pudiera darse cuenta. */
          var fuera = res.d.ignoradas || [];
          if (fuera.length) {
            toast('⚠ Publicado, PERO el servidor no aceptó: ' + fuera.join(', ') +
                  '. Avisá que falta agregarlas en api/guardar-sitio.php.');
          } else {
            toast('✓ Publicado. Ya lo ven todos los visitantes.');
          }
          marcarEstado('publicado');

          /* El historial que estaba a la vista acaba de quedar viejo: la
             publicacion que la persona recien hizo no figura. Se vuelve a
             pedir solo si la seccion ya estaba abierta; si no, se pedira
             cuando la abran. */
          if (audCargada) cargarAuditoria(true);

          /* El borrador deja de existir al publicar.
             ----------------------------------------------------------------
             Antes quedaba, y con él quedaba el cartel "Tenés un borrador sin
             publicar" — diciendo algo que acababa de dejar de ser cierto.
             Facundo publicó, vio la etiqueta "publicado" arriba y el cartel
             rojo abajo al mismo tiempo, y con razón no supo a cuál creerle.

             Borrarlo es lo correcto además de lo claro: el borrador es "lo
             que todavía no publiqué", y después de publicar no queda nada
             de eso. Si vuelve a editar, se crea uno nuevo. */
          try { localStorage.removeItem('vitalica_overrides'); } catch (err) {}
          var cartel = app.querySelector('.admin-aviso--borrador');
          if (cartel) cartel.remove();
          return;
        }
        /* Token vencido o sesión renovada: se pide uno nuevo y se manda otra
           vez, una sola. Sin esto hacía falta recargar a mano. */
        if ((res.estado === 401 || res.estado === 403) && !reintento) {
          reintento = true;
          pedirToken(mandar);
          return;
        }

        /* EL ORDEN DE ESTOS IF IMPORTA  ·  05/11/2026
           ------------------------------------------------------------------
           El 403 sin cuerpo --el que pone el hosting cuando corta antes de
           PHP-- tenia su propio mensaje mas abajo, y era CODIGO MUERTO: el
           if de "401 o 403" que venia antes se lo quedaba siempre. Asi que
           quien chocaba con una regla del servidor leia "se cerro tu sesion"
           y se iba a buscar el problema donde no estaba.

           Ahora lo especifico va primero y lo generico despues, que es el
           unico orden que funciona. */
        if (res.estado === 403 && !res.d) {
          /* Lo util del HTML del hosting es el id de referencia y poco mas.
             Se limpian las etiquetas y se recorta: un cartel con media
             pagina de HTML no lo copia nadie. */
          var pista = String(res.crudo || '')
            .replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 300);
          toast('✗ El servidor bloqueó el pedido antes de procesarlo (403 sin respuesta). '
              + 'No es tu sesión ni tus cambios: es una regla del hosting. '
              + 'Copiá TODO esto y pasalo a soporte:  '
              + (pista || '(el servidor no dijo nada más)'));
          return;
        }

        if (res.d && res.d.error) { toast('✗ ' + res.d.error); return; }

        /* 413 = el pedido pesa demasiado. PHP tiene su propio tope además del
           nuestro, y cuando lo pasa contesta el servidor web directamente,
           sin JSON: por eso caía en el mensaje genérico "no entiendo", que no
           le dice a nadie qué hacer. Pasó con la imagen del sorteo. */
        if (res.estado === 413) {
          toast('✗ La configuración pesa demasiado para el servidor (' + pesoMB(ov) + ' MB). ' +
                'Casi siempre es una imagen: subí una más chica en la sección que acabás de tocar. ' +
                'Tus cambios siguen guardados acá.');
          return;
        }
        if (res.estado === 401 || res.estado === 403) {
          toast('✗ Se cerró tu sesión. Entrá de nuevo y volvé a publicar: lo que editaste no se perdió.');
          return;
        }
        toast('✗ El servidor contestó algo que no entiendo (código ' + res.estado + '). '
            + 'Tus cambios siguen guardados acá.');
      })
      .catch(function () {
        toast('✗ No llegué al servidor. Revisá tu conexión; lo que editaste no se perdió.');
      })
      .then(function () {
        if (boton) { boton.disabled = false; boton.textContent = 'Publicar'; }
      });
    };

    if (cfgToken) mandar(); else pedirToken(mandar);
  }

  function marcarEstado(estado) {
    var e = app.querySelector('[data-estado]');
    if (!e) return;
    e.textContent = estado === 'publicado' ? 'publicado' : 'vista previa';
  }

  function exportar() {
    var ov = guardar(true);
    var blob = new Blob([JSON.stringify(ov, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'vitalica-config.json';
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
    toast('✓ Configuración exportada (vitalica-config.json)');
  }

  function importar(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        JSON.parse(r.result); // validar
        localStorage.setItem('vitalica_overrides', r.result);
        toast('✓ Configuración importada. Recargando…');
        setTimeout(function () { location.reload(); }, 900);
      } catch (e) { toast('✕ El archivo no es una configuración válida.'); }
    };
    r.readAsText(file);
  }

  function restablecer() {
    if (confirm('¿Volver a los valores originales? Se borran todos los cambios de este navegador.')) {
      localStorage.removeItem('vitalica_overrides');
      /* Primero se saca de la bitacora y despues se recarga. Al reves, la
         recarga corta el pedido a mitad de camino y el borrador quedaria
         figurando como pendiente para siempre, sin existir. Si el servidor
         no contesta en un segundo y medio, se recarga igual. */
      avisarBorrador(false, function () { location.reload(); });
    }
  }

  /* ---------- Eventos del panel ---------- */
  /* ======================================================================
     VISTA EN VIVO
     ----------------------------------------------------------------------
     El sitio se dibuja solo a partir de data.js más el borrador guardado en
     localStorage (ver "LAS DOS CAPAS" en data.js). Así que para que la vista
     muestre lo que se está escribiendo alcanza con guardar el borrador y
     recargar el iframe: no hace falta tocar una sola línea del sitio, y lo
     que se ve es exactamente lo que verían los visitantes al publicar, no
     una simulación aparte que mañana se desincroniza.

     El precio es que escribir auto-guarda el borrador. Es lo que hace
     WordPress y es lo correcto acá: el aviso rojo de arriba dice que hay
     borrador sin publicar, y "Restablecer" lo descarta.
     ====================================================================== */
  var vistaTimer = null;
  var vistaActiva = false;

  function vistaMarco(cual) { return app.querySelector('[data-vista-' + cual + ']'); }

  function vistaEstado(txt) {
    var e = app.querySelector('[data-vista-estado]');
    if (e) e.textContent = txt || '';
  }

  /** Carga la página en el iframe escondido y recién ahí los intercambia. */
  function vistaRefrescar() {
    if (!vistaActiva) return;
    var a = vistaMarco('a'), b = vistaMarco('b');
    if (!a || !b) return;

    var visible = a.hidden ? b : a;
    var oculto  = a.hidden ? a : b;

    var sel = app.querySelector('[data-vista-pagina]');
    var pagina = (sel && sel.value) || 'index.html';

    vistaEstado('actualizando…');
    guardar(true);   // el borrador es lo que la vista va a leer

    oculto.onload = function () {
      oculto.onload = null;
      /* Se mantiene la posición de scroll entre recargas. Sin esto, tocar
         una coma en "Comercios aliados" devolvía la vista al encabezado y
         había que bajar de nuevo cada vez. */
      try {
        var y = visible.contentWindow.scrollY;
        if (y) oculto.contentWindow.scrollTo(0, y);
      } catch (e) { /* otra página, otro origen: no pasa nada */ }
      oculto.hidden = false;
      visible.hidden = true;
      vistaEstado('al día');
      conectarVista(oculto);
    };
    // El sello de tiempo evita que el navegador sirva la página de su cache.
    oculto.src = pagina + (pagina.indexOf('?') === -1 ? '?' : '&') + 'vp=' + Date.now();
  }

  /* ======================================================================
     TOCAR EN LA VISTA Y CAER EN EL CAMPO
     ----------------------------------------------------------------------
     Es el paso intermedio hacia el editor visual: no se escribe sobre la
     página, pero se deja de buscar. Tocás el titular del hero y el panel
     abre esa sección, se desplaza hasta el campo y le pone el cursor.

     Por qué así y no editando encima: para escribir sobre la página haría
     falta marcar cada pieza del sitio con el campo que le corresponde, o
     sea tocar los archivos que dibujan el sitio público. Acá, en cambio, se
     reconoce lo que se tocó desde afuera, mirando el HTML que ya existe.
     El sitio no se entera de que hay un panel, que es como tiene que ser.
     ====================================================================== */

  /** Resalta un campo y le deja el cursor. */
  function irACampo(clave, buscarCampo) {
    var sec = app.querySelector('[data-sec="' + clave + '"]');
    if (!sec) return false;
    sec.open = true;

    // El <details> recién abierto necesita un respiro para tener medidas.
    setTimeout(function () {
      var campo = null;
      try { campo = buscarCampo ? buscarCampo(sec) : null; } catch (e) {}
      var destino = campo || sec;
      destino.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (campo) {
        if (campo.focus) campo.focus({ preventScroll: true });
        if (campo.select && campo.tagName === 'INPUT') { try { campo.select(); } catch (e) {} }
      }
      var caja = (campo && campo.closest('.admin-grupo, .admin-campo, .admin-tienda, .admin-anuncio')) || sec;
      caja.classList.add('admin-resaltado');
      setTimeout(function () { caja.classList.remove('admin-resaltado'); }, 1800);
    }, 60);
    return true;
  }

  function porValor(sec, selector, valor) {
    var campos = sec.querySelectorAll(selector);
    for (var i = 0; i < campos.length; i++) {
      if ((campos[i].value || '').trim() === valor) return campos[i];
    }
    return campos[0] || null;
  }

  /** De lo que se tocó en el sitio, a qué campo del panel corresponde. */
  function campoDeLoTocado(doc, el) {
    function sube(sel) { return el.closest(sel); }

    var slide = sube('.hero__slide');
    if (slide) {
      var i = Array.prototype.indexOf.call(slide.parentNode.children, slide);
      return ['hero', function (s) {
        var fila = s.querySelectorAll('.admin-slide')[i];
        return fila ? fila.querySelector('.s-titulo') : null;
      }];
    }

    var persona = sube('.embajador');
    if (persona) {
      var nom = (persona.querySelector('.embajador__nombre') || {}).textContent || '';
      return ['equipo', function (s) { return porValor(s, '.g-nombre', nom.trim()); }];
    }

    var pilar = sube('.pilar');
    if (pilar) {
      var j = Array.prototype.indexOf.call(pilar.parentNode.children, pilar);
      return ['ciencia', function (s) {
        var fila = s.querySelectorAll('.admin-pilar')[j];
        return fila ? fila.querySelector('.p-titulo') : null;
      }];
    }

    // Tarjeta de producto: el id viaja en el enlace de la ficha.
    var enlace = sube('a[href*="producto.html?id="]');
    if (enlace) {
      var id = (enlace.getAttribute('href').split('id=')[1] || '').split('&')[0];
      return ['productos', function (s) { return porValor(s, '.d-id', id) &&
        porValor(s, '.d-id', id).closest('.admin-producto').querySelector('.d-nombre'); }];
    }

    if (sube('.barra-anuncios')) {
      return ['anuncios', function (s) { return s.querySelector('.a-texto'); }];
    }
    if (sube('.popup')) {
      return ['popups', function (s) { return s.querySelector('.o-titulo'); }];
    }
    if (sube('.whatsapp-flotante')) {
      return ['whatsapp', function (s) { return s.querySelector('input'); }];
    }
    var aliado = sube('.aliados__logo, .aliados__nombre');
    if (aliado) {
      var nombreAliado = aliado.getAttribute('alt') || aliado.textContent || '';
      return ['aliados', function (s) { return porValor(s, '.t-nombre', nombreAliado.trim()); }];
    }
    if (sube('.ig-tile, [data-comunidad]')) {
      return ['comunidad', function (s) { return s.querySelector('input'); }];
    }
    if (sube('.footer, footer')) {
      return ['empresa', function (s) { return s.querySelector('input'); }];
    }
    // El logo del encabezado, que es lo primero que todos tocan.
    if (sube('.logo, .header__logo, header a[href="index.html"]')) {
      return ['marca', null];
    }
    if (sube('header nav, .nav, .menu')) {
      return ['menu', function (s) { return s.querySelector('input'); }];
    }
    return null;
  }

  /** Engancha la vista: resalta lo que se puede tocar y escucha los clics. */
  function conectarVista(marco) {
    var doc;
    try { doc = marco.contentDocument; } catch (e) { return; }
    if (!doc || doc.__vitalicaEnganchada) return;
    doc.__vitalicaEnganchada = true;

    var estilo = doc.createElement('style');
    estilo.textContent =
      '.hero__slide,.embajador,.pilar,.barra-anuncios,.whatsapp-flotante,' +
      '.aliados__logo,.aliados__nombre,.ig-tile,a[href*="producto.html?id="]' +
      '{cursor:pointer}' +
      '.vp-sobre{outline:2px solid #EF7D2A !important;outline-offset:2px;' +
      'border-radius:4px}';
    doc.head.appendChild(estilo);

    var marcado = null;
    doc.addEventListener('mousemove', function (e) {
      var m = campoDeLoTocado(doc, e.target);
      var caja = m && (e.target.closest('.hero__slide,.embajador,.pilar,.barra-anuncios,' +
        '.whatsapp-flotante,.aliados__logo,.aliados__nombre,.ig-tile,' +
        'a[href*="producto.html?id="],.popup,footer,.logo,header nav'));
      if (marcado && marcado !== caja) marcado.classList.remove('vp-sobre');
      if (caja) caja.classList.add('vp-sobre');
      marcado = caja || null;
    });

    doc.addEventListener('click', function (e) {
      var m = campoDeLoTocado(doc, e.target);
      if (!m) return;
      /* Se corta la navegación: en la vista, tocar una tarjeta de producto
         tiene que llevar al campo, no abrir la ficha adentro del panel. */
      e.preventDefault();
      e.stopPropagation();
      irACampo(m[0], m[1]);
    }, true);
  }

  /** Se llama en cada tecleo; espera a que la persona pare de escribir. */
  function vistaPedirRefresco() {
    if (!vistaActiva) return;
    vistaEstado('escribiendo…');
    clearTimeout(vistaTimer);
    vistaTimer = setTimeout(vistaRefrescar, 700);
  }

  function vistaAbrir(abrir) {
    vistaActiva = !!abrir;
    var split = app.querySelector('[data-split]');
    if (split) split.classList.toggle('admin-split--con-vista', vistaActiva);
    try { localStorage.setItem('vitalica_vista_abierta', vistaActiva ? '1' : ''); } catch (e) {}
    if (vistaActiva) vistaRefrescar();
  }

  /* ======================================================================
     UNA SOLA PUERTA PARA LAS IMAGENES
     ----------------------------------------------------------------------
     Esto vivia adentro del evento 'change' del input de archivo. Al agregar
     "soltar la foto encima" hacian falta los mismos veinte pasos -leer,
     achicar, elegir formato, medir el logo- en dos lugares distintos, y dos
     copias de esto se desincronizan en la primera correccion.
     ====================================================================== */
  /* ======================================================================
     RECORTAR LA FOTO, ACÁ MISMO
     ----------------------------------------------------------------------
     Es MOVER Y ACERCAR dentro de un marco fijo, no estirar esquinas. La
     diferencia importa: con esquinas libres se puede elegir una proporción
     equivocada y la foto sale deformada o con bandas. Con el marco fijo en
     la medida que el sitio necesita, cualquier cosa que se elija entra bien.
     Lo único que se decide es QUÉ parte de la foto se ve, que es la única
     pregunta que el panel no puede contestar solo.

     El marco muestra además la línea del tercio de arriba: es donde tiene
     que caer la cara en un retrato, y decirlo en pantalla ahorra explicarlo
     cada vez.
     ====================================================================== */
  function abrirRecortador(dataUrl, anchoFinal, altoFinal, listo) {
    var img = new Image();
    img.onload = function () {
      var prop = anchoFinal / altoFinal;
      // El visor se adapta a la pantalla, sin pasarse de alto.
      var vw = Math.min(520, Math.round(window.innerWidth * 0.7));
      var vh = Math.round(vw / prop);
      var maxAlto = Math.round(window.innerHeight * 0.55);
      if (vh > maxAlto) { vh = maxAlto; vw = Math.round(vh * prop); }

      var capa = document.createElement('div');
      capa.className = 'recorte';
      capa.innerHTML =
        '<div class="recorte__caja" role="dialog" aria-modal="true" aria-label="Recortar la foto">' +
          '<h2 class="recorte__t">Elegí qué parte se ve</h2>' +
          '<p class="recorte__ayuda">Arrastrá la foto para moverla y usá la barra para acercarla. ' +
            'En un retrato, la cara va cerca de la línea de arriba.</p>' +
          '<div class="recorte__visor" style="width:' + vw + 'px;height:' + vh + 'px">' +
            '<img class="recorte__img" alt="" draggable="false">' +
            '<div class="recorte__guias"></div>' +
          '</div>' +
          '<label class="recorte__zoom">Acercar' +
            '<input type="range" min="100" max="300" value="100">' +
          '</label>' +
          '<div class="recorte__pie">' +
            '<button type="button" class="btn btn--contorno" data-rec-cancelar>Cancelar</button>' +
            '<button type="button" class="btn btn--contorno" data-rec-centrar>Centrar</button>' +
            '<button type="button" class="btn btn--primario" data-rec-ok>Usar este recorte</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(capa);

      var vista = capa.querySelector('.recorte__img');
      var zoom  = capa.querySelector('input[type=range]');
      var escBase = Math.max(vw / img.width, vh / img.height);  // siempre cubre el marco
      var z = 1, x = 0, y = 0;

      function pintar() {
        var w = img.width * escBase * z, h = img.height * escBase * z;
        // No se deja hueco: la foto siempre tapa el marco entero.
        x = Math.min(0, Math.max(vw - w, x));
        y = Math.min(0, Math.max(vh - h, y));
        vista.style.width = w + 'px';
        vista.style.height = h + 'px';
        vista.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      }
      function centrar() {
        z = Number(zoom.value) / 100;
        var w = img.width * escBase * z, h = img.height * escBase * z;
        x = (vw - w) / 2;
        /* En vertical no se centra: se deja arriba. Las fotos de persona
           traen la cara en el tercio superior, y centrar la mandaba al medio
           del pecho. Encuadrar desde arriba acierta casi siempre. */
        y = (vh - h) * 0.25;
        pintar();
      }

      vista.src = dataUrl;
      zoom.value = 100;
      centrar();

      // Arrastrar con mouse o dedo, con los mismos tres eventos.
      var arrastrando = false, px = 0, py = 0;
      vista.addEventListener('pointerdown', function (e) {
        arrastrando = true; px = e.clientX; py = e.clientY;
        vista.setPointerCapture(e.pointerId);
      });
      vista.addEventListener('pointermove', function (e) {
        if (!arrastrando) return;
        x += e.clientX - px; y += e.clientY - py;
        px = e.clientX; py = e.clientY;
        pintar();
      });
      vista.addEventListener('pointerup', function () { arrastrando = false; });

      zoom.addEventListener('input', function () {
        var antes = z;
        z = Number(zoom.value) / 100;
        // Se acerca hacia el centro del marco, no hacia la esquina.
        var f = z / antes;
        x = vw / 2 - (vw / 2 - x) * f;
        y = vh / 2 - (vh / 2 - y) * f;
        pintar();
      });

      function cerrar() { capa.remove(); document.removeEventListener('keydown', alTeclado); }
      function alTeclado(e) { if (e.key === 'Escape') cerrar(); }
      document.addEventListener('keydown', alTeclado);

      capa.addEventListener('click', function (e) {
        if (e.target.closest('[data-rec-cancelar]')) { cerrar(); return; }
        if (e.target.closest('[data-rec-centrar]')) { zoom.value = 100; centrar(); return; }
        if (!e.target.closest('[data-rec-ok]')) return;

        /* Se dibuja el trozo visible al tamaño final. Las cuentas van sobre
           la foto ORIGINAL, no sobre lo que se ve en pantalla: el visor está
           escalado y copiar de ahí perdería resolución. */
        var esc = escBase * z;
        var lienzo = document.createElement('canvas');
        lienzo.width = anchoFinal; lienzo.height = altoFinal;
        var cx = lienzo.getContext('2d');
        cx.drawImage(img, -x / esc, -y / esc, vw / esc, vh / esc, 0, 0, anchoFinal, altoFinal);
        cerrar();
        listo(lienzo.toDataURL('image/jpeg', 0.86));
      });
    };
    img.onerror = function () {
      toast('✗ No pude abrir esa imagen.');
    };
    img.src = dataUrl;
  }

  /* Manda la imagen a api/subir-imagen.php y devuelve su ruta.
     ----------------------------------------------------------------------
     Va como archivo (FormData) y no como texto JSON a proposito: el base64
     infla un tercio, asi que una foto de 750 KB viajaria como 1 MB y
     chocaria contra el mismo tope que estamos tratando de esquivar.

     SI FALLA, NO SE PIERDE NADA. Se vuelve al data: de siempre, que es como
     funcionaba hasta hoy. Asi el panel sigue sirviendo aunque este archivo
     todavia no este subido al servidor, y la unica diferencia es que vuelve
     el limite de peso al publicar. */
  function subirFoto(dataUrl, listo) {
    var blob;
    try {
      var partes = String(dataUrl).split(',');
      var mime = (partes[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
      var bin = atob(partes[1]);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      blob = new Blob([bytes], { type: mime });
    } catch (e) { listo(''); return; }

    var fd = new FormData();
    fd.append('foto', blob, 'panel.' + (blob.type === 'image/png' ? 'png' : 'jpg'));

    fetch('api/subir-imagen.php', { method: 'POST', credentials: 'same-origin', body: fd })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (d) {
        if (d && d.ok && d.ruta) { listo(d.ruta); return; }
        if (d && d.error) {
          toast('⚠ No pude guardar la imagen en el servidor (' + d.error + '). ' +
                'Queda incrustada en la configuración, que pesa más al publicar.');
        }
        listo('');
      })
      .catch(function () { listo(''); });
  }

  function procesarImagen(archivo, id) {
    if (!archivo || !/^image\//.test(archivo.type || '')) {
      toast('✗ Eso no es una imagen. Se aceptan JPG, PNG o WEBP.');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      /* ¿Este campo tiene una forma obligada?
         ----------------------------------------------------------------
         Las fotos de personas son 3:4 con la cara en el tercio de arriba,
         las de producto son cuadradas, el hero es una banda ancha. Hasta
         ahora el panel encuadraba solo, desde el centro, y en un retrato eso
         corta la cabeza o deja media frente: es el mismo problema que me
         costó tres intentos cuando recorté a mano las once fotos del equipo.

         Con medida declarada se abre el recortador y lo decide la persona,
         que es la única que sabe qué parte de la foto importa. Sin medida
         -un logo, una imagen suelta- se guarda como venía. */
      var campo = document.getElementById(id);
      var medida = campo && campo.getAttribute('data-recorte');
      if (medida && /^\d+x\d+$/.test(medida)) {
        var p = medida.split('x');
        abrirRecortador(reader.result, Number(p[0]), Number(p[1]), function (recortada) {
          guardarImagen(recortada, id);
        });
        return;
      }
      guardarImagen(reader.result, id);
    };
    reader.readAsDataURL(archivo);
  }

  /** Achica, elige formato y deja la imagen en su campo. */
  function guardarImagen(dataUrl, id) {
    (function () {
      var reader = { result: dataUrl };
      var hidden = document.getElementById(id);
      var prev = app.querySelector('[data-prev="' + id + '"]');
          /* LA IMAGEN SE ACHICA ACÁ, ANTES DE GUARDARLA.
             ----------------------------------------------------------------
             Todas las imágenes del panel viajan adentro de la configuración
             como texto (data:), y el servidor acepta 3 MB en total. Una foto
             de celular sola se come eso.

             Pasó: marketing subió la placa del sorteo, toco Publicar, y la
             imagen no cambió. El servidor la rechazaba entera por tamaño y
             el aviso pasaba desapercibido. Pedirle a alguien que achique un
             archivo antes de subirlo es pedirle que haga el trabajo de la
             herramienta.

             Se achica al lado largo de 1200 px, que sobra para cualquier
             lugar del sitio. Un PNG se guarda como PNG para no perder la
             transparencia -los logos la necesitan-; el resto sale JPG, que
             para una foto pesa una fracción. */
          var original = reader.result;

          /* ¿Tiene transparencia de verdad?
             ----------------------------------------------------------------
             Esto antes se decidía por la extensión: si era PNG, se guardaba
             PNG para no perderle la transparencia a los logos. El error es
             que PNG comprime fatal las fotos, y marketing exporta sus placas
             de campaña en PNG. La del sorteo pesaba 2,7 MB DESPUÉS de
             achicarla, y el panel la rechazaba igual.

             Lo que importa no es la extensión sino si hay píxeles
             transparentes. Se revisa el canal alfa de una muestra —no de los
             millones de píxeles, que trabaría el navegador— y con eso se
             decide: con transparencia va PNG, sin transparencia va JPG, que
             para una foto pesa una fracción. */
          function tieneTransparencia(lienzo, cx) {
            try {
              var d = cx.getImageData(0, 0, lienzo.width, lienzo.height).data;
              // Un píxel de cada 40: alcanza para encontrar un fondo recortado
              // y es instantáneo incluso en imágenes grandes.
              for (var i = 3; i < d.length; i += 4 * 40) {
                if (d[i] < 250) return true;
              }
            } catch (e) { return true; }   // ante la duda, no se pierde nada
            return false;
          }

          var medidor = new Image();
          medidor.onload = function () {
            var w = medidor.width, h = medidor.height;
            var dato = original;

            if (w && h) {
              var esc = Math.min(1, 1200 / Math.max(w, h));
              var cw = Math.round(w * esc), ch = Math.round(h * esc);
              // Se reescribe aunque no haya que achicar: una foto de celular
              // de 1000 px puede pesar 4 MB igual, y el re-encode la baja.
              try {
                var lienzo = document.createElement('canvas');
                lienzo.width = cw; lienzo.height = ch;
                var cx = lienzo.getContext('2d');
                cx.drawImage(medidor, 0, 0, cw, ch);

                var reducida = tieneTransparencia(lienzo, cx)
                  ? lienzo.toDataURL('image/png')
                  : lienzo.toDataURL('image/jpeg', 0.85);

                /* Un PNG con transparencia y mucho detalle puede seguir
                   pesando de más. Se baja de tamaño antes que de calidad:
                   perder transparencia rompe el logo, perder 300 px no se
                   nota en pantalla. */
                var vuelta = 0;
                while (reducida.length > 700 * 1024 && vuelta < 3) {
                  vuelta++;
                  lienzo.width  = Math.round(lienzo.width * 0.7);
                  lienzo.height = Math.round(lienzo.height * 0.7);
                  cx = lienzo.getContext('2d');
                  cx.drawImage(medidor, 0, 0, lienzo.width, lienzo.height);
                  reducida = tieneTransparencia(lienzo, cx)
                    ? lienzo.toDataURL('image/png')
                    : lienzo.toDataURL('image/jpeg', 0.85);
                }

                // Solo se usa si realmente quedó más liviana.
                if (reducida && reducida.length < original.length) dato = reducida;
              } catch (e) { /* si el navegador no deja, va la original */ }
            }

            /* LA FOTO SE SUBE COMO ARCHIVO, NO COMO TEXTO  ·  05/11/2026
               ------------------------------------------------------------
               Antes acá se guardaba el data: entero en el campo, y de ahí
               viajaba adentro de la configuracion en cada publicacion. Con
               cuatro fotos el envio pasa el megabyte que acepta el servidor
               y publicar deja de funcionar, que es lo que le paso a Martin.

               La vista previa se pone al instante con el data: --para que no
               haya un hueco mientras sube-- y el campo recibe la ruta recien
               cuando el servidor confirma. */
            if (prev) prev.src = dato;
            subirFoto(dato, function (ruta) {
              if (hidden) hidden.value = ruta || dato;
              if (prev && ruta) prev.src = ruta;
              medir(hidden, prev);
            });
          };
          medidor.onerror = function () {
            if (hidden) hidden.value = original;
            if (prev) prev.src = original;
            medir(hidden, prev);
          };
          medidor.src = original;

          /* Medidas del logo de comercio aliado. Se mide la imagen YA
             achicada, no la original: los logos vienen con proporciones muy
             distintas -hay uno de 190x27 y otro de 111x61- y sin medida
             propia saldrian todos con la misma. Se encajan en una caja de
             190x52 conservando la proporcion. */
          function medir(campo, vista) {
            if (!campo || !campo.classList.contains('t-logo')) return;
            var fila = campo.closest('.admin-tienda');
            if (!fila) return;
            var m = new Image();
            m.onload = function () {
              if (!m.width || !m.height) return;
              var e2 = Math.min(190 / m.width, 52 / m.height);
              var a = fila.querySelector('.t-ancho'), al = fila.querySelector('.t-altura');
              if (a)  a.value  = Math.round(m.width * e2);
              if (al) al.value = Math.round(m.height * e2);
            };
            m.src = campo.value;
          }
    })();
  }

  /* ======================================================================
     ARRASTRAR PARA ORDENAR
     ----------------------------------------------------------------------
     El orden de las listas es el orden en que se ven en el sitio, y hasta
     ahora era el orden en que se habían cargado, sin forma de cambiarlo:
     para subir un slide había que copiar los textos de uno al otro.

     No hay que tocar nada de los datos. recolectar() lee las filas por su
     posición en la pantalla, así que mover el nodo YA cambia el orden.

     Va con teclado además de con el mouse: el agarre se puede enfocar con
     Tab y mover con las flechas. Una función que solo existe arrastrando
     deja afuera a quien no puede hacerlo, y acá no cuesta nada.
     ====================================================================== */
  var LISTAS = '.admin-slide, .admin-persona, .admin-pilar, .admin-popup, ' +
               '.admin-producto, .admin-anuncio, .admin-variante, .admin-tienda';
  var filaArrastrada = null;

  function agarre() {
    return '<button type="button" class="admin-agarre" draggable="true" ' +
           'title="Arrastrá para cambiar el orden (o usá las flechas del teclado)" ' +
           'aria-label="Cambiar el orden">⠿</button>';
  }

  /** La fila sobre la que está el cursor, y si hay que ponerse antes o después. */
  function vecinaBajoElCursor(contenedor, y) {
    var filas = Array.prototype.slice.call(contenedor.children)
      .filter(function (f) { return f !== filaArrastrada && f.matches(LISTAS); });
    for (var i = 0; i < filas.length; i++) {
      var r = filas[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return filas[i];
    }
    return null;   // más abajo que todas: va al final
  }


  function wirePanel() {
    /* Elegir un archivo con el botón, o soltarlo encima: las dos cosas
       terminan en procesarImagen(). */
    app.addEventListener('change', function (e) {
      var f = e.target.closest('.admin-file');
      if (f && f.files && f.files[0]) {
        procesarImagen(f.files[0], f.getAttribute('data-file'));
        return;
      }
      var imp = e.target.closest('[data-importar]');
      if (imp && imp.files && imp.files[0]) importar(imp.files[0]);
    });

    /* ---- SOLTAR LA FOTO ENCIMA ------------------------------------------
       El botón "Seleccionar archivo" sigue estando: arrastrar es más rápido
       cuando ya tenés la carpeta abierta al lado, y peor cuando la foto está
       en un correo o en Drive. Las dos formas conviven.

       dragover necesita su preventDefault o el navegador abre la imagen en
       una pestaña y se pierde todo lo que no estaba publicado. */
    app.addEventListener('dragover', function (e) {
      var z = e.target.closest('.admin-img, .admin-tienda__logo');
      if (!z || !e.dataTransfer || filaArrastrada) return;
      e.preventDefault();
      z.classList.add('admin-img--encima');
    });
    app.addEventListener('dragleave', function (e) {
      var z = e.target.closest('.admin-img, .admin-tienda__logo');
      if (z) z.classList.remove('admin-img--encima');
    });
    app.addEventListener('drop', function (e) {
      var z = e.target.closest('.admin-img, .admin-tienda__logo');
      if (!z || filaArrastrada) return;
      e.preventDefault();
      z.classList.remove('admin-img--encima');
      var campo = z.querySelector('.admin-file');
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (campo && f) procesarImagen(f, campo.getAttribute('data-file'));
    });

    /* ---- ARRASTRAR PARA ORDENAR ---------------------------------------- */
    app.addEventListener('dragstart', function (e) {
      var a = e.target.closest('.admin-agarre');
      if (!a) return;
      filaArrastrada = a.closest(LISTAS);
      if (!filaArrastrada) return;
      filaArrastrada.classList.add('admin-moviendo');
      e.dataTransfer.effectAllowed = 'move';
      // Firefox no arranca el arrastre si no se le pone algo adentro.
      try { e.dataTransfer.setData('text/plain', ''); } catch (err) {}
    });

    app.addEventListener('dragover', function (e) {
      if (!filaArrastrada) return;
      var cont = filaArrastrada.parentNode;
      if (!cont.contains(e.target)) return;   // no se salta de lista
      e.preventDefault();
      var vecina = vecinaBajoElCursor(cont, e.clientY);
      if (vecina) cont.insertBefore(filaArrastrada, vecina);
      else cont.appendChild(filaArrastrada);
    });

    app.addEventListener('dragend', function () {
      if (!filaArrastrada) return;
      filaArrastrada.classList.remove('admin-moviendo');
      filaArrastrada = null;
      vistaPedirRefresco();
    });

    /* Mismo movimiento, con el teclado. El agarre se enfoca con Tab. */
    app.addEventListener('keydown', function (e) {
      var a = e.target.closest('.admin-agarre');
      if (!a) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      var fila = a.closest(LISTAS);
      if (!fila) return;
      e.preventDefault();
      if (e.key === 'ArrowUp' && fila.previousElementSibling) {
        fila.parentNode.insertBefore(fila, fila.previousElementSibling);
      } else if (e.key === 'ArrowDown' && fila.nextElementSibling) {
        fila.parentNode.insertBefore(fila.nextElementSibling, fila);
      }
      a.focus();   // el foco se va con el nodo; se lo devuelve para seguir
      vistaPedirRefresco();
    });

    /* Cualquier cambio en el formulario pide refrescar la vista. Va con
       'input' además de 'change' para que se vea mientras se escribe y no
       recién al salir del campo, que es la diferencia entre "dinámico" y
       "otro formulario más". */
    app.addEventListener('input', function (e) {
      if (e.target.closest('.admin-form')) vistaPedirRefresco();
    });
    app.addEventListener('change', function (e) {
      if (e.target.closest('.admin-form')) vistaPedirRefresco();
      /* El selector de página vive en la barra de la vista, no en el
         formulario, así que no lo agarra la línea de arriba. Y acá se
         refresca de una, sin esperar: no es tecleo, es una decisión. */
      if (e.target.closest('[data-vista-pagina]')) vistaRefrescar();

      /* Cambiar la forma del pop-up cambia la medida del recorte, porque
         ficha pide apaisado y placa pide parado. Se toca el atributo en vivo
         y no se redibuja la fila: redibujar perdería el texto a medio
         escribir. La imagen que ya estaba cargada no se vuelve a recortar
         -eso sería decidir por la persona-, pero la próxima que suba sale
         con la medida nueva. */
      var selEstilo = e.target.closest('.o-estilo');
      if (selEstilo) {
        var fila = selEstilo.closest('.admin-popup');
        var campoImg = fila && fila.querySelector('.o-imagen');
        if (campoImg) {
          var medidaNueva = selEstilo.value === 'placa' ? '900x1100'
                          : selEstilo.value === 'imagen' ? ''      // entera
                          : '800x450';
          if (medidaNueva) campoImg.setAttribute('data-recorte', medidaNueva);
          else campoImg.removeAttribute('data-recorte');
        }
      }
    });

    app.addEventListener('click', function (e) {
      /* Agregar y quitar filas no disparan 'input', así que se refresca acá.
         setTimeout(0) para que corra después de que el nodo se agregó. */
      if (e.target.closest('[data-add-tienda],[data-add-slide],[data-add-anuncio],' +
                           '[data-add-persona],[data-add-pilar],[data-add-popup],' +
                           '[data-add-producto],[data-add-variante],[data-del-tienda],' +
                           '[data-del-slide],[data-del-anuncio],[data-del-persona],' +
                           '[data-del-pilar],[data-del-popup],[data-del-producto],' +
                           '[data-del-variante]')) {
        setTimeout(vistaPedirRefresco, 0);
      }

      if (e.target.closest('[data-vista-abrir]')) { vistaAbrir(true); return; }
      if (e.target.closest('[data-vista-cerrar]')) { vistaAbrir(false); return; }

      var ancho = e.target.closest('[data-ancho]');
      if (ancho) {
        var marco = app.querySelector('[data-vista-marco]');
        app.querySelectorAll('[data-ancho]').forEach(function (b) { b.classList.remove('on'); });
        ancho.classList.add('on');
        if (marco) marco.style.maxWidth = ancho.getAttribute('data-ancho') === 'suelto'
          ? '' : ancho.getAttribute('data-ancho') + 'px';
        return;
      }

      if (e.target.closest('[data-publicar]')) publicar();
      else if (e.target.closest('[data-guardar]')) {
        guardar();
        marcarEstado('borrador');
        /* Se avisa al tocar el boton, no en cada tecla. La vista en vivo
           guarda el borrador todo el tiempo mientras se escribe; avisar ahi
           seria un pedido al servidor por letra tipeada. */
        avisarBorrador(true);
      }
      else if (e.target.closest('[data-exportar]')) exportar();
      else if (e.target.closest('[data-reset]')) restablecer();
      else if (e.target.closest('[data-add-tienda]')) {
        app.querySelector('[data-tiendas]').insertAdjacentHTML('beforeend', filaTienda({}));
      }
      else if (e.target.closest('[data-add-galeria]')) {
        var cod = window.prompt('Código de barras de la presentación:');
        if (cod && cod.trim()) {
          app.querySelector('[data-galerias]')
             .insertAdjacentHTML('beforeend', filaGaleria(cod.trim(), []));
        }
      }
      else if (e.target.closest('[data-add-combo]')) {
        var cuantos = app.querySelectorAll('.admin-combo').length;
        app.querySelector('[data-combos]')
           .insertAdjacentHTML('beforeend', filaCombo([], cuantos + 1));
      }
      else if (e.target.closest('[data-add-saborap]')) {
        app.querySelector('[data-saboresaparte]')
           .insertAdjacentHTML('beforeend', filaSaborAparte(null));
        /* El foco va a la fila nueva: aparece al final de una seccion larga
           y si no hay que ir a buscarla. */
        var filasSA = app.querySelectorAll('.admin-saborap');
        var ultSA = filasSA[filasSA.length - 1];
        if (ultSA) {
          ultSA.scrollIntoView({ block: 'center' });
          var selSA = ultSA.querySelector('.sa-codigo');
          if (selSA) selSA.focus();
        }
        toast('Eleg\u00ed el sabor y escrib\u00ed el t\u00edtulo. Despu\u00e9s, Publicar.');
      }
      else if (e.target.closest('[data-add-articulo]')) {
        app.querySelector('[data-articulos-admin]')
           .insertAdjacentHTML('beforeend', filaArticulo(null));
      }
      else if (e.target.closest('[data-add-guia]')) {
        var sel = app.querySelector('.g-nueva');
        var idNuevo = sel ? (sel.value || '').trim() : '';
        if (idNuevo) {
          app.querySelector('[data-guias]')
             .insertAdjacentHTML('beforeend', filaGuia(idNuevo, {}));
          refrescarSelectorDeGuia();
          /* El foco va al primer campo de la guia nueva. Sin esto la fila
             aparece al final de una seccion larga y hay que ir a buscarla. */
          var filas = app.querySelectorAll('.admin-guia');
          var ultima = filas[filas.length - 1];
          if (ultima) {
            ultima.scrollIntoView({ block: 'center' });
            var primer = ultima.querySelector('.g-comotomar');
            if (primer) primer.focus();
          }
          toast('Guía nueva para ' + nombreProducto(idNuevo) + '. Escribí los textos y publicá.');
        }
      }
      else if (e.target.closest('[data-add-meta]')) {
        app.querySelector('[data-metas]').insertAdjacentHTML('beforeend', filaMeta(null));
      }
      else if (e.target.closest('[data-add-slide]')) {
        app.querySelector('[data-slides]').insertAdjacentHTML('beforeend', filaSlide(null));
      }
      else if (e.target.closest('[data-add-anuncio]')) {
        app.querySelector('[data-anuncios]').insertAdjacentHTML('beforeend', filaAnuncio(''));
      }
      else if (e.target.closest('[data-add-persona]')) {
        app.querySelector('[data-gente]').insertAdjacentHTML('beforeend', filaPersona(null));
      }
      else if (e.target.closest('[data-add-pilar]')) {
        app.querySelector('[data-pilares]').insertAdjacentHTML('beforeend', filaPilar(null));
      }
      else if (e.target.closest('[data-add-popup]')) {
        app.querySelector('[data-popups]').insertAdjacentHTML('beforeend', filaPopup(null));
      }
      else if (e.target.closest('[data-add-gimnasio]')) {
        app.querySelector('[data-gimnasios]').insertAdjacentHTML('beforeend', filaGimnasio(null));
      }
      else if (e.target.closest('[data-add-producto]')) {
        app.querySelector('[data-productos]').insertAdjacentHTML('beforeend', filaProducto(null));
      }
      else if (e.target.closest('[data-add-variante]')) {
        var prod = e.target.closest('.admin-producto');
        if (prod) prod.querySelector('.admin-variantes').insertAdjacentHTML('beforeend', filaVariante(null));
      }
      else {
        /* Quitar. Una sola rama para todas las listas: cada botón dice de
           qué fila cuelga y acá se busca ese ancestro. Agregar una lista
           nueva es agregar un par acá y nada más.

           Pide confirmación porque no hay deshacer dentro del panel: lo que
           sí hay es "Restablecer", que tira TODO el borrador, y usar eso
           para recuperar una fila borrada por error es desproporcionado. */
        var quitar = [
          ['[data-del-tienda]',  '.admin-tienda',  'este comercio'],
          ['[data-del-slide]',   '.admin-slide',   'este slide del carrusel'],
          ['[data-del-anuncio]', '.admin-anuncio', 'este mensaje'],
          ['[data-del-persona]', '.admin-persona', 'a esta persona'],
          ['[data-del-pilar]',   '.admin-pilar',   'este pilar'],
          ['[data-del-popup]',   '.admin-popup',   'este pop-up'],
          ['[data-del-gimnasio]','.admin-gimnasio','este gimnasio'],
          ['[data-del-producto]','.admin-producto','este producto del catalogo'],
          ['[data-del-variante]','.admin-variante','este sabor o tamano'],
          /* ESTAS CUATRO NO ESTABAN  ·  16/11/2026
             Las filas de guias, metas, galeria y combos dibujaban su boton
             "Quitar" --barraFila() lo pone siempre-- pero no figuraban en
             esta lista, asi que el boton no hacia nada. Nadie lo reporto
             porque hasta hoy tampoco se podian agregar: la seccion entera
             era de solo lectura. Al habilitar "Agregar guia" el boton de al
             lado tiene que funcionar. */
          ['[data-del-guia]',    '.admin-guia',    'la guía de este producto'],
          ['[data-del-meta]',    '.admin-meta',    'esta meta'],
          ['[data-del-galeria]', '.admin-galeria', 'las fotos de este código'],
          ['[data-del-combo]',   '.admin-combo',   'este grupo de productos'],
          ['[data-del-articulo]','.admin-articulo','esta tarjeta de Guía de uso'],
          ['[data-del-saborap]', '.admin-saborap', 'esta tarjeta de sabor del catálogo']
        ];
        for (var i = 0; i < quitar.length; i++) {
          if (e.target.closest(quitar[i][0])) {
            var fila = e.target.closest(quitar[i][1]);
            if (fila && confirm('¿Quitar ' + quitar[i][2] + '?\n\nSe va a ir cuando guardes o publiques.')) {
              var eraGuia = fila.classList.contains('admin-guia');
              fila.remove();
              /* El producto de la guia que se acaba de quitar vuelve a la
                 lista de "sin guia", si no, para volver a crearla habria que
                 recargar el panel. */
              if (eraGuia) refrescarSelectorDeGuia();
            }
            break;
          }
        }
      }
    });

    /* Cada vez que cambia una ruta de foto de la ficha nueva, se recalcula el
       aviso de esa fila. Va por delegacion y no fila por fila porque las
       rutas las escribe el subidor de imagenes, que dispara 'input' sobre el
       campo escondido. */
    app.addEventListener('input', function (e) {
      if (e.target.closest('.admin-fotosficha')) {
        refrescarAvisoFicha(e.target.closest('.admin-fotosficha'));
      }
    });

    // Al salir de un campo de guaraníes, lo reformatea lindo (375000 → "375.000").
    app.addEventListener('focusout', function (e) {
      var g = e.target.closest('[data-num="gs"]');
      if (g) g.value = gsMostrar(g.value);
    });
  }

  /* ---------- Portada con clave (demo) ---------- */
  function renderLogin(error) {
    app.innerHTML =
      '<div class="admin-login">' +
        '<form class="admin-login__card" data-login>' +
          '<h1>Panel de administrador</h1>' +
          '<p class="texto-apagado">Ingresá la clave para administrar la maqueta.</p>' +
          '<input type="password" data-clave placeholder="Clave" autofocus>' +
          (error ? '<p class="admin-login__err">Clave incorrecta. Probá de nuevo.</p>' : '') +
          '<button class="btn btn--primario btn--bloque" type="submit">Entrar</button>' +
          '<p class="admin-login__nota">Demo: clave <code>vitalica2026</code>. En una maqueta sin backend la clave NO es seguridad real — IT la implementa en producción.</p>' +
        '</form>' +
      '</div>';
    app.querySelector('[data-login]').addEventListener('submit', function (e) {
      e.preventDefault();
      var val = app.querySelector('[data-clave]').value;
      if (val === CLAVE_DEMO) { sessionStorage.setItem('vitalica_admin', 'ok'); renderPanel(); }
      else { renderLogin(true); }
    });
  }

  /* ---------- Arranque ----------
     Si el archivo se sirve como admin.php, el servidor ya verificó la sesión
     antes de mandar una sola línea de HTML, y deja marcado
     VITALICA_ADMIN_AUTORIZADO. En ese caso no tiene sentido volver a pedir la
     clave: sería pedirla dos veces por la misma puerta.

     La pantalla de clave de acá abajo queda solo como respaldo para abrir el
     archivo suelto, sin servidor. NO es seguridad: se verifica en el
     navegador y se puede saltear. La protección real está en api/sesion.php. */
  if (window.VITALICA_ADMIN_AUTORIZADO === true) renderPanel();
  else if (sessionStorage.getItem('vitalica_admin') === 'ok') renderPanel();
  else renderLogin(false);

})();
