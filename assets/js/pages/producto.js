/* ==========================================================================
   VITALICA — pages/producto.js  ·  DETALLE DE PRODUCTO (estilo BPN)
   --------------------------------------------------------------------------
   Lee el ?id= de la URL, arma la zona de compra arriba y, debajo, secciones
   de marketing con bloques de marca + el contenido REAL de la guía de uso
   (Datos.guia): Lo que sí/no hace, Cómo tomarla, Qué esperar, Cuidados y FAQ.
   "Agregar al carrito" abre el carrito drawer. Relacionados = combo (van juntos).

   NOVEDADES DE ESTA VERSIÓN
   -------------------------
   1) GALERÍA DE FOTOS: debajo de la foto principal aparece una tira de
      miniaturas. Busca sola los archivos -2, -3, -4 y -5 al lado de la foto
      principal (ver assets/js/data-fichas.js). Si no hay ninguno, no muestra
      nada y la página queda igual que antes.
   2) FICHA TÉCNICA EN ACORDEONES: la vieja sección "Valores por porción" se
      reemplaza por dos acordeones (Ficha técnica / Información nutricional),
      al estilo del bloque de especificaciones de actionsportgames.com.
      Los datos salen de VITALICA_FICHAS (data.js) + VITALICA_FICHAS_TECNICAS
      (data-fichas.js). Necesita assets/css/producto-ficha.css.
   ========================================================================== */
(function () {
  var cont = document.querySelector('[data-producto]');
  if (!cont) return;

  var id = new URLSearchParams(location.search).get('id');
  var p = id ? Datos.producto(id) : null;
  var bc = document.querySelector('[data-breadcrumb]');

  if (!p) {
    if (bc) bc.innerHTML = '<a href="index.html">Inicio</a><span>/</span><a href="productos.html">Productos</a>';
    cont.innerHTML =
      '<div class="producto-no-encontrado">' +
        '<h1>Producto no encontrado</h1>' +
        '<p class="texto-apagado">El producto que buscás no existe o cambió de dirección.</p>' +
        '<a class="btn btn--primario" href="productos.html">Ver productos</a>' +
      '</div>';
    return;
  }

  document.title = p.nombre + ' · Vitalica';
  var cat = Datos.categoria(p.categoria);
  var meta = VITALICA_METAS.find(function (m) { return m.categorias.indexOf(p.categoria) !== -1; });
  var g = Datos.guia(p.id) || {};

  // Migas de pan
  if (bc) {
    bc.innerHTML =
      '<a href="index.html">Inicio</a><span>/</span>' +
      '<a href="productos.html' + (meta ? '?meta=' + meta.id : '') + '">' + (meta ? meta.nombre : 'Productos') + '</a>' +
      '<span>/</span><span class="breadcrumb__actual">' + p.nombre + '</span>';
  }

  // La etiqueta la decide Vitalica.etiquetaDe(), el mismo criterio que usan
  // las tarjetas del catálogo (promo > campaña > tags).
  var _et = Vitalica.etiquetaDe(p);
  var etiqueta = _et ? _et.texto : '';
  var claseTag = _et ? _et.clase : '';

  /* ===== FICHA TÉCNICA =====
     ficha  → VITALICA_FICHAS de data.js         (stats, sabores, catálogo)
     fichaT → VITALICA_FICHAS_TECNICAS de        (presentación, nutricional,
              data-fichas.js                      galería)
     Si alguno no está, se usa un objeto vacío y esos bloques no se dibujan. */
  var ficha  = Datos.ficha(p.id) || {};
  var fichaT = (typeof VITALICA_FICHAS_TECNICAS !== 'undefined' &&
                VITALICA_FICHAS_TECNICAS[p.id]) || {};

  var statsHTML = (ficha.stats && ficha.stats.length)
    ? '<div class="ficha-stats">' + ficha.stats.map(function (s) {
        return '<div class="stat-badge">' +
                 '<p class="stat-badge__label">' + s.label + '</p>' +
                 '<p class="stat-badge__valor">' + s.valor + '</p>' +
               '</div>';
      }).join('') + '</div>'
    : '';

  /* ======================================================================
     SELECTOR DE SABOR Y PRESENTACIÓN
     ----------------------------------------------------------------------
     Si el producto tiene más de una variante, se elige acá. Lo que se elige
     define el código de barras que viaja al carrito, y con eso el pedido
     puede convertirse en una línea exacta en Odoo.

     Solo se muestra la fila que aporta algo: la creatina tiene un solo
     "sabor" (sin sabor) y dos tamaños, así que muestra tamaños nada más.

     Las combinaciones que no existen se apagan en vez de ocultarse: es más
     honesto mostrar que el Whey de Cookies no viene en 2270 g que hacer
     desaparecer la opción sin explicación.
     ====================================================================== */
  var variantes    = Datos.variantes(p.id);
  var hayOpciones  = Datos.tieneOpciones(p.id);
  var sabores      = Datos.sabores(p.id);
  var tamanos      = Datos.tamanos(p.id);
  var mostrarSabor = sabores.length > 1;

  /* ---- Qué sabor y qué presentación arrancan elegidos --------------------
     Va ACÁ ARRIBA, antes de dibujar nada, porque los botones del selector
     necesitan saber cuál marcar. Antes se decidía más abajo y el marcado era
     "el primero de la lista" escrito a mano: la variable decía una cosa y la
     pantalla mostraba otra.

     UN SABOR PEDIDO DESDE LA DIRECCIÓN  ·  10/10/2026
     producto.html?id=whey-protein-complex&sabor=chocolate-dubai abre la
     ficha con ese sabor ya elegido.

     Hizo falta por el aviso del home: el botón decía "Ver el Whey Chocolate
     Dubai" y caía en Doble Chocolate. Prometer un sabor y entregar otro es
     de las pocas cosas que de verdad enojan a alguien que vino a comprar, y
     encima había que adivinar que el sabor se cambiaba más abajo.

     Se compara sin tildes, sin mayúsculas y con guiones en vez de espacios,
     así la dirección se puede escribir a mano sin pelearse con el acento de
     "Vainilla Ice Cream" ni con el de cualquiera que venga después. Si el
     sabor pedido no existe, queda el de siempre: un enlace viejo con un
     sabor discontinuado abre la ficha igual. */
  var saborSel  = sabores.length ? sabores[0].nombre : '';
  var tamanoSel = tamanos.length ? tamanos[0]        : '';

  (function () {
    var saborURL = new URLSearchParams(location.search).get('sabor');
    if (!saborURL || !sabores.length) return;

    function normalizar(s) {
      return String(s)
        .normalize('NFD').replace(/[̀-ͯ]/g, '')   // saca las tildes
        .toLowerCase().trim().replace(/\s+/g, '-');
    }
    var pedido  = normalizar(saborURL);
    var hallado = sabores.filter(function (s) { return normalizar(s.nombre) === pedido; })[0];
    if (!hallado) return;

    saborSel = hallado.nombre;

    /* La presentación por defecto es la primera de TODAS, y puede no existir
       para este sabor: el Chocolate Dubai no viene en 2270 g. Sin esto la
       ficha abriría en una combinación inexistente y caería en la variante
       equivocada, que es el mismo error que vinimos a arreglar. */
    var existe = variantes.some(function (v) {
      return v.sabor === saborSel && v.tamano === tamanoSel;
    });
    if (!existe) {
      var otra = variantes.filter(function (v) { return v.sabor === saborSel; })[0];
      if (otra) tamanoSel = otra.tamano;
    }
  })();
  var mostrarTamano = tamanos.length > 1;

  function filaOpciones(titulo, tipo, lista) {
    return '<div class="variantes__fila">' +
      '<p class="variantes__titulo">' + titulo + '</p>' +
      '<div class="variantes__lista" role="group" aria-label="' + titulo + '">' +
        lista.map(function (o, i) {
          var val = o.valor;

          // La foto del envase en ese sabor. Se emite SIEMPRE que exista; que
          // se vea o no lo decide el CSS, así el diseño actual queda igual
          // (ver .variante-chip__foto en styles.css y en tema-2026.css).
          //
          // Solo para sabores: una presentación ("700 g") no tiene foto propia
          // y un disco vacío al lado del peso no dice nada.
          //
          // Cuando el sabor no tiene foto queda el disco con el emoji. Es a
          // propósito: faltan nueve packshots y así se ve dónde faltan, en vez
          // de disimularlo.
          var foto = '';
          if (tipo === 'sabor') {
            foto = '<span class="variante-chip__foto' +
                     (o.imagen ? '' : ' variante-chip__foto--sin') + '">' +
                     (o.imagen
                       ? '<img src="' + o.imagen + '" alt="" loading="lazy">'
                       : '<span aria-hidden="true">' + (o.icono || '') + '</span>') +
                   '</span>';
          }

          return '<button type="button" class="variante-chip" data-tipo="' + tipo + '" ' +
                 'data-valor="' + val.replace(/"/g, '&quot;') + '"' +
                 /* Marcado contra el estado, no contra la posición. Con
                    `i === 0` el botón resaltado era siempre el primero,
                    aunque el elegido fuera otro porque lo pidió la URL. */
                 ((val === (tipo === 'sabor' ? saborSel : tamanoSel))
                   ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' +
                 foto +
                 (o.icono ? '<span class="variante-chip__emoji">' + o.icono + '</span> ' : '') +
                 '<span class="variante-chip__texto">' + o.texto + '</span>' +
                 '</button>';
        }).join('') +
      '</div>' +
    '</div>';
  }

  var saboresHTML;
  if (hayOpciones) {
    saboresHTML = '<div class="variantes" data-variantes>' +
      (mostrarSabor ? filaOpciones('Sabor', 'sabor', sabores.map(function (s) {
        return { valor: s.nombre, texto: s.nombre, icono: s.icono, imagen: s.imagen };
      })) : '') +
      (mostrarTamano ? filaOpciones('Presentación', 'tamano', tamanos.map(function (t) {
        return { valor: t, texto: t, icono: '' };
      })) : '') +
      /* El hueco del aviso de presentaciones. Lo llena refrescar() cuando hay
         alguna tachada; queda vacío el resto del tiempo. */
      (mostrarTamano ? '<p class="variantes__aviso" data-aviso-tamanos hidden></p>' : '') +
    '</div>';
  } else if (ficha.sabores && ficha.sabores.length) {
    // Una sola variante: no hay nada que elegir, solo se informa.
    saboresHTML = '<div class="ficha-sabores">' +
        '<p class="ficha-sabores__titulo">Sabores disponibles</p>' +
        '<div class="ficha-sabores__lista">' + ficha.sabores.map(function (s) {
          return '<span class="sabor-chip">' + (s.icono || '') + ' ' + s.nombre + '</span>';
        }).join('') + '</div>' +
      '</div>';
  } else {
    saboresHTML = '';
  }

  /* ===== ZONA DE COMPRA ===== */
  cont.innerHTML =
    '<div class="producto__col-media">' +
      '<div class="producto__media">' +
        (etiqueta ? '<span class="tag ' + claseTag + ' card-producto__tag">' + etiqueta + '</span>' : '') +
        '<img src="' + p.imagen + '" alt="' + p.nombre + '" width="700" height="700" data-foto-principal>' +
      '</div>' +
      // Aviso de "esta foto es de otra presentación". Arranca oculto y lo
      // llena refrescar() solo cuando hace falta.
      '<p class="producto__nota-foto" data-nota-foto hidden></p>' +
      '<div class="producto__galeria" data-galeria hidden></div>' +
    '</div>' +
    '<div class="producto__info">' +
      '<p class="producto__cat">' + (cat ? cat.nombre : '') + '</p>' +
      '<h1>' + p.nombre + '</h1>' +
      (VITALICA_CONFIG.mostrarRatings
        ? '<div class="producto__rating">' + Vitalica.estrellas(p.rating) +
          '<span>' + p.rating.toFixed(1) + ' · ' + p.reviews + ' opiniones</span></div>'
        : '') +
      // "Desde" cuando las variantes (sabores y tamaños) tienen precios
      // distintos: el número es el más bajo, así que sin la palabra sería
      // mentira para las presentaciones grandes. Lo marca el sync de Odoo
      // en VITALICA_PRECIO_DESDE, igual que en las tarjetas del catálogo.
      '<div class="producto__precio" data-precio>' +
        (function (pr) {
          var desde = (p.precio != null && p.precioDesde) ? 'Desde ' : '';
          if (pr.precioAntes == null) return desde + Vitalica.formatearGs(p.precio);
          return desde + Vitalica.formatearGs(pr.precio) +
                 ' <s class="precio-antes">' + Vitalica.formatearGs(pr.precioAntes) + '</s>';
        })(Datos.conPromo(p.precio, p.id)) +
      '</div>' +
      // La nota del precio existe siempre en el HTML y se muestra u oculta
      // según el caso (ver refrescar()). Antes solo se creaba cuando no había
      // precio, y entonces no había dónde avisar que el precio depende de la
      // presentación elegida.
      '<p class="producto__precio-nota"' + (p.precio == null ? '' : ' hidden') + '>' +
        (p.precio == null ? 'Precio a confirmar — consultanos por WhatsApp' : '') +
      '</p>' +
      /* LOS CORTES POR CANTIDAD DEL MAYORISTA  ·  12/10/2026
         ------------------------------------------------------------------
         Solo aparece si quien mira es un comercio aprobado. Para cualquier
         otro visitante este bloque no existe en el HTML: no es que esté
         escondido con CSS, directamente no se escribe, porque esconder
         precios en el HTML es publicarlos.

         Lo llena refrescar() según la variante elegida, porque los cortes
         son por código de barras: el sobre y la bolsa no tienen por qué
         tener la misma escala. */
      '<div class="producto__cortes" data-cortes hidden></div>' +

      /* LA PUERTA A LA CUENTA MAYORISTA  ·  13/10/2026
         Acá, debajo del precio, porque es el momento exacto en que alguien
         que revende está haciendo la cuenta de cuánto le sale por unidad. En
         el footer también está, pero al footer llega el que ya sabe que
         existe; esto se lo cuenta al que no.

         No se le muestra a quien ya es mayorista: él ya ve su escala arriba,
         y ofrecerle pedir lo que ya tiene es decirle que no sabemos quién
         es. */
      /* El && no es adorno: si data.js es anterior al trabajo de mayoristas,
         Datos.esMayorista no existe y llamarla tira un TypeError que mata el
         render de TODA la ficha. Paso el 13/10/2026 en produccion, con la
         ficha en blanco. Sin la funcion se asume que no es mayorista, que es
         lo correcto: se le muestra la invitacion. */
      ((Datos.esMayorista && Datos.esMayorista()) ? '' :
        '<p class="producto__mayorista">' +
          '<a href="cuenta.html#mayorista">¿Comprás por cantidad? Pedí tu cuenta mayorista →</a>' +
        '</p>') +
      // Aviso de stock, con el mismo criterio que las tarjetas del catálogo.
      '<div data-stock>' +
        (function (av) {
          return av ? '<p class="stock ' + av.clase + '">' + av.texto + '</p>' : '';
        })(Vitalica.avisoStock(p)) +
      '</div>' +
      '<p class="producto__resumen">' + p.resumen + '</p>' +
      statsHTML + saboresHTML +
      '<div class="producto__compra">' +
        '<div class="selector-cantidad">' +
          '<button type="button" data-menos aria-label="Restar uno">−</button>' +
          '<input type="text" inputmode="numeric" data-cantidad value="1" aria-label="Cantidad">' +
          '<button type="button" data-mas aria-label="Sumar uno">+</button>' +
        '</div>' +
        '<button class="btn btn--primario btn--grande" data-agregar>Agregar al carrito</button>' +
      '</div>' +
      /* La cuenta a la vista: "3 × Gs. 200.000". Existe siempre y arranca
         oculta; refrescar() la muestra solo cuando se lleva más de uno.
         Así queda claro que el número del botón es el total y el de arriba
         es el de una unidad. */
      '<p class="producto__cuenta" data-cuenta hidden></p>' +
      '<a class="btn btn--whatsapp producto__whatsapp" target="_blank" rel="noopener" href="' +
        Vitalica.linkWhatsapp('Hola Vitalica, quiero consultar por ' + p.nombre + '.') +
        '">Consultar por WhatsApp</a>' +
      /* LA FICHA, ACÁ MISMO  ·  rehecho el 8/10/2026
         ------------------------------------------------------------------
         Antes acá había un botón "Más información" con una flecha, y la
         ficha técnica vivía media página más abajo, después de los
         beneficios, la descripción y los ingredientes. Facu lo dijo claro
         mirando la página de BPN: nadie va a bajar tanto para ver cuántas
         proteínas tiene.

         Y tiene razón en algo más de fondo: la tabla nutricional, el modo de
         uso y las contraindicaciones no son material de lectura, son datos
         que se consultan ANTES de decidir la compra. Estaban después del
         botón de comprar, que es como poner la etiqueta del envase en la
         caja del supermercado.

         Ahora van pegados al botón, plegados. Se llenan más abajo en el
         archivo, cuando ya están armados los tres acordeones. */
      '<div class="producto__ficha" data-ficha-aqui></div>' +
    '</div>';

  var input = cont.querySelector('[data-cantidad]');
  function cantidad() { var n = parseInt(input.value, 10); return (isNaN(n) || n < 1) ? 1 : n; }
  /* Los tres avisan a refrescar(). Antes no lo hacían, y por eso el precio
     del botón se quedaba clavado en el de una unidad por más que se
     cambiara la cantidad. */
  function cambiarCantidad(n) {
    input.value = Math.max(1, n);
    refrescar();
  }
  cont.querySelector('[data-menos]').addEventListener('click', function () { cambiarCantidad(cantidad() - 1); });
  cont.querySelector('[data-mas]').addEventListener('click', function () { cambiarCantidad(cantidad() + 1); });
  input.addEventListener('change', function () { cambiarCantidad(cantidad()); });
  input.addEventListener('input',  function () { refrescar(); });
  /* ---- Estado del selector de variante -----------------------------------
     Guardamos qué sabor y qué presentación están elegidos, y de ahí sale la
     variante (el código de barras). Si el producto tiene una sola variante,
     igual la usamos: así el pedido siempre lleva la identidad exacta. */

  function varianteActual() {
    if (!variantes.length) return null;

    var v = variantes.find(function (x) {
      return (!saborSel || x.sabor === saborSel) && (!tamanoSel || x.tamano === tamanoSel);
    });
    if (v) return v;

    /* EL SABOR MANDA SOBRE LA PRESENTACIÓN  ·  19/10/2026
       ------------------------------------------------------------------
       Acá había un `return v || variantes[0]`. Cuando la combinación no
       existía —y existían caminos para llegar a eso— devolvía la primera
       variante del producto EN SILENCIO: otro sabor, el que viniera
       primero. El carrito y el pedido salían con un producto que la
       persona nunca eligió.

       El orden de preferencia ahora es explícito:

         1. la combinación exacta;
         2. cualquiera del SABOR elegido, aunque sea otra presentación;
         3. recién al final, la primera.

       Sabor y presentación no valen lo mismo. Mandar 700 g en vez de
       2270 g es un error de tamaño que se ve y se corrige; mandar vainilla
       en vez de chocolate es mandar otro producto. */
    if (saborSel) {
      var mismoSabor = variantes.find(function (x) { return x.sabor === saborSel; });
      if (mismoSabor) return mismoSabor;
    }
    return variantes[0];
  }

  /* El precio unitario de la variante elegida, como número. Lo escribe
     refrescar() al pintar el precio y lo usa el botón para el total. Es null
     cuando el precio que se muestra es un "desde", porque ahí multiplicar
     por la cantidad daría un total que no es el que se va a cobrar. */
  var precioUnitario = null;

  /* La barra fija de celular se arma más abajo, después de la primera
     corrida de refrescar(). Deja acá su función de actualización para que
     refrescar() pueda llamarla sin saber nada de ella. Mientras no exista,
     refrescar() simplemente no la llama. */
  var barraFijaCopiarPrecio = null;

  var elPrecio = cont.querySelector('[data-precio]');
  var elStock  = cont.querySelector('[data-stock]');
  var elNota   = cont.querySelector('.producto__precio-nota');

  /* Repinta precio, stock, foto y qué combinaciones están disponibles. */
  function refrescar() {
    var v = varianteActual();

    /* ---- La foto sigue al sabor elegido ----------------------------------
       Cada variante puede tener su propio packshot (ver VITALICA_VARIANTES en
       data.js). Si el cliente elige Frutilla, ve el envase de frutilla.

       No todas las variantes tienen foto propia: las que faltan caen a la
       imagen general del producto, que es la que estaba antes. Nunca queda un
       hueco, y a medida que lleguen más packshots aparecen solos. */
    var elFoto = cont.querySelector('[data-foto-principal]');
    if (elFoto && v) {
      // No es 'v.imagen || p.imagen': si la variante no tiene foto propia, la
      // genérica del producto es la bolsa de 2270 g, y un sabor de 700 g
      // terminaba mostrando el envase del tamaño equivocado. El helper mete
      // en el medio la foto por tamaño.
      var nueva = Datos.imagenVariante(p.id, v, p.imagen);
      // El src se toca solo si cambió, para no forzar una recarga innecesaria.
      if (elFoto.getAttribute('src') !== nueva) elFoto.setAttribute('src', nueva);
      // El alt, en cambio, se actualiza SIEMPRE: dos variantes pueden compartir
      // la misma foto de respaldo (Vainilla y Vainilla Ice Cream en 2270 g usan
      // las dos el packshot del tamaño), y si el alt viviera dentro del if de
      // arriba se quedaría describiendo la variante anterior.
      var etiqueta = Datos.etiquetaVariante(v);
      elFoto.setAttribute('alt', p.nombre + (etiqueta ? ' — ' + etiqueta : ''));

      /* Cuando la foto que se está mostrando es la de OTRA presentación del
         mismo sabor, se avisa. El envase lleva el peso impreso en la
         etiqueta, así que sin este renglón alguien puede leer "1505 g" en la
         bolsa mientras arriba eligió 700 g y creer que lleva el grande.
         Desaparece solo en cuanto llegue el packshot que falta. */
      // OJO con el nombre: arriba ya hay un `elNota`, que es el aviso del
      // PRECIO. Si esta variable se llamara igual, al declararla con var
      // pisaría a la otra en toda la función y el bloque del precio terminaría
      // escondiendo esta nota en vez de la suya. Pasó exactamente eso.
      /* La escala del mayorista para ESTA variante. Se repinta con cada
         cambio de sabor o presentación porque los cortes van por código de
         barras: el sobre y la bolsa no tienen la misma escala.

         Si no hay sesión de mayorista, cortesMayorista() devuelve [] y el
         bloque queda oculto y vacío. Ese es el camino de todos los días. */
      var elCortes = cont.querySelector('[data-cortes]');
      if (elCortes) {
        /* Mismo cuidado que arriba: si data.js es anterior al trabajo de
           mayoristas, esta funcion no existe. Sin ella no hay escala que
           mostrar, que es exactamente lo que corresponde. */
        var cortes = Datos.cortesMayorista ? Datos.cortesMayorista(v.codigo) : [];
        if (!cortes.length) {
          elCortes.hidden = true;
          elCortes.innerHTML = '';
        } else {
          var cant = cantidad();
          elCortes.hidden = false;
          elCortes.innerHTML =
            '<p class="producto__cortes-titulo">Tu escala mayorista</p>' +
            '<ul class="producto__cortes-lista">' +
              cortes.map(function (c, i) {
                var hasta = cortes[i + 1] ? (Number(cortes[i + 1].desde) - 1) : null;
                var rango = hasta
                  ? Number(c.desde) + '–' + hasta + ' un.'
                  : Number(c.desde) + '+ un.';
                /* Se marca en cuál está parado ahora mismo. Sin eso la tabla
                   es información; con eso es "te falta poco para la
                   siguiente", que es lo que mueve el pedido. */
                var activo = (cant >= Number(c.desde)) &&
                             (!cortes[i + 1] || cant < Number(cortes[i + 1].desde));
                return '<li' + (activo ? ' class="es-actual"' : '') + '>' +
                         '<span>' + rango + '</span>' +
                         '<strong>' + Vitalica.formatearGs(Number(c.precio)) + '</strong>' +
                       '</li>';
              }).join('') +
            '</ul>';
        }
      }

      var elNotaFoto = cont.querySelector('[data-nota-foto]');
      if (elNotaFoto) {
        var notaFoto = Datos.notaFotoVariante(p.id, v);
        elNotaFoto.textContent = notaFoto;
        elNotaFoto.hidden = !notaFoto;
      }
    }

    /* La tira de miniaturas también sigue al sabor elegido: las fotos están
       indexadas por código de barras, así que son las del envase de ESTA
       variante. Se redibuja entera en vez de ir tocando <img> uno por uno,
       porque la cantidad de fotos cambia de una variante a otra.

       En la primera pasada esto no hace nada — refrescar() corre antes de que
       exista `cajaGaleria` y pintarGaleria() sale por la puerta de atrás. El
       primer dibujo lo hace la llamada que está al final del bloque de la
       galería; de ahí en adelante manda esta línea. */
    if (typeof pintarGaleria === 'function') pintarGaleria(v);

    // --- Precio de la variante elegida ---
    // Si Odoo todavía no publica precios por variante, dejamos el precio
    // "desde" del producto. Nunca mostramos un número inventado.
    if (elPrecio && v) {
      var pv = Datos.precioVariante(v.codigo);

      /* EL CORTE POR CANTIDAD, TAMBIÉN ACÁ  ·  12/10/2026
         ------------------------------------------------------------------
         precioVariante() da el precio de UNA unidad. Para un mayorista que
         está por llevar ocho, el precio de una unidad no es el que va a
         pagar.

         Sin esta línea la ficha decía 248.000 y el botón sumaba 8 × 248.000,
         mientras el carrito -que sí mira la cantidad- cobraba 240.000. El
         cliente veía un número en la ficha y otro en el carrito, y aunque la
         diferencia fuera a su favor, un sitio que se contradice solo no se
         usa para pedir dos millones de guaraníes. */
      if (pv != null && Datos.precioPorCantidad) {
        pv = Datos.precioPorCantidad(v.codigo, cantidad(), pv);
      }

      /* EL PRECIO ESPECIAL SE MUESTRA COMO TAL  ·  19/10/2026
         ------------------------------------------------------------------
         Pedido de Diego. Hasta hoy, un cliente con lista acordada veía el
         número bajo y nada más: no sabía que era un precio especial. Un
         descuento que no se ve es un descuento que no agradece nadie.

         Ahora ve el de góndola tachado y abajo el suyo.

         Esto es solo para quien tiene la sesión iniciada y lista asignada.
         Al que escribe un RUC en el formulario se le avisa que tiene precio
         especial, pero NO se le muestra el número: un RUC está impreso en
         todas las facturas de esa empresa. Ver api/ruc.php. */
      var dos = Datos.preciosDe ? Datos.preciosDe(v.codigo, cantidad()) : null;

      if (dos && dos.especial != null) {
        precioUnitario = dos.especial;
        elPrecio.innerHTML =
          '<s class="precio-antes precio-antes--arriba">' +
            Vitalica.formatearGs(dos.gondola) +
          '</s>' +
          '<span class="precio-especial">' + Vitalica.formatearGs(dos.especial) + '</span>' +
          '<span class="precio-especial__lbl">Tu precio</span>';
        if (elNota) { elNota.hidden = true; }

      } else if (pv != null) {
        // Precio exacto de la variante elegida. Sin "Desde": ya no hay dudas.
        // Si hay promo vigente, se aplica sobre ESTE precio (no sobre el más
        // barato del producto) y se muestra el de lista tachado al lado.
        var conP = Datos.conPromo(pv, p.id);
        precioUnitario = conP.precio;      // el número que se cobra, para el total
        if (conP.precioAntes != null) {
          elPrecio.innerHTML = Vitalica.formatearGs(conP.precio) +
            ' <s class="precio-antes">' + Vitalica.formatearGs(conP.precioAntes) + '</s>';
        } else {
          elPrecio.textContent = Vitalica.formatearGs(pv);
        }
        if (elNota) { elNota.hidden = true; }
      } else {
        var base = Datos.conPromo(p.precio, p.id);
        /* Sin precio por variante, el número de arriba es un "desde": NO se
           puede multiplicar por la cantidad sin mentir. Se deja en null y el
           botón muestra el precio suelto, sin total. */
        precioUnitario = (p.precio != null && !p.precioDesde) ? base.precio : null;
        var desde = (p.precio != null && p.precioDesde) ? 'Desde ' : '';
        elPrecio.innerHTML = base.precioAntes == null
          ? desde + Vitalica.formatearGs(p.precio)
          : desde + Vitalica.formatearGs(base.precio) +
            ' <s class="precio-antes">' + Vitalica.formatearGs(base.precioAntes) + '</s>';
        /* Sin precio por variante no podemos decir cuánto sale ESTA
           presentación. Dejar solo "Desde Gs. X" haría creer que el envase
           grande cuesta lo mismo que el chico, así que lo aclaramos.
           Este aviso desaparece solo en cuanto el sync de Odoo traiga los
           precios por variante. */
        if (elNota) {
          if (p.precio == null) {
            elNota.textContent = 'Precio a confirmar — consultanos por WhatsApp';
            elNota.hidden = false;
          } else if (mostrarTamano) {
            elNota.textContent = 'El precio final depende de la presentación. Te lo confirmamos por WhatsApp.';
            elNota.hidden = false;
          } else {
            elNota.hidden = true;
          }
        }
      }
    }

    /* --- El precio, también adentro del botón ----------------------------
       BPN pone el precio dentro del botón de compra: "ADD TO CART - $41.24".
       La razón es que el botón suele ser lo único que se mira antes de
       hacer clic, y en celular el precio ya quedó fuera de la pantalla.

       Se copia el precio que se acaba de pintar en vez de recalcularlo, así
       no hay forma de que los dos números se contradigan: toda la lógica de
       promos, "Desde" y precio por variante sigue viviendo en un solo lugar.

       El <span> se escribe siempre; que se vea o no lo decide el CSS. */
    /* EL BOTÓN DICE QUÉ SE ESTÁ AGREGANDO  ·  19/10/2026
       ----------------------------------------------------------------------
       La ficha abre con el primer sabor ya elegido. Quien no toca los botones
       y aprieta "Agregar" se lleva ese, sin enterarse de que había que elegir
       — y después el pedido sale con un sabor que la persona nunca quiso.

       El botón ahora lo dice: "Agregar al carrito · Cookies · 700 g". No
       obliga a nada ni agrega un paso; solo pone a la vista lo que está por
       pasar, justo donde la persona está mirando cuando decide. */
    var elBoton = cont.querySelector('[data-agregar]');
    if (elBoton && v) {
      var spanV = elBoton.querySelector('.btn__variante');
      if (!spanV) {
        spanV = document.createElement('span');
        spanV.className = 'btn__variante';
        elBoton.appendChild(spanV);
      }
      var partes = [];
      if (v.sabor)  partes.push(v.sabor);
      if (v.tamano) partes.push(v.tamano);
      spanV.textContent = partes.length ? partes.join(' · ') : '';
    }

    if (elBoton && elPrecio) {
      var spanP = elBoton.querySelector('.btn__precio');
      if (!spanP) {
        spanP = document.createElement('span');
        spanP.className = 'btn__precio';
        elBoton.appendChild(spanP);
      }

      /* EL BOTÓN MUESTRA EL TOTAL, NO EL PRECIO DE UNO
         ------------------------------------------------------------------
         Antes copiaba tal cual el número grande de arriba. Con cantidad 1
         daba igual, pero al poner 3 la ficha mostraba "Gs. 200.000" en dos
         lugares distintos y ninguno de los dos era lo que se iba a cobrar.
         No se entendía cuál era el monto de verdad.

         Ahora cada número dice una cosa sola:
           arriba  → cuánto sale UNO
           abajo   → cuánto se agrega al carrito, ya multiplicado

         Y cuando hay más de uno aparece el renglón "3 × Gs. 200.000", que es
         la cuenta a la vista. */
      var cant = cantidad();
      if (precioUnitario != null) {
        spanP.textContent = Vitalica.formatearGs(precioUnitario * cant);
      } else {
        // Precio "desde" o a confirmar: se copia el texto de arriba y no se
        // multiplica nada. El primer nodo es el precio que se cobra (cuando
        // hay promo, adentro de [data-precio] también vive el tachado).
        var primero = elPrecio.firstChild;
        spanP.textContent = primero && primero.nodeType === 3
          ? primero.nodeValue.trim()
          : elPrecio.textContent.trim();
      }

      if (barraFijaCopiarPrecio) barraFijaCopiarPrecio();

      // El renglón de la cuenta, solo si hay más de una unidad.
      var elCuenta = cont.querySelector('[data-cuenta]');
      if (elCuenta) {
        var hayCuenta = (precioUnitario != null && cant > 1);
        elCuenta.textContent = hayCuenta
          ? cant + ' × ' + Vitalica.formatearGs(precioUnitario)
          : '';
        elCuenta.hidden = !hayCuenta;
      }
    }

    // --- Stock de la variante elegida ---
    if (elStock && v) {
      var sv = Datos.stockVariante(v.codigo);
      var av = (sv != null)
        ? Vitalica.avisoStock({ stock: sv })
        : Vitalica.avisoStock(p);
      elStock.innerHTML = av ? '<p class="stock ' + av.clase + '">' + av.texto + '</p>' : '';
    }

    // --- Apagar las presentaciones que no existen para el sabor elegido ---
    var posibles = Datos.tamanosDe(p.id, saborSel);
    var apagadas = 0;
    cont.querySelectorAll('[data-tipo="tamano"]').forEach(function (b) {
      var existe = posibles.indexOf(b.dataset.valor) !== -1;
      b.disabled = !existe;
      b.title = existe ? '' : 'No disponible en ' + saborSel;
      if (!existe) apagadas++;
    });

    /* Y SE DICE EN PANTALLA, NO SOLO EN EL TOOLTIP  ·  21/10/2026
       --------------------------------------------------------------------
       Las presentaciones que no existen en el sabor elegido se tachan y se
       dejan a la vista, que está bien: esconderlas dejaría a la persona
       preguntándose si existen. El problema era que el MOTIVO vivía solo en
       el title, o sea en el tooltip.

       Facundo abrió la ficha del Chocolate Dubai y preguntó "¿qué pasó
       visualmente acá?". Si a quien lo construyó le resulta raro, a un
       cliente le resulta roto: tachado y gris, con el mismo subrayado que
       usamos para los precios viejos, parece un error de carga.

       Y en el celular es peor: no hay hover, así que el tooltip no existe.
       La mitad del tráfico no tenía forma de enterarse.

       Ahora el motivo va escrito abajo, y nombra el sabor y las
       presentaciones que sí hay, que es lo que la persona necesita para
       decidir: o cambia de sabor, o cambia de tamaño. */
    var aviso = cont.querySelector('[data-aviso-tamanos]');
    if (aviso) {
      if (apagadas && posibles.length) {
        var lista = posibles.length === 1
          ? posibles[0]
          : posibles.slice(0, -1).join(', ') + ' y ' + posibles[posibles.length - 1];
        aviso.textContent = saborSel + ' viene solo en ' + lista + '.';
        aviso.hidden = false;
      } else {
        aviso.textContent = '';
        aviso.hidden = true;
      }
    }

    // --- Marcar los elegidos ---
    cont.querySelectorAll('.variante-chip').forEach(function (b) {
      var elegido = (b.dataset.tipo === 'sabor')  ? (b.dataset.valor === saborSel)
                  : (b.dataset.tipo === 'tamano') ? (b.dataset.valor === tamanoSel)
                  : false;
      b.setAttribute('aria-pressed', elegido ? 'true' : 'false');
    });
  }

  cont.querySelectorAll('.variante-chip').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.disabled) return;
      if (b.dataset.tipo === 'sabor') {
        saborSel = b.dataset.valor;
        // Si la presentación elegida no existe para el sabor nuevo, pasamos
        // a la primera que sí exista, en vez de dejar una combinación falsa.
        var posibles = Datos.tamanosDe(p.id, saborSel);
        if (posibles.indexOf(tamanoSel) === -1 && posibles.length) tamanoSel = posibles[0];
      } else {
        tamanoSel = b.dataset.valor;

        /* Y LO MISMO AL REVÉS  ·  19/10/2026
           --------------------------------------------------------------
           Esta rama no comprobaba nada. Si alguien elegía Chocolate Dubai
           —que solo viene en 700 g— y después tocaba 2270 g, quedaba una
           combinación que no existe. varianteActual() no la encontraba y
           caía en variantes[0], o sea el PRIMER sabor del producto.

           Resultado: el carrito y el pedido salían con un sabor que la
           persona nunca eligió. Eso no es un número mal mostrado, es
           despachar otra cosa.

           Si el sabor elegido no viene en esta presentación, se pasa al
           primero que sí la tenga. Se cambia lo que la persona NO acaba de
           tocar, igual que en la rama de arriba. */
        var conEseTamano = variantes.filter(function (v) {
          return v.tamano === tamanoSel;
        });
        var sigueExistiendo = conEseTamano.some(function (v) {
          return v.sabor === saborSel;
        });
        if (!sigueExistiendo && conEseTamano.length) saborSel = conEseTamano[0].sabor;
      }
      refrescar();
    });
  });

  if (hayOpciones) refrescar();

  function agregarAlCarrito() {
    var v = varianteActual();
    Carrito.agregar(p.id, cantidad(), v ? v.codigo : null);

    /* AddToCart para Meta. Si la persona rechazó las cookies esto no hace
       nada: el aviso vive en analitica.js y ahí se decide. */
    if (window.VitalicaCookies && VitalicaCookies.evento) {
      VitalicaCookies.evento('AddToCart', {
        content_ids: [v ? v.codigo : p.id],
        content_name: p.nombre,
        content_type: 'product',
        value: precioUnitario || p.precio || 0,
        currency: 'PYG'
      });
    }
    if (Vitalica.abrirCarrito) Vitalica.abrirCarrito();
  }
  cont.querySelector('[data-agregar]').addEventListener('click', agregarAlCarrito);

  /* ======================================================================
     BARRA FIJA DE COMPRA (celular)
     ----------------------------------------------------------------------
     Aparece cuando el botón real sale de la pantalla. La ficha es larga
     —beneficios, ingredientes, guía de uso, preguntas frecuentes— y la
     decisión de comprar puede tomarse en cualquier punto de esa lectura.
     Si en ese momento el botón quedó tres pantallas arriba, se pierde.

     Refleja siempre la variante y la cantidad elegidas, y agrega exactamente
     lo mismo que el botón de arriba: comparten la misma función.
     ====================================================================== */
  (function barraFija() {
    var btnReal = cont.querySelector('[data-agregar]');
    if (!btnReal) return;

    var barra = document.createElement('div');
    barra.className = 'compra-fija';
    barra.innerHTML =
      '<span class="compra-fija__info">' +
        '<span class="compra-fija__nombre">' + p.nombre + '</span>' +
        '<span class="compra-fija__precio" data-precio-fijo></span>' +
      '</span>' +
      '<button type="button" class="btn btn--primario" data-agregar-fijo>Agregar</button>';
    document.body.appendChild(barra);
    document.body.classList.add('con-compra-fija');

    var elPrecioFijo = barra.querySelector('[data-precio-fijo]');
    barra.querySelector('[data-agregar-fijo]').addEventListener('click', agregarAlCarrito);

    /* Copia el TOTAL que muestra el botón de arriba, no el precio de una
       unidad. La barra tiene su propio botón "Agregar" y hace exactamente lo
       mismo, así que tiene que decir el mismo número: si arriba dice
       Gs. 600.000 por tres unidades y acá abajo dijera Gs. 200.000, uno de
       los dos está mintiendo.

       Se copia en vez de recalcular para que la cuenta siga viviendo en un
       solo lugar. */
    function copiarPrecio() {
      if (!elPrecioFijo) return;
      var spanP = btnReal.querySelector('.btn__precio');
      if (spanP && spanP.textContent.trim()) {
        elPrecioFijo.textContent = spanP.textContent.trim();
      } else if (elPrecio) {
        elPrecioFijo.innerHTML = elPrecio.innerHTML;
      }
    }
    copiarPrecio();
    barraFijaCopiarPrecio = copiarPrecio;   // refrescar() la vuelve a llamar

    /* IntersectionObserver en vez de escuchar el scroll: el navegador avisa
       solo cuando el botón entra o sale de la vista, sin hacer cuentas en
       cada píxel de desplazamiento. */
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entradas) {
        entradas.forEach(function (e) {
          barra.classList.toggle('compra-fija--visible', !e.isIntersecting);
        });
      }, { rootMargin: '0px 0px -40px 0px' }).observe(btnReal);
    } else {
      // Navegador viejo: la dejamos siempre visible antes que no mostrarla.
      barra.classList.add('compra-fija--visible');
    }
  })();

  /* ======================================================================
     GALERÍA DE FOTOS
     ----------------------------------------------------------------------
     La ficha mostraba UNA foto. Ahora muestra todas las que hay del envase
     que está elegido: frente, dorso con la tabla nutricional, perfil, 3/4.

     DE DÓNDE SALEN
     Del código de barras, no del producto: VITALICA_GALERIA (data.js) las
     tiene indexadas por código porque son fotos de un envase concreto. La
     bolsa de Frutilla de 700 g no es la de Doble Chocolate de 2270 g, y si
     la galería colgara del producto se verían fotos del sabor equivocado.

     POR ESO SE REDIBUJA AL CAMBIAR DE SABOR
     La función se llama desde refrescar(), que es lo que corre cada vez que
     alguien toca el selector. Antes esto era un IIFE que se ejecutaba una
     sola vez al cargar; con fotos por variante eso ya no alcanza.

     Y PORQUE ESTO YA FALLÓ UNA VEZ: los listeners se ponen UNA sola vez,
     sobre la caja, y no en cada redibujo. Si se agregaran adentro de
     pintarGaleria(), cada cambio de sabor sumaría otro listener sobre el
     mismo elemento y al décimo clic el manejador correría diez veces.
     ====================================================================== */
  var cajaGaleria = cont.querySelector('[data-galeria]');

  function pintarGaleria(v) {
    var foto = cont.querySelector('[data-foto-principal]');
    if (!cajaGaleria || !foto) return;

    // La primera miniatura es siempre el packshot que ya se está mostrando.
    var packshot = v ? Datos.imagenVariante(p.id, v, p.imagen) : p.imagen;
    var extras = v ? Datos.galeria(v.codigo) : [];

    // Si la galería solo tendría el packshot, no hay galería: una tira de
    // una sola miniatura no sirve para nada y ocupa lugar.
    if (!extras.length) {
      cajaGaleria.hidden = true;
      cajaGaleria.innerHTML = '';
      return;
    }

    var fotos = [packshot].concat(extras);
    var etiqueta = v ? Datos.etiquetaVariante(v) : '';
    var nombre = p.nombre + (etiqueta ? ' — ' + etiqueta : '');

    cajaGaleria.innerHTML = fotos.map(function (src, i) {
      return '<button type="button" class="producto__miniatura' +
               (i === 0 ? ' es-activa' : '') + '" ' +
               'data-src="' + src + '" aria-pressed="' + (i === 0) + '">' +
               '<img src="' + src + '" alt="' + nombre + ' — foto ' + (i + 1) + '" ' +
               'loading="lazy" width="120" height="120">' +
             '</button>';
    }).join('');
    cajaGaleria.hidden = false;
  }

  if (cajaGaleria) {
    cajaGaleria.addEventListener('click', function (e) {
      var btn = e.target.closest('.producto__miniatura');
      if (!btn) return;
      var foto = cont.querySelector('[data-foto-principal]');
      if (foto) foto.src = btn.dataset.src;
      cajaGaleria.querySelectorAll('.producto__miniatura').forEach(function (b) {
        b.classList.toggle('es-activa', b === btn);
        b.setAttribute('aria-pressed', b === btn);
      });
    });

    /* Si una foto de la lista no está en el servidor, la miniatura se saca en
       vez de dejar el ícono de imagen rota. El listener va en captura porque
       `error` no burbujea. */
    cajaGaleria.addEventListener('error', function (e) {
      var img = e.target;
      if (img && img.tagName === 'IMG' && img.closest('.producto__miniatura')) {
        img.closest('.producto__miniatura').remove();
      }
    }, true);
  }

  // Primer dibujo. Después lo mantiene al día refrescar().
  pintarGaleria(typeof varianteActual === 'function' ? varianteActual() : null);

  /* ======================================================================
     VISOR DE FOTOS  ·  la imagen en grande, encima de la página
     ----------------------------------------------------------------------
     Pedido: "que se pueda hacer zoom a la imagen, o si se abre en una
     ventana emergente para ver más".

     Se hizo la segunda: un visor que ocupa la pantalla. Es mejor que el
     zoom con lupa por dos motivos concretos de esta tienda:

       · La mitad de las fotos son el DORSO del envase, con la tabla
         nutricional. Eso es letra chica de verdad: con una lupa de 2x sobre
         una foto de 520 px no se lee igual. En el visor la foto se muestra
         a su tamaño real (900 px) y encima se puede acercar más.
       · En celular no hay mouse, así que la lupa al pasar por encima
         directamente no existe. El visor funciona igual en los dos.

     CÓMO SE MANEJA
       · Tocar la foto grande, o cualquier miniatura ya activa, lo abre.
       · Flechas ← → para moverse entre las fotos de esa variante.
       · Clic en la foto (o el botón +) para acercar; otra vez para alejar.
       · Esc, el botón × o un clic en el fondo lo cierran.

     ACCESIBILIDAD: mientras está abierto se bloquea el desplazamiento del
     fondo y el foco vuelve a la foto al cerrarlo, para que quien navega con
     teclado no quede perdido al final de la página.
     ====================================================================== */
  var visor = null;
  var visorFotos = [];
  var visorIndice = 0;

  function fotosDeLaVariante() {
    var v = typeof varianteActual === 'function' ? varianteActual() : null;
    var packshot = v ? Datos.imagenVariante(p.id, v, p.imagen) : p.imagen;
    return [packshot].concat(v ? Datos.galeria(v.codigo) : []);
  }

  function crearVisor() {
    if (visor) return visor;
    visor = document.createElement('div');
    visor.className = 'visor';
    visor.setAttribute('role', 'dialog');
    visor.setAttribute('aria-modal', 'true');
    visor.setAttribute('aria-label', 'Fotos de ' + p.nombre);
    visor.innerHTML =
      '<div class="visor__fondo" data-visor-cerrar></div>' +
      '<div class="visor__caja">' +
        '<img class="visor__foto" alt="" data-visor-foto>' +
      '</div>' +
      '<button type="button" class="visor__btn visor__btn--cerrar" data-visor-cerrar ' +
              'aria-label="Cerrar">&times;</button>' +
      '<button type="button" class="visor__btn visor__btn--antes" data-visor-mover="-1" ' +
              'aria-label="Foto anterior">&#8249;</button>' +
      '<button type="button" class="visor__btn visor__btn--luego" data-visor-mover="1" ' +
              'aria-label="Foto siguiente">&#8250;</button>' +
      '<p class="visor__pie" data-visor-pie></p>';
    document.body.appendChild(visor);

    visor.addEventListener('click', function (e) {
      if (e.target.closest('[data-visor-cerrar]')) { cerrarVisor(); return; }
      var mover = e.target.closest('[data-visor-mover]');
      if (mover) { moverVisor(parseInt(mover.dataset.visorMover, 10)); return; }
      // Clic sobre la foto: acerca y aleja.
      if (e.target.closest('[data-visor-foto]')) visor.classList.toggle('visor--cerca');
    });
    return visor;
  }

  function pintarVisor() {
    var img = visor.querySelector('[data-visor-foto]');
    var pie = visor.querySelector('[data-visor-pie]');
    img.src = visorFotos[visorIndice];
    img.alt = p.nombre + ' — foto ' + (visorIndice + 1) + ' de ' + visorFotos.length;
    // Cada foto arranca sin acercar: si no, al pasar a la siguiente se
    // quedaba en el mismo zoom y se veía un recorte al azar.
    visor.classList.remove('visor--cerca');
    if (pie) pie.textContent = (visorIndice + 1) + ' / ' + visorFotos.length;
    // Con una sola foto, las flechas sobran.
    var solaUna = visorFotos.length < 2;
    visor.querySelectorAll('[data-visor-mover]').forEach(function (b) { b.hidden = solaUna; });
  }

  function moverVisor(paso) {
    if (!visorFotos.length) return;
    // Da la vuelta: de la última pasa a la primera. Llegar al final y que no
    // pase nada se siente como que la página se trabó.
    visorIndice = (visorIndice + paso + visorFotos.length) % visorFotos.length;
    pintarVisor();
  }

  function abrirVisor(src) {
    visorFotos = fotosDeLaVariante();
    if (!visorFotos.length) return;
    var i = visorFotos.indexOf(src);
    visorIndice = i >= 0 ? i : 0;
    crearVisor();
    pintarVisor();
    document.body.classList.add('con-visor');
    requestAnimationFrame(function () { visor.classList.add('visor--abierto'); });
  }

  function cerrarVisor() {
    if (!visor) return;
    visor.classList.remove('visor--abierto', 'visor--cerca');
    document.body.classList.remove('con-visor');
    var foto = cont.querySelector('[data-foto-principal]');
    if (foto) foto.focus({ preventScroll: true });
  }

  (function engancharVisor() {
    var foto = cont.querySelector('[data-foto-principal]');
    if (!foto) return;

    // La foto grande pasa a ser un control: se abre con el mouse y con Enter.
    foto.setAttribute('tabindex', '0');
    foto.setAttribute('role', 'button');
    foto.setAttribute('aria-label', 'Ampliar la foto de ' + p.nombre);
    foto.classList.add('producto__foto--ampliable');

    foto.addEventListener('click', function () { abrirVisor(foto.getAttribute('src')); });
    foto.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirVisor(foto.getAttribute('src')); }
    });

    /* ACÁ HABÍA UN LISTENER QUE SE SACÓ EL 8/10/2026.
       --------------------------------------------------------------------
       La idea era: tocar la miniatura que YA está elegida abre el visor; la
       primera vez solo cambia la foto grande. Nunca funcionó así, y el error
       es de los que no se ven leyendo el código de a una línea.

       Sobre esta misma caja hay dos listeners de click. El primero —el que
       cambia la foto grande— le pone la clase 'es-activa' al botón tocado.
       Este corría después y preguntaba si el botón tenía 'es-activa'... que
       el primero le acababa de poner. La respuesta era siempre que sí, así
       que el zoom se abría desde el primer toque. Facu lo reportó: "toco acá
       y me abre en zoom, ¿por qué?".

       Se podía arreglar guardando el estado anterior antes de tocarlo. No se
       hizo, porque el comportamiento tampoco era el correcto: en cualquier
       tienda la miniatura cambia la foto y la foto grande abre el zoom. Que
       la miniatura haga dos cosas distintas según cuántas veces la tocaste
       es una regla que nadie va a descubrir y que sorprende cuando aparece.

       Queda una sola regla: la miniatura elige, la foto grande amplía. */

    document.addEventListener('keydown', function (e) {
      if (!visor || !visor.classList.contains('visor--abierto')) return;
      if (e.key === 'Escape')     { cerrarVisor(); }
      else if (e.key === 'ArrowLeft')  { moverVisor(-1); }
      else if (e.key === 'ArrowRight') { moverVisor(1); }
    });
  })();

  /* ===== Helpers de render ===== */
  function li(arr) { return arr.map(function (x) { return '<li>' + x + '</li>'; }).join(''); }

  var beneficios = (p.beneficios || []).map(function (b) {
    return '<div class="beneficio-card"><span class="beneficio-card__icono">' + Vitalica.iconoBeneficio(b.icono) +
           '</span><h3>' + b.titulo + '</h3><p>' + b.texto + '</p></div>';
  }).join('');

  var ingredientes = (p.ingredientes || []).map(function (i) {
    return '<div class="ingrediente"><h3>' + i.nombre + '</h3><p>' + i.texto + '</p></div>';
  }).join('');

  // Lo que sí / lo que no
  var siNo = '';
  if ((g.siSirve && g.siSirve.length) || (g.noSirve && g.noSirve.length)) {
    siNo = '<section class="seccion"><div class="contenedor">' +
      '<div class="encabezado-seccion centrado"><p class="eyebrow">Expectativas reales</p><h2>Lo que sí hace (y lo que no)</h2></div>' +
      '<div class="sino-grid">' +
        (g.siSirve ? '<div class="sino sino--si"><h3>Para esto sí sirve</h3><ul>' + li(g.siSirve) + '</ul></div>' : '') +
        (g.noSirve ? '<div class="sino sino--no"><h3>Para esto no</h3><ul>' + li(g.noSirve) + '</ul></div>' : '') +
      '</div></div></section>';
  }

  // Cómo tomarla (reemplaza el "modo de uso" genérico)
  var comoTomar = '';
  if (g.comoTomar) {
    comoTomar = '<section class="seccion seccion--suave"><div class="contenedor guia-uso">' +
      '<div class="encabezado-seccion"><p class="eyebrow">Modo de uso</p><h2>Cómo tomarla</h2></div>' +
      '<p class="guia-uso__dosis">' + g.comoTomar + '</p>' +
      (g.pasos ? '<ol class="guia-pasos">' + li(g.pasos) + '</ol>' : '') +
    '</div></section>';
  }

  // Qué esperar (línea de tiempo)
  var queEsperar = '';
  if (g.queEsperar && g.queEsperar.length) {
    queEsperar = '<section class="seccion"><div class="contenedor">' +
      '<div class="encabezado-seccion centrado"><p class="eyebrow">Resultados reales</p><h2>Qué esperar</h2></div>' +
      '<div class="timeline">' + g.queEsperar.map(function (e) {
        return '<div class="timeline__item"><span class="timeline__etapa">' + e.etapa + '</span><p>' + e.texto + '</p></div>';
      }).join('') + '</div></div></section>';
  }

  // Cuidados
  var cuidados = '';
  if (g.cuidados && g.cuidados.length) {
    cuidados = '<section class="seccion seccion--suave"><div class="contenedor guia-cuidados">' +
      '<div class="encabezado-seccion"><p class="eyebrow">Importante</p><h2>Cuidados</h2></div>' +
      '<ul class="guia-lista">' + li(g.cuidados) + '</ul>' +
    '</div></section>';
  }

  // FAQ (real del producto, o genérica si no hay)
  var faqs = (g.faqs && g.faqs.length) ? g.faqs : [
    { q: '¿Los productos son originales?', a: 'Sí. Vitalica es representante exclusivo de Olimp Sport Nutrition en Paraguay, con garantía oficial.' },
    { q: '¿Hacen envíos?', a: 'Sí, a todo el país: Gran Asunción e interior. El costo se calcula en el checkout.' },
    { q: '¿Me asesoran sobre cómo tomarlo?', a: 'Claro. Escribinos por WhatsApp y te ayudamos según tu objetivo.' }
  ];
  var faqHTML = '<section class="seccion"><div class="contenedor prod-faq">' +
    '<div class="encabezado-seccion centrado"><p class="eyebrow">Preguntas frecuentes</p><h2>Lo que más nos consultan</h2></div>' +
    faqs.map(function (f) { return '<details class="faq-item"><summary>' + f.q + '</summary><p>' + f.a + '</p></details>'; }).join('') +
  '</div></section>';

  /* ======================================================================
     FICHA TÉCNICA EN ACORDEONES
     ----------------------------------------------------------------------
     Acordeón 1 — Ficha técnica: tabla de dato/valor. Las filas vacías no se
                  dibujan, así que se puede ir completando de a poco.
     Acordeón 2 — Información nutricional: tabla por porción.
     Abajo quedan los dos botones que ya estaban (catálogo PDF y WhatsApp).
     ====================================================================== */

  var flecha =
    '<svg class="acordeon__flecha" viewBox="0 0 24 24" width="20" height="20" ' +
    'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  /* UN ÍCONO POR CAJÓN  ·  8/10/2026
     ------------------------------------------------------------------------
     Siete renglones de texto plano con una flechita son siete renglones
     iguales: hay que leerlos uno por uno para encontrar el que se busca.
     Facu lo venía diciendo de distintas maneras —"no hay ni color", "no se
     entiende", "feísimo"— y el denominador común era ese.

     Con un ícono, la fila se reconoce antes de leerla: el triángulo es la
     advertencia, la tablita es la nutricional, el signo de pregunta son las
     dudas. Y de paso entra el naranja de la marca en una zona que era toda
     blanco y negro.

     Son dibujos de trazo, no emojis: los emojis cambian de forma en cada
     sistema y en Windows se ven de colores que no son los de la marca.
     El `trazo` se arma una sola vez porque los seis comparten los mismos
     atributos; repetirlos a mano era pedir una diferencia entre uno y otro. */
  var trazo = 'fill="none" stroke="currentColor" stroke-width="1.8" ' +
              'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  function icono(d) {
    return '<svg class="acordeon__icono" viewBox="0 0 24 24" width="19" height="19" ' +
           trazo + '>' + d + '</svg>';
  }
  var ICONOS = {
    'Sobre el producto':                  icono('<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>'),
    'Lo que lo hace distinto':            icono('<path d="m12 3 2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8L3.5 9.2l5.9-.9z"/>'),
    'Cómo se toma':                       icono('<path d="M6 3h12l-1.2 15a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.8z"/><path d="M6.5 9h11"/>'),
    'Ficha técnica':                      icono('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
    'Información nutricional':            icono('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>'),
    'Precauciones y contraindicaciones':  icono('<path d="M10.3 4.3 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z"/><path d="M12 10v4M12 17h.01"/>'),
    'Preguntas frecuentes':               icono('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.3M12 17h.01"/>')
  };

  function acordeon(titulo, cuerpo, abierto) {
    if (!cuerpo) return '';
    return '<details class="acordeon"' + (abierto ? ' open' : '') + '>' +
             '<summary class="acordeon__cabecera">' + (ICONOS[titulo] || '') +
               '<span>' + titulo + '</span>' + flecha + '</summary>' +
             '<div class="acordeon__cuerpo">' + cuerpo + '</div>' +
           '</details>';
  }

  // --- Acordeón 1: especificaciones -------------------------------------
  var sabores = (ficha.sabores || []).map(function (s) { return s.nombre; }).join(' · ');

  var specs = [
    ['Marca',                'Olimp Sport Nutrition'],
    ['Origen',               'Polonia'],
    ['Categoría',            cat ? cat.nombre : ''],
    ['Objetivo',             meta ? meta.nombre : ''],
    ['Formato',              fichaT.formato],
    ['Presentación',         fichaT.presentacion],
    ['Porciones por envase', fichaT.porcionesPorEnvase],
    ['Sabores',              sabores],
    ['Modo de uso',          p.modoDeUso],
    ['Código de artículo',   fichaT.codigo]
  ].filter(function (f) { return f[1]; });   // fuera las filas sin dato

  var specsHTML = specs.length
    ? '<dl class="ficha-specs">' + specs.map(function (f) {
        return '<dt>' + f[0] + '</dt><dd>' + f[1] + '</dd>';
      }).join('') + '</dl>'
    : '';

  // --- Acordeón 2: información nutricional ------------------------------
  var n = fichaT.nutricional;
  var nutriHTML = '';

  if (n && n.filas && n.filas.length) {
    var columnas = n.columnas || ['Cantidad'];

    nutriHTML =
      (n.porcion ? '<p class="ficha-porcion">Porción: <strong>' + n.porcion + '</strong></p>' : '') +
      '<table class="ficha-tabla"><thead><tr><th scope="col">Nutriente</th>' +
      columnas.map(function (c) { return '<th scope="col">' + c + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      n.filas.map(function (fila) {
        var celdas = '<th scope="row">' + fila[0] + '</th>';
        for (var i = 0; i < columnas.length; i++) {
          celdas += '<td>' + (fila[i + 1] || '—') + '</td>';
        }
        return '<tr>' + celdas + '</tr>';
      }).join('') +
      '</tbody></table>' +
      '<p class="ficha-nota">' + (n.nota ? n.nota + ' ' : '') +
      'Valores de referencia. La información que manda siempre es la de la etiqueta del envase.</p>';
  }

  /* --- Acordeón 3: precauciones y contraindicaciones --------------------
     Agregado el 8/10/2026 con las fichas técnicas que mandó Martín.

     VA CERRADO, como los otros dos, pero con el título completo visible. No
     se abre solo porque la mayoría de la gente no necesita leerlo: el que
     toma anticoagulantes, está embarazada o es alérgico lo busca. Abrirlo de
     entrada en todos los productos convertiría cada ficha en un prospecto y
     la gente dejaría de leer justamente lo que importa.

     Lo que sí es innegociable es que el alérgeno aparezca también arriba, en
     la nota de la tabla nutricional, que es donde se mira. Acá va el detalle;
     allá va el aviso. */
  var precauciones = (typeof VITALICA_PRECAUCIONES !== 'undefined' &&
                      VITALICA_PRECAUCIONES[p.id]) || [];
  var precaucionesHTML = precauciones.length
    ? '<ul class="ficha-precauciones">' +
        precauciones.map(function (t) { return '<li>' + t + '</li>'; }).join('') +
      '</ul>' +
      '<p class="ficha-nota">Esta información sale de la ficha técnica del fabricante y no reemplaza ' +
      'la indicación de un profesional. Ante cualquier duda, consultá con tu médico o tu nutricionista.</p>'
    : '';

  var acordeones = acordeon('Ficha técnica', specsHTML, false) +
                   acordeon('Información nutricional', nutriHTML, false) +
                   acordeon('Precauciones y contraindicaciones', precaucionesHTML, false);

  /* Los acordeones ya no arman una sección propia media página más abajo:
     se meten en el hueco que dejó la columna de compra, al lado de la foto.
     Es el cambio que pidió Facu el 8/10/2026 mirando la página de BPN.

     El enlace al catálogo se va con la sección. No se pierde: está en el
     menú y al pie. Lo que no corresponde es meter dos botones más justo
     debajo del de comprar, compitiendo con él. */
  var hueco = cont.querySelector('[data-ficha-aqui]');
  if (hueco) {
    if (acordeones) { hueco.innerHTML = '<div class="ficha-detalle">' + acordeones + '</div>'; }
    else { hueco.remove(); }
  }
  var fichaHTML = '';

  /* ===== FICHA DE USO (fichas-uso.js) =====
     Contenido redactado y aprobado por marketing (Drive: FICHA TÉCNICA DE USO).
     fichas-uso.js lo genera un script; no se edita a mano. Si un producto no
     tiene ficha, esta sección simplemente no aparece.

     OJO: es distinto de VITALICA_GUIAS (data.js), que son las guías cortas de
     la web. Cuando un producto tiene ficha del Drive, más abajo se ocultan los
     bloques cortos que dirían lo mismo. */
  var guiaHTML = '';
  var guia = (typeof VITALICA_FICHAS_USO !== 'undefined') ? VITALICA_FICHAS_USO[p.id] : null;
  if (guia && guia.secciones && guia.secciones.length) {
    var secs = guia.secciones.map(function (sec, i) {
      var bloques = '', enLista = false;
      sec.bloques.forEach(function (b) {
        if (b.tipo === 'vineta') {
          if (!enLista) { bloques += '<ul class="guia__lista">'; enLista = true; }
          // El texto suele venir como "Etiqueta: explicación". Cuando pasa,
          // la etiqueta va en negrita: hace la lista mucho más escaneable.
          var t = b.texto, corte = t.indexOf(': ');
          var cuerpo = (corte > 0 && corte < 60)
            ? '<strong>' + t.slice(0, corte) + '</strong>' + t.slice(corte)
            : t;
          bloques += '<li class="' + (b.aviso ? 'guia__item guia__item--aviso' : 'guia__item') +
                     (b.nivel ? ' guia__item--sub' : '') + '">' + cuerpo + '</li>';
        } else {
          if (enLista) { bloques += '</ul>'; enLista = false; }
          bloques += '<p>' + b.texto + '</p>';
        }
      });
      if (enLista) bloques += '</ul>';

      /* LA DOSIFICACIÓN NO SE PLIEGA  ·  8/10/2026
         ------------------------------------------------------------------
         De todo lo que trae la ficha de uso, cómo y cuánto tomar es lo
         único que la persona necesita siempre, y estaba escondido en el
         segundo acordeón de una pila de siete. El resto -por qué este
         producto, qué no hacer, expectativas, conservación- se consulta
         cuando surge la duda, y para eso el plegado está bien.

         Se detecta por el título y no por la posición, porque el orden de
         las secciones lo decide el documento de marketing y cambia entre
         productos. */
      var esDosificacion = /dosificaci|c[óo]mo (se )?(toma|usar)|modo de uso/i.test(sec.titulo || '');
      if (esDosificacion) {
        return '<div class="guia__destacado">' +
                 '<h3 class="guia__destacado-titulo">' + (sec.titulo || 'Cómo se toma') + '</h3>' +
                 '<div class="guia__cuerpo">' + bloques + '</div>' +
               '</div>';
      }

      // El resto, plegado. Ninguno abierto: arriba ya está la dosificación a
      // la vista, así que la caja nunca empieza con una lista de títulos
      // cerrados y nada que mirar.
      return '<details class="guia__seccion">' +
               '<summary class="guia__resumen">' + (sec.titulo || 'Sobre el producto') + '</summary>' +
               '<div class="guia__cuerpo">' + bloques + '</div>' +
             '</details>';
    });

    /* La dosificación va PRIMERA, aunque en el documento de marketing venga
       segunda o tercera. Es lo que la persona busca; el orden del documento
       responde a cómo se redactó, no a cómo se lee. */
    secs = secs.filter(function (h) { return h.indexOf('guia__destacado') !== -1; })
          .concat(secs.filter(function (h) { return h.indexOf('guia__destacado') === -1; }))
          .join('');

    guiaHTML =
      '<section class="seccion seccion--suave" id="ficha-de-uso" style="scroll-margin-top:110px">' +
        '<div class="contenedor" style="max-width:820px">' +
          '<div class="encabezado-seccion centrado">' +
            /* El título cubre ahora todo lo que cuelga abajo —ficha de uso,
               ingredientes, diferenciales, preguntas—, no solo la guía de
               uso, porque desde el 8/10/2026 todos los plegables viven acá. */
            '<p class="eyebrow">En detalle</p>' +
            '<h2>Todo sobre este producto</h2>' +
            (guia.bajada ? '<p class="guia__bajada">' + guia.bajada + '</p>' : '') +
          '</div>' +
          '<div class="guia">' + secs + '</div>' +
        '</div>' +
      '</section>';
  }

  /* ===== DIFERENCIALES DEL CATÁLOGO =====
     Los cuatro puntos que el catálogo oficial de Vitalica usa para explicar por
     qué este producto no es uno más. Texto aprobado por marketing; sale de
     data-fichas.js -> diferenciales, que carga herramientas/cargar-catalogo.py
     desde las páginas del catálogo (_drive/catalogo/).
     Si un producto no los tiene, la sección no aparece. */
  var difHTML = '';
  if (fichaT.diferenciales && fichaT.diferenciales.length) {
    /* El número no es decoración: son cuatro argumentos sueltos y numerarlos
       los convierte en una lista que se recorre. Además es lo único de color
       fuerte en toda la mitad de abajo de la página, que era el otro reclamo
       de Facu: "no hay ni color". */
    var tarjetas = fichaT.diferenciales.map(function (d, i) {
      return '<article class="dif">' +
               '<span class="dif__n" aria-hidden="true">' + ('0' + (i + 1)) + '</span>' +
               '<h3 class="dif__titulo">' + d.titulo + '</h3>' +
               '<p class="dif__texto">' + d.texto + '</p>' +
             '</article>';
    }).join('');
    difHTML =
      '<section class="seccion seccion--suave"><div class="contenedor">' +
        '<div class="encabezado-seccion centrado">' +
          '<p class="eyebrow">Por qué este</p>' +
          '<h2>Lo que lo hace distinto</h2>' +
        '</div>' +
        '<div class="dif-grid">' + tarjetas + '</div>' +
      '</div></section>';
  }

  var marketing =
    '<section class="prod-banda"><div class="contenedor"><span class="prod-banda__txt">' + (p.bandaBeneficio || '') + '</span></div></section>' +
    '<section class="seccion"><div class="contenedor">' +
      '<div class="encabezado-seccion centrado"><p class="eyebrow">Beneficios</p><h2>¿Qué hace por vos?</h2></div>' +
      '<div class="beneficios-grid">' + beneficios + '</div></div></section>' +
    '<section class="seccion seccion--suave"><div class="contenedor prod-sobre">' +
      '<div class="encabezado-seccion centrado"><p class="eyebrow">Sobre el producto</p><h2>' + p.nombre + '</h2></div>' +
      '<p class="prod-sobre__texto">' + p.descripcion + '</p></div></section>' +
    '<section class="seccion"><div class="contenedor">' +
      '<div class="encabezado-seccion centrado"><p class="eyebrow">Fórmula</p><h2>Ingredientes destacados</h2></div>' +
      '<div class="ingredientes-lista">' + ingredientes + '</div></div></section>' +
    difHTML + fichaHTML + guiaHTML +
    // La ficha del Drive ya cubre dosificación, qué esperar y cuidados. Si
    // está, no repetimos los bloques cortos: dos veces lo mismo en la misma
    // página confunde más de lo que ayuda. "Sí sirve / no sirve" y las
    // preguntas frecuentes sí se mantienen, porque la ficha no los trae.
    siNo + (guia ? '' : comoTomar + queEsperar + cuidados) + faqHTML +
    // Banda "Sin Atajos" (CTA)
    '<section class="banda-sinatajos"><div class="contenedor banda-sinatajos__inner">' +
      '<p class="eyebrow" style="color:var(--color-primario)">Sin Atajos</p>' +
      '<h2>Sumalo a tu rutina</h2>' +
      '<p>Los resultados llegan con constancia. Si tenés dudas sobre cómo usarlo para tu objetivo, escribinos y te asesoramos.</p>' +
      '<a class="btn btn--primario btn--grande" target="_blank" rel="noopener" href="' +
        Vitalica.linkWhatsapp('Hola Vitalica, quiero consultar por ' + p.nombre + '.') + '">Consultar por WhatsApp</a>' +
    '</div></section>';

  var mk = document.querySelector('[data-producto-marketing]');
  if (mk) mk.innerHTML = marketing;

  /* ========================================================================
     TODO ARRIBA  ·  8/10/2026
     ------------------------------------------------------------------------
     Cuarta vuelta sobre lo mismo y la que acierta, porque esta vez la
     pregunta fue la correcta. Facu venía diciendo "es muy largo", "hay que
     bajar sí o sí", "no se entiende", y yo seguía moviendo bloques de lugar
     dentro de una página de seis pantallas. El problema era la página, no el
     orden de los bloques.

     La referencia la tenía él desde el principio: en BPN, debajo del botón
     de comprar no hay casi nada. Toda la información del producto vive en
     tres renglones plegados al lado del precio, y la página entra en pantalla
     y media.

     NO SE PIERDE NADA, que fue lo que pidió al elegir. Todo el contenido que
     estaba desparramado en nueve secciones se muda a los desplegables de la
     columna, agrupado por lo que una persona va a buscar y no por el
     documento del que salió:

       Sobre el producto    descripción + por qué este + lo que lo hace
                            distinto + ingredientes destacados
       Información nutricional
       Cómo se toma         modo de uso + dosificación + qué no hacer +
                            conservación
       Ficha técnica        marca, origen, formato, presentación
       Precauciones y contraindicaciones
       Preguntas frecuentes  preguntas + lo que sí hace y lo que no +
                            gestión de expectativas

     Abajo queda lo que se mira, no lo que se lee: la banda, las tres
     tarjetas de beneficios, los relacionados y el cierre.
     ======================================================================== */
  (function todoArriba() {
    var hueco = cont.querySelector('[data-ficha-aqui] .ficha-detalle');
    if (!mk || !hueco) return;

    /* Devuelve el contenido de una sección por su título -mira el h2 y el
       eyebrow, porque cada sección usa uno distinto- y la saca de abajo.
       Si no existe devuelve cadena vacía: hay productos sin ficha de uso y
       sin diferenciales, y la página tiene que armarse igual. */
    function sacar(titulos) {
      var hallado = '';
      mk.querySelectorAll('section').forEach(function (sec) {
        if (hallado) return;
        var enc = sec.querySelector('.encabezado-seccion');
        if (!enc) return;
        var h2  = enc.querySelector('h2');
        var ojo = enc.querySelector('.eyebrow');
        var t1 = h2  ? h2.textContent.trim()  : '';
        var t2 = ojo ? ojo.textContent.trim() : '';
        if (titulos.indexOf(t1) === -1 && titulos.indexOf(t2) === -1) return;
        var caja = sec.querySelector('.contenedor') || sec;
        enc.remove();
        hallado = caja.innerHTML;
        sec.remove();
      });
      return hallado;
    }

    /* La ficha de uso viene como un bloque con sus propios plegables. Acá
       adentro no sirven plegables dentro de plegables, así que cada sección
       se aplana a un subtítulo con su texto. */
    function aplanarGuia(filtro) {
      var caja = mk.querySelector('.guia');
      if (!caja) return '';
      var partes = [];
      caja.querySelectorAll('.guia__seccion, .guia__destacado').forEach(function (el) {
        var tit = el.querySelector('.guia__resumen, .guia__destacado-titulo');
        var cue = el.querySelector('.guia__cuerpo');
        if (!tit || !cue) return;
        var texto = tit.textContent.trim();
        if (!filtro(texto)) return;
        partes.push('<h4 class="ficha-sub">' + texto + '</h4>' + cue.innerHTML);
        el.remove();
      });
      return partes.join('');
    }

    var esUso = function (t) { return /dosificaci|c[óo]mo|no hacer|conservaci|preparaci/i.test(t); };
    var esFaq = function (t) { return /expectativa|pregunta/i.test(t); };

    /* UN FORMATO POR CAJÓN  ·  corregido el 8/10/2026
       --------------------------------------------------------------------
       El primer intento metió todo junto en "Sobre el producto": el párrafo
       de la descripción, las cuatro tarjetas numeradas, las dos tarjetas de
       ingredientes y el texto corrido de la ficha de uso con sus propios
       subtítulos. Cuatro formatos distintos apilados. Facu, viéndolo:
       "feísimo", y tenía razón: parecía un volcadero.

       Encima los tres dicen casi lo mismo —CFM, WPC+WPI, calidad
       farmacéutica—, porque vienen de tres documentos distintos que
       describen el mismo producto.

       Ahora cada cajón tiene UN formato y UN trabajo:
         Sobre el producto      texto corrido: la descripción y el por qué
         Lo que lo hace distinto  solo tarjetas: los cuatro puntos y los
                                  ingredientes, que son el mismo tipo de dato
       Dos cajones en vez de uno, pero cada uno se lee de un vistazo. */
    var sobre = sacar(['Sobre el producto']) +
                aplanarGuia(function (t) { return !esUso(t) && !esFaq(t); });

    var ingr = sacar(['Ingredientes destacados', 'Fórmula']);
    var distinto = sacar(['Lo que lo hace distinto', 'Por qué este']) +
                   /* Las tarjetas de ingredientes van con subtítulo propio.
                      Sin él quedaban pegadas a las cuatro numeradas y, como
                      repiten lo que dicen la 01 y la 04 -CFM, WPC+WPI-,
                      parecían las mismas sin número. */
                   (ingr ? '<h4 class="ficha-sub">Ingredientes destacados</h4>' + ingr : '');

    var uso = (p.modoDeUso ? '<p>' + p.modoDeUso + '</p>' : '') + aplanarGuia(esUso);

    var faq = aplanarGuia(esFaq) +
              sacar(['Lo que sí hace (y lo que no)']) +
              sacar(['Preguntas frecuentes']);

    /* Lo que queda de la ficha de uso ya está vacío: se saca con su título,
       que si no queda un encabezado anunciando una caja sin nada. */
    var resto = mk.querySelector('#ficha-de-uso');
    if (resto && !resto.querySelector('.guia__seccion, .guia__destacado')) resto.remove();

    /* El orden es el del recorrido de una persona que está por comprar:
       qué es, qué trae, cómo se toma, la letra chica, y al final las dudas. */
    var arriba = (sobre    ? acordeon('Sobre el producto', sobre, false) : '') +
                 (distinto ? acordeon('Lo que lo hace distinto', distinto, false) : '') +
                 (uso      ? acordeon('Cómo se toma', uso, false) : '');
    var abajo  = faq ? acordeon('Preguntas frecuentes', faq, false) : '';

    if (arriba) hueco.insertAdjacentHTML('afterbegin', arriba);
    if (abajo)  hueco.insertAdjacentHTML('beforeend', abajo);
  })();

  /* ===== Secciones plegadas (solo en el diseño propuesto) ==================
     La ficha tenía hasta trece secciones seguidas, casi todas de texto. Diego
     lo resumió bien: "todo es muy letra acá letra allá".

     BPN resuelve lo mismo plegando: en su ficha, NUTRITION FACTS, HOW TO USE
     e INGREDIENTS son tres renglones que se abren al tocarlos. La página se
     ve corta y la información sigue estando entera.

     Se hace acá y no borrando texto A PROPÓSITO: esos textos vienen del
     catálogo oficial y están marcados como aprobados por marketing. Plegarlos
     no cambia una palabra — solo deja de mostrarlas todas juntas de entrada.

     Solo corre con el tema nuevo puesto: el diseño actual queda igual.
     ======================================================================== */
  if (document.documentElement.getAttribute('data-tema') === '2026' && mk) {
    // Los títulos que se pliegan. El resto de las secciones queda abierto:
    // la banda, "¿Qué hace por vos?" (tres tarjetas con ícono, ya es visual)
    // y la ficha técnica, que ya venía plegada de antes.
    /* QUÉ SE PLIEGA Y QUÉ NO  ·  rehecho el 8/10/2026
       --------------------------------------------------------------------
       Antes se plegaban cinco. Resultado: la mitad de abajo era una pila de
       barras cerradas y nada para mirar. Facu, viéndolo: "quedó más feo".

       El criterio ahora es cuál es el trabajo de cada bloque:

         Lo que convence va A LA VISTA. "Sobre el producto", "Ingredientes
         destacados" y sobre todo "Lo que lo hace distinto" son el argumento
         de venta, escrito y aprobado por marketing. Plegado, no lo lee
         nadie: es contenido pago que no trabaja.

         Lo que se consulta va plegado. "Lo que sí hace (y lo que no)" y las
         preguntas frecuentes se buscan cuando surge la duda; mostrarlas
         siempre solo agrega largo.

       Dos plegados en vez de cinco, y tres secciones con contenido visible
       entre medio que le dan ritmo a la página. */
    var plegables = ['Lo que sí hace (y lo que no)', 'Preguntas frecuentes'];

    mk.querySelectorAll('section').forEach(function (sec) {
      var enc = sec.querySelector('.encabezado-seccion');
      var h2  = enc && enc.querySelector('h2');
      var ojo = enc && enc.querySelector('.eyebrow');
      if (!enc || !h2) return;

      /* Se compara contra LOS DOS títulos, el del eyebrow y el del h2.
         No siempre coinciden y cada sección usa uno distinto:
           "Sobre el producto"       → eyebrow, porque el h2 es el nombre
                                       del producto;
           "Ingredientes destacados" → h2, porque el eyebrow dice "Fórmula";
           "Lo que lo hace distinto" → h2, con eyebrow "Por qué este".
         Mirando uno solo se plegaba una de las cuatro. */
      var tOjo = ojo ? ojo.textContent.trim() : '';
      var tH2  = h2.textContent.trim();
      var clave = (plegables.indexOf(tOjo) !== -1) ? tOjo
                : (plegables.indexOf(tH2) !== -1) ? tH2
                : '';
      if (!clave) return;

      var det = document.createElement('details');
      det.className = 'guia__seccion';
      var sum = document.createElement('summary');
      sum.className = 'guia__resumen';
      sum.textContent = clave;
      det.appendChild(sum);

      // Todo lo que había adentro del contenedor, menos el encabezado.
      var caja = sec.querySelector('.contenedor') || sec;
      enc.remove();
      while (caja.firstChild) det.appendChild(caja.firstChild);
      caja.appendChild(det);
      sec.classList.add('seccion--plegada');
    });

    /* UNA SOLA PILA, NO CINCO  ·  8/10/2026
       --------------------------------------------------------------------
       Hasta acá cada sección plegada quedaba donde estaba, con su propio
       encabezado grande y centrado arriba. Sumadas a los siete plegables de
       la ficha de uso, la mitad de abajo de la página eran doce barras
       grises iguales, separadas por títulos. Facu lo dijo así: "es muy largo
       y no hay ni color, no se entiende".

       El problema no era la cantidad de contenido -está bien tenerlo- sino
       que se leía como una lista infinita de cosas cerradas. Ahora todos los
       plegables se mudan a la misma caja, debajo de un solo encabezado. El
       contenido es el mismo; lo que desaparece son los cinco títulos
       intermedios y el aire vacío entre ellos.

       Si no hay ficha de uso para este producto, no hay dónde mudarlos y
       cada uno se queda en su lugar, que es como estaba antes. */
    var caja = mk.querySelector('.guia');
    if (caja) {
      mk.querySelectorAll('.seccion--plegada').forEach(function (sec) {
        var det = sec.querySelector('.guia__seccion');
        if (det) { caja.appendChild(det); sec.remove(); }
      });
    }
  }

  /* El botón "Más información" de la zona de compra.
     ------------------------------------------------------------------------
     Va acá abajo y no arriba a propósito: los plegables recién existen
     después de este bloque, porque se arman moviendo secciones que ya estaban
     en la página. Enganchado antes, el botón no encontraría nada.

     Si el tema actual no pliega nada (el diseño de siempre no lo hace), el
     botón igual sirve: baja hasta la primera sección de contenido. */
  /* El botón "Más información" se fue el 8/10/2026, cuando la ficha subió a
     la columna de compra: ya no hay nada escondido abajo que anunciar. Esto
     queda por si algún tema todavía lo dibuja; si no está, no hace nada. */
  (function masInfo() {
    var btn = document.querySelector('[data-mas-info]');
    if (!btn) return;

    btn.addEventListener('click', function () {
      var primero = document.querySelector('.prod-plegable') ||
                    document.querySelector('.seccion--plegada') ||
                    document.querySelector('main section:nth-of-type(2)');
      if (!primero) return;

      // Si está plegado, se abre. Bajar hasta un título cerrado deja a la
      // persona mirando una lista de títulos y ningún contenido.
      if (primero.tagName === 'DETAILS') primero.open = true;

      primero.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  })();

  /* ===== Relacionados (productos que "van juntos" = mismo combo) ===== */
  var wrap = document.querySelector('[data-relacionados-wrap]');
  var contRel = document.querySelector('[data-relacionados]');
  if (contRel) {
    var rel = Datos.relacionados(p.id).slice(0, 4);
    if (rel.length) {
      contRel.innerHTML = rel.map(function (x) { return Vitalica.cardProducto(x); }).join('');
      if (wrap) wrap.hidden = false;
    }
  }

  /* ViewContent: "esta persona miró este producto"  ·  19/10/2026
     Es el evento con el que marketing arma el público de "vio un producto en
     los últimos 30 días". Va al final, cuando la ficha ya se pintó: antes
     sería avisar de algo que todavía no pasó.

     Si rechazaron las cookies, no hace nada. */
  if (window.VitalicaCookies && VitalicaCookies.evento) {
    var vIni = varianteActual();

    /* EL VALOR ES EL QUE SE VE, NO EL CAMPO BASE  ·  20/10/2026
       --------------------------------------------------------------------
       Acá decía p.precio, y en producción eso daba Gs. 20.000 para el Whey
       Protein Complex mientras la ficha mostraba 330.000: p.precio es el
       campo base del producto y, después del sync de Odoo, quedó con el
       precio del sachet de 35 g. Es el mismo número que ya nos había
       mordido en la góndola.

       No es un detalle cosmético: Meta usa 'value' para calcular el retorno
       de la campaña y para optimizar hacia valor de compra. Informar 20.000
       en vez de 330.000 ensucia los dos.

       precioUnitario es el que la ficha acaba de pintar, el de la variante
       elegida, y es el mismo que ya usa AddToCart. Cuando el producto no
       tiene variantes, refrescar() no corre y queda en null: ahí p.precio sí
       es el precio bueno, y por eso sigue de respaldo. */
    VitalicaCookies.evento('ViewContent', {
      content_ids: [vIni ? vIni.codigo : p.id],
      content_name: p.nombre,
      content_type: 'product',
      value: precioUnitario || p.precio || 0,
      currency: 'PYG'
    });
  }
})();
