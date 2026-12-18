/* ==========================================================================
   VITALICA — pages/cuenta.js  ·  LA PÁGINA DE CUENTA
   --------------------------------------------------------------------------
   Una sola página para tres estados, porque son el mismo lugar visto en
   momentos distintos:

     sin sesión        ingresar / crear cuenta
     con sesión        tus datos, tus pedidos, cerrar sesión
     perfil incompleto pedirle el celular antes de seguir

   Tres archivos .html separados obligarían a decidir a cuál mandar a cada
   visitante ANTES de saber si tiene sesión, y esa decisión solo se puede
   tomar después de preguntarle al servidor.

   TODO LO QUE DECIDE PASA EN EL SERVIDOR
   --------------------------------------
   Acá no se valida nada de verdad. Se revisa lo mínimo para no mandar un
   formulario obviamente vacío, pero quien dice si una contraseña sirve, si
   un correo ya existe o si alguien puede ver un pedido es api/cuenta.php.
   Cualquier revisión que viva solo en esta página se saltea abriendo la
   consola del navegador.

   POR QUÉ SE REDIBUJA TODO Y NO SE ACTUALIZAN PARTES
   --------------------------------------------------
   Cada acción vuelve a pintar la pantalla entera con el estado nuevo. Es más
   trabajo para el navegador y ni se nota: son cuatro formularios. A cambio,
   no hay forma de que quede un pedazo mostrando datos viejos, que es el error
   más común y el más difícil de encontrar en una pantalla con sesión.
   ========================================================================== */
(function () {
  'use strict';

  var caja = document.querySelector('[data-cuenta]');
  if (!caja) return;

  var API = 'api/cuenta.php';
  var yo = null;          // el cliente conectado, o null
  /* Se prende al crear la cuenta y dura lo que dura la visita a esta página.
     Sirve para una sola cosa: saber que quien está mirando acaba de terminar
     de registrarse y todavía no sabe para dónde ir. Ver pantallaConSesion(). */
  var recienCreada = false;
  /* Lo mismo para quien ENTRA. Es el caso que faltaba: el que ya tiene
     cuenta, entra desde el icono de arriba --sin ?volver-- y aterriza en
     el formulario de sus datos, sin un solo boton para seguir comprando.
     Reportado el 18/12/2026: "se queda ahi trabado". */
  var recienEntro = false;
  var googleId = '';      // el client_id de Google; vacio = sin boton
  /* Arranca en "Ingresar", salvo que venga desde "Pedí tu cuenta mayorista":
     un comercio que recién descubre que esto existe no tiene cuenta todavía,
     y mostrarle primero un login es mandarlo a la pestaña equivocada. */
  /* EL TOKEN DEL CORREO  ·  21/10/2026
     Quien llega desde el enlace de "olvidé mi contraseña" aterriza acá con
     ?clave=... en la dirección. No va a una pantalla aparte: es la misma
     pantalla de siempre mostrando otra cosa, igual que ingresar y registrarse.
     Una pantalla menos que mantener, y el enlace lleva a una dirección del
     sitio que la persona reconoce. */
  var tokenClave = (function () {
    var m = /[?&]clave=([a-f0-9]{64})\b/i.exec(location.search || '');
    return m ? m[1].toLowerCase() : '';
  })();

  var vista = tokenClave ? 'nueva-clave'
            : (location.hash === '#mayorista') ? 'registro'
            : 'ingreso';

  function esc(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* El teléfono se guarda como 595981123456. Mostrarlo así es ilegible, y a
     nadie le sirve reconocer su propio número en ese formato. */
  function telefonoLindo(t) {
    var d = String(t || '').replace(/\D/g, '');
    if (/^5959\d{8}$/.test(d)) {
      return '0' + d.slice(3, 6) + ' ' + d.slice(6, 9) + ' ' + d.slice(9);
    }
    return t || '';
  }

  /* EL GIMNASIO, Y POR QUÉ ES UNA LISTA Y NO UN TEXTO LIBRE
     --------------------------------------------------------------------
     Vitalica tiene convenio con algunos gimnasios: si pedís que te lleven
     ahí, el envío no se cobra. Para que eso funcione, el nombre que elige
     la persona tiene que coincidir EXACTO con el del convenio. Escrito a
     mano llegan "Bigg", "BIGG fitness" y "big" como tres gimnasios
     distintos, y ninguno cobra bien.

     Por eso es una lista, y la lista la carga marketing desde el panel.
     Si todavía no hay ninguno cargado, el campo no aparece: preguntar por
     algo que no tiene opciones es peor que no preguntar. */
  function gimnasiosConConvenio() {
    var g = (typeof VITALICA_CONFIG !== 'undefined' && VITALICA_CONFIG.gimnasios) || [];
    return g.filter(function (x) { return x && x.nombre; });
  }

  function campoGimnasio(elegido) {
    var lista = gimnasiosConConvenio();
    if (!lista.length) return '';
    return '<div class="campo">' +
      '<label for="c-gimnasio">¿A qué gimnasio vas? <span class="campo__opcional">(opcional)</span></label>' +
      '<select id="c-gimnasio" name="gimnasio">' +
        '<option value="">— No voy a ninguno de la lista —</option>' +
        lista.map(function (x) {
          return '<option value="' + esc(x.nombre) + '"' +
                 (elegido === x.nombre ? ' selected' : '') + '>' +
                 esc(x.nombre) + (x.ciudad ? ' · ' + esc(x.ciudad) : '') + '</option>';
        }).join('') +
      '</select>' +
      '<span class="campo__ayuda">Tenemos convenio con estos gimnasios: ' +
      'si pedís que te lo llevemos ahí, <strong>el envío te sale sin costo</strong>.</span>' +
    '</div>';
  }

  /* CÉDULA O RUC · 13/10/2026
     Dos controles y no uno: primero elige cuál de los dos es, después lo
     escribe. Se pregunta en vez de deducirlo del formato porque en un
     unipersonal el RUC es la cédula más el dígito verificador, y adivinar
     saldría mal muy seguido.

     Es opcional. Quien compra sin pedir factura a su nombre no tiene por qué
     dejar su cédula, y pedirla obligatoria frena registros. Para el canal
     mayorista va a ser obligatorio, pero eso se exige en el formulario de ese
     canal, no acá. */
  function campoDocumento(tipo, numero) {
    var esRuc = tipo === 'ruc';
    return '<div class="campo">' +
      '<label for="c-documento">Cédula o RUC <span class="campo__opcional">(opcional)</span></label>' +
      '<div class="campo-doble">' +
        '<select id="c-doc-tipo" name="docTipo" aria-label="Tipo de documento">' +
          '<option value=""' + (!tipo ? ' selected' : '') + '>— Elegí —</option>' +
          '<option value="ci"' + (tipo === 'ci' ? ' selected' : '') + '>Cédula</option>' +
          '<option value="ruc"' + (esRuc ? ' selected' : '') + '>RUC</option>' +
        '</select>' +
        '<input id="c-documento" name="documento" type="text" inputmode="numeric" ' +
               'placeholder="' + (esRuc ? '80012345-6' : '1234567') + '" ' +
               'value="' + esc(numero || '') + '">' +
      '</div>' +
      '<span class="campo__ayuda" data-ayuda-doc>' +
        (esRuc ? 'Con el guión y el dígito verificador, como figura en tu constancia.'
               : 'Lo usamos solo para la factura. Si facturás con RUC, elegí RUC.') +
      '</span>' +
    '</div>';
  }

  /* El placeholder y la ayuda cambian al elegir, porque un RUC y una cédula no
     se escriben igual y decirlo después del error llega tarde. */
  function documentoVivo(raiz) {
    var sel = raiz.querySelector('#c-doc-tipo');
    var inp = raiz.querySelector('#c-documento');
    var ayu = raiz.querySelector('[data-ayuda-doc]');
    if (!sel || !inp) return;
    sel.addEventListener('change', function () {
      var ruc = sel.value === 'ruc';
      inp.placeholder = ruc ? '80012345-6' : '1234567';
      if (ayu) {
        ayu.textContent = ruc
          ? 'Con el guión y el dígito verificador, como figura en tu constancia.'
          : 'Lo usamos solo para la factura. Si facturás con RUC, elegí RUC.';
      }
    });

    /* Y si ese RUC ya es cliente de Vitalica, se completan ciudad y dirección
       solas  ·  15/10/2026, pedido de Diego.

       Acá sí existe el campo del documento dentro del mismo formulario que la
       ciudad y la dirección, así que los tres se llenan de una. La razón
       social va en el aviso, porque el registro guarda el nombre de una
       persona y no el de una empresa.

       Ver assets/js/ruc-autollenar.js y api/ruc.php. */
    if (window.VitalicaRuc) {
      window.VitalicaRuc.conectar({
        selTipo: sel,
        inpDoc:  inp,
        destinos: {
          /* Un solo campo de nombre acá: la cuenta guarda "Nombre y apellido"
             junto, así que no se parte nada y entra entero. */
          nombre:    raiz.querySelector('#c-nombre'),
          ciudad:    raiz.querySelector('#c-ciudad'),
          direccion: raiz.querySelector('#c-direccion')
        },
        dondeAvisar: ayu || inp
      });
    }
  }

  function guaranies(n) {
    var v = Number(n) || 0;
    return 'Gs. ' + v.toLocaleString('es-PY');
  }

  function fechaLinda(f) {
    var d = new Date(String(f || '').replace(' ', 'T') + 'Z');
    if (isNaN(d)) return f || '';
    return d.toLocaleDateString('es-PY', { day: '2-digit', month: 'long', year: 'numeric' });
  }

  /* ------------------------------------------------------------------
     Hablar con el servidor
     ------------------------------------------------------------------ */
  function pedir(datos) {
    return fetch(API, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos)
    })
    .then(function (r) {
      return r.json().catch(function () {
        /* Si el servidor devolvió algo que no es JSON —un error de PHP, una
           página de mantenimiento— no se puede leer el mensaje. Decirle
           "error inesperado" a alguien que está intentando entrar no ayuda,
           pero al menos no se queda mirando un botón que no hace nada. */
        return { ok: false, error: 'El servidor contestó algo raro. Probá de nuevo en un momento.' };
      });
    })
    .catch(function () {
      return { ok: false, error: 'No hay conexión con el servidor. Revisá tu internet.' };
    });
  }

  /* pedir() siempre va a api/cuenta.php. El restablecimiento vive en otro
     archivo —api/recuperar.php— porque contesta sin sesión y tiene sus
     propios topes, así que necesita su propio camino. Es la misma función con
     otra dirección; no se generaliza pedir() para no tocar algo que usan seis
     formularios que ya andan. */
  function pedirRecuperar(datos) {
    return fetch('api/recuperar.php', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos)
    })
    .then(function (r) {
      return r.json().catch(function () {
        return { ok: false, mensaje: 'El servidor contestó algo raro. Probá de nuevo.' };
      });
    })
    .catch(function () {
      return { ok: false, mensaje: 'No hay conexión con el servidor. Revisá tu internet.' };
    });
  }

  function mostrarError(texto) {
    var d = caja.querySelector('[data-error]');
    if (!d) return;
    d.textContent = texto || '';
    d.hidden = !texto;
  }

  function ocupado(si) {
    var b = caja.querySelectorAll('button[type="submit"]');
    for (var i = 0; i < b.length; i++) {
      b[i].disabled = si;
      if (si) { b[i].dataset.antes = b[i].textContent; b[i].textContent = 'Un momento…'; }
      else if (b[i].dataset.antes) { b[i].textContent = b[i].dataset.antes; }
    }
  }

  /* ------------------------------------------------------------------
     Las pantallas
     ------------------------------------------------------------------ */
  /* PEDIR EL ENLACE. Sin pestañas arriba: quien está acá tiene un problema
     concreto y mostrarle "Ingresar / Crear cuenta" al lado lo invita a dar
     vueltas. Para volver hay un enlace abajo, que alcanza. */
  function pantallaOlvide() {
    return '' +
      '<div class="contenedor cuenta">' +
        '<div class="cuenta__caja">' +
          '<h1 class="cuenta__titulo">¿Olvidaste tu contraseña?</h1>' +
          '<p class="cuenta__intro">' +
            'Escribí tu correo y te mandamos un enlace para poner una nueva. ' +
            'Si entrás con Google, no hace falta: usá ese botón y ya está.' +
          '</p>' +
          '<p class="cuenta__error" data-error hidden></p>' +
          '<form data-form="reset-pedir" novalidate>' +
            '<div class="campo">' +
              '<label for="c-mail-reset">Correo</label>' +
              '<input id="c-mail-reset" name="email" type="email" ' +
                     'autocomplete="email" required>' +
            '</div>' +
            '<button class="btn btn--primario btn--bloque" type="submit">' +
              'Mandame el enlace</button>' +
          '</form>' +
          '<p class="cuenta__pie">' +
            '<a href="#" data-ver="ingreso">Volver a ingresar</a>' +
          '</p>' +
        '</div>' +
      '</div>';
  }

  /* ELEGIR LA CONTRASEÑA NUEVA, con el token que vino en el enlace.
     El campo del correo no se pide: el token ya dice de qué cuenta se trata, y
     pedirlo solo agregaría una forma de equivocarse. */
  function pantallaNuevaClave() {
    return '' +
      '<div class="contenedor cuenta">' +
        '<div class="cuenta__caja">' +
          '<h1 class="cuenta__titulo">Poné tu contraseña nueva</h1>' +
          '<p class="cuenta__intro">' +
            'Este enlace sirve una sola vez. Después de guardarla vas a entrar ' +
            'con la nueva.' +
          '</p>' +
          '<p class="cuenta__error" data-error hidden></p>' +
          '<form data-form="reset-cambiar" novalidate>' +
            '<div class="campo">' +
              '<label for="c-clave-nueva">Contraseña nueva</label>' +
              '<input id="c-clave-nueva" name="clave" type="password" ' +
                     'autocomplete="new-password" required>' +
              '<span class="campo__ayuda">Ocho caracteres o más.</span>' +
            '</div>' +
            '<button class="btn btn--primario btn--bloque" type="submit">' +
              'Guardar y entrar</button>' +
          '</form>' +
          '<p class="cuenta__pie">' +
            '<a href="#" data-ver="ingreso">Mejor ingreso con la que ya tengo</a>' +
          '</p>' +
        '</div>' +
      '</div>';
  }

  function pantallaSinSesion() {
    var esIngreso = vista === 'ingreso';

    return '' +
      '<div class="contenedor cuenta">' +
        '<div class="cuenta__caja">' +

          '<div class="cuenta__tabs" role="tablist">' +
            '<button class="cuenta__tab' + (esIngreso ? ' es-activo' : '') + '" type="button" data-ver="ingreso">Ingresar</button>' +
            '<button class="cuenta__tab' + (!esIngreso ? ' es-activo' : '') + '" type="button" data-ver="registro">Crear cuenta</button>' +
          '</div>' +

          /* QUIEN LLEGA DESDE "PEDÍ TU CUENTA MAYORISTA" aterriza acá, porque
             el formulario está adentro de la cuenta. Sin esta línea ve una
             pantalla de registro común y no entiende qué pasó con lo que
             había tocado. */
          (location.hash === '#mayorista'
            ? '<p class="cuenta__aviso">Para pedir la cuenta mayorista primero ' +
              'necesitás una cuenta en el sitio. Creala acá abajo y seguimos.</p>'
            : '') +

          '<p class="cuenta__intro">' +
            (esIngreso
              ? 'Entrá para ver tus pedidos y tener tus datos cargados la próxima vez.'
              : 'Con una cuenta no tenés que volver a escribir tus datos en cada compra, y podés ver lo que pediste antes.') +
          '</p>' +

          '<p class="cuenta__error" data-error hidden></p>' +

          '<form data-form="' + (esIngreso ? 'ingreso' : 'registro') + '" novalidate>' +

            (esIngreso ? '' :
              '<div class="campo">' +
                '<label for="c-nombre">Nombre y apellido</label>' +
                '<input id="c-nombre" name="nombre" type="text" autocomplete="name" required>' +
              '</div>' +
              '<div class="campo">' +
                '<label for="c-telefono">Celular</label>' +
                '<input id="c-telefono" name="telefono" type="tel" inputmode="tel" ' +
                       'autocomplete="tel" placeholder="0981 123 456" required>' +
                '<span class="campo__ayuda">Por acá coordinamos la entrega. Solo celulares.</span>' +
              '</div>' +
              /* CIUDAD Y DIRECCIÓN, obligatorias desde el 2/10/2026.
                 Se piden una sola vez acá y el checkout las trae solas. Son
                 dos campos más al registrarse, sí, pero son dos campos menos
                 en cada compra, que es donde de verdad se pierde gente. */
              '<div class="campo">' +
                '<label for="c-ciudad">Ciudad</label>' +
                '<input id="c-ciudad" name="ciudad" type="text" ' +
                       'autocomplete="address-level2" placeholder="Asunción" required>' +
              '</div>' +
              '<div class="campo">' +
                '<label for="c-direccion">Dirección</label>' +
                '<input id="c-direccion" name="direccion" type="text" ' +
                       'autocomplete="street-address" ' +
                       'placeholder="Calle, número y una referencia" required>' +
                '<span class="campo__ayuda">Con una referencia llegamos sin llamarte.</span>' +
              '</div>' +
              campoGimnasio('') +
              campoDocumento('', '')) +

            '<div class="campo">' +
              '<label for="c-email">Correo</label>' +
              '<input id="c-email" name="email" type="email" inputmode="email" ' +
                     'autocomplete="email" required>' +
            '</div>' +

            '<div class="campo">' +
              '<label for="c-clave">Contraseña</label>' +
              '<input id="c-clave" name="clave" type="password" ' +
                     'autocomplete="' + (esIngreso ? 'current-password' : 'new-password') + '" required>' +
              (esIngreso ? '' : '<span class="campo__ayuda">Ocho caracteres o más.</span>') +
            '</div>' +

            '<button class="btn btn--primario btn--bloque" type="submit">' +
              (esIngreso ? 'Entrar' : 'Crear mi cuenta') +
            '</button>' +
          '</form>' +

          /* Va DEBAJO del boton y no al lado del campo: arriba compite con
             "Entrar", que es lo que el 99% viene a hacer. Solo en la pestana
             de ingreso; en la de registro no tiene sentido. */
          (esIngreso
            ? '<p class="cuenta__pie"><a href="#" data-ver="olvide">' +
              '¿Olvidaste tu contraseña?</a></p>'
            : '') +

          (googleId ?
            '<div class="cuenta__o"><span>o</span></div>' +
            '<div class="cuenta__google" data-google></div>' : '') +

          '<p class="cuenta__pie">' +
            'Podés comprar sin cuenta cuando quieras. ' +
            '<a href="productos.html">Ver productos</a>.' +
          '</p>' +

        '</div>' +
      '</div>';
  }

  /* Google no entrega el teléfono, nunca. Así que una cuenta creada con
     Google llega sin él, y sin teléfono no se puede coordinar una entrega.
     Esta pantalla es la que cierra ese hueco. */
  function pantallaCompletar() {
    return '' +
      '<div class="contenedor cuenta">' +
        '<div class="cuenta__caja">' +
          '<h1 class="cuenta__titulo">Nos faltan tus datos de entrega</h1>' +
          '<p class="cuenta__intro">Hola, ' + esc(yo.nombre) + '. Nos faltan estos datos para ' +
            'poder llevarte el pedido. Se cargan una vez y después ya no te los pedimos más.</p>' +
          '<p class="cuenta__error" data-error hidden></p>' +
          '<form data-form="perfil" novalidate>' +
            '<input type="hidden" name="nombre" value="' + esc(yo.nombre) + '">' +
            '<div class="campo">' +
              '<label for="c-telefono">Celular</label>' +
              '<input id="c-telefono" name="telefono" type="tel" inputmode="tel" ' +
                     'autocomplete="tel" placeholder="0981 123 456" ' +
                     'value="' + esc(telefonoLindo(yo.telefono)) + '" required autofocus>' +
            '</div>' +
            '<div class="campo">' +
              '<label for="c-ciudad">Ciudad</label>' +
              '<input id="c-ciudad" name="ciudad" type="text" autocomplete="address-level2" ' +
                     'placeholder="Asunción" value="' + esc(yo.ciudad || '') + '" required>' +
            '</div>' +
            '<div class="campo">' +
              '<label for="c-direccion">Dirección</label>' +
              '<input id="c-direccion" name="direccion" type="text" autocomplete="street-address" ' +
                     'placeholder="Calle, número y una referencia" ' +
                     'value="' + esc(yo.direccion || '') + '" required>' +
            '</div>' +
            campoGimnasio(yo.gimnasio || '') +
            '<button class="btn btn--primario btn--bloque" type="submit">Guardar</button>' +
          '</form>' +
        '</div>' +
      '</div>';
  }

  /* ------------------------------------------------------------------
     CUENTA MAYORISTA  ·  12/10/2026
     ------------------------------------------------------------------
     Cuatro estados y una pantalla distinta para cada uno. Importa que sean
     cuatro y no dos: "todavía no pediste" y "pediste y estamos viendo" son
     situaciones opuestas para el que mira, y mostrar el mismo formulario en
     las dos hace que el comercio lo mande tres veces pensando que no llegó.

     El que ya es mayorista no ve un formulario sino la confirmación de que
     sus precios están activos. Sin eso, un comercio que entra y ve precios
     más bajos puede creer que hay un error y llamar para avisar.

     EL RUC SE PIDE ACÁ, Y SOLO ACÁ. Para un consumidor final es opcional en
     "Tus datos": puede comprar sin pedir factura a su nombre. Un comercio que
     revende factura con RUC siempre, así que acá es obligatorio. Si ya lo
     cargó en su cuenta, el campo viene lleno y no lo escribe dos veces.

     LO QUE NO SE VUELVE A PREGUNTAR: nombre, celular, correo y ciudad. Ya
     están en la cuenta, y esta pantalla está adentro de la cuenta. Pedir dos
     veces el mismo dato es la forma más rápida de que alguien abandone.
     ------------------------------------------------------------------ */
  function bloqueMayorista() {
    var estado = yo.mayorista || 'no';

    if (estado === 'aprobado') {
      return '' +
        '<section class="cuenta__bloque cuenta__bloque--ancho" id="mayorista">' +
          '<h2>Cuenta mayorista</h2>' +
          '<p class="cuenta__nota">Está activa' +
            (yo.comercio ? ' para <strong>' + esc(yo.comercio) + '</strong>' : '') + '. ' +
            'Los precios que ves en toda la web ya son los tuyos, con los descuentos ' +
            'por cantidad aplicados. Cualquier cambio en tus condiciones, hablalo con tu asesor.</p>' +
        '</section>';
    }

    if (estado === 'pendiente') {
      return '' +
        '<section class="cuenta__bloque cuenta__bloque--ancho" id="mayorista">' +
          '<h2>Cuenta mayorista</h2>' +
          '<p class="cuenta__nota">Recibimos tu solicitud' +
            (yo.comercio ? ' para <strong>' + esc(yo.comercio) + '</strong>' : '') + ' y la ' +
            'estamos revisando. Te escribimos al celular que tenés cargado apenas la resolvamos. ' +
            'Mientras tanto podés comprar normalmente a precio de lista.</p>' +
        '</section>';
    }

    /* 'no' y 'rechazado' ven el mismo formulario. Que un rechazado pueda
       volver a pedirlo es a propósito: un comercio que abrió local o que
       creció tiene derecho, y obligarlo a escribir por WhatsApp para eso es
       perder la venta. Lo que no se le dice es que fue rechazado antes: no
       suma nada y arranca la conversación torcida. */
    return '' +
      '<section class="cuenta__bloque cuenta__bloque--ancho" id="mayorista">' +
        '<h2>¿Tenés un comercio?</h2>' +
        '<p class="cuenta__nota">Si revendés o tenés un gimnasio, pedí la cuenta mayorista. ' +
          'Un asesor la revisa y te avisamos; después vas a ver tus precios en toda la web, ' +
          'con descuentos por cantidad.</p>' +
        '<form data-form="mayorista" novalidate>' +
          '<div class="campo">' +
            '<label for="c-comercio">Razón social</label>' +
            '<input id="c-comercio" name="comercio" type="text" maxlength="120" ' +
                   'value="' + esc(yo.comercio || '') + '" required>' +
            '<span class="campo__ayuda">Como figura en la factura.</span>' +
          '</div>' +
          '<div class="campo">' +
            '<label for="c-ruc">RUC</label>' +
            '<input id="c-ruc" name="ruc" type="text" inputmode="numeric" maxlength="24" ' +
                   'placeholder="80012345-6" ' +
                   'value="' + esc(yo.docTipo === 'ruc' ? (yo.documento || '') : '') + '" required>' +
            '<span class="campo__ayuda">Con el guión y el dígito verificador.</span>' +
          '</div>' +
          '<div class="campo">' +
            '<label for="c-fantasia">Nombre de fantasía <span class="campo__opcional">(opcional)</span></label>' +
            '<input id="c-fantasia" name="fantasia" type="text" maxlength="120" ' +
                   'placeholder="Como lo conoce la gente">' +
          '</div>' +
          '<div class="campo">' +
            '<label for="c-rubro">Rubro</label>' +
            '<select id="c-rubro" name="rubro">' +
              '<option value="">— Elegí —</option>' +
              ['Tienda deportiva', 'Gimnasio', 'Farmacia', 'Dietética',
               'Supermercado', 'Distribuidora', 'Otro'].map(function (r) {
                return '<option value="' + esc(r) + '">' + esc(r) + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="campo">' +
            '<label for="c-may-dir">Dirección del local <span class="campo__opcional">(opcional)</span></label>' +
            '<input id="c-may-dir" name="mayDireccion" type="text" maxlength="200" ' +
                   'placeholder="Calle y número">' +
            '<span class="campo__ayuda">Si es distinta de la dirección de entrega que ya cargaste.</span>' +
          '</div>' +
          /* "¿Ya le compran a Vitalica?" y la nota libre estaban acá y los sacó
             Diego el 13/10/2026: no le cambian la decisión de aprobar o no, y
             cada campo de más es gente que abandona el formulario.

             Las columnas may_yacompra y may_nota quedan en la base. Borrar una
             columna es tirar datos, y si mañana se quiere volver a preguntar,
             el lugar donde guardarlo ya existe. */
          '<button class="btn btn--primario" type="submit">Pedir cuenta mayorista</button>' +
        '</form>' +
      '</section>';
  }

  /* QUÉ HACER DESPUÉS DE CREAR LA CUENTA  ·  17/11/2026
     ----------------------------------------------------------------------
     Lo reportó Diego: terminás de registrarte, tocás Guardar y te quedás
     parado en la misma pantalla. Y tenía razón: el que recién se registra
     aterrizaba directo en "Tus datos", que es un formulario con todo lo que
     acababa de escribir. Leído de afuera, parece que no se guardó y que hay
     que volver a cargarlo.

     El problema de fondo es que esta pantalla está pensada para el que VUELVE
     --a mirar un pedido, a cambiar una dirección-- y el que recién se
     registró no viene a eso: viene de crear la cuenta y quiere seguir
     comprando. Son dos personas distintas en la misma página.

     NO SE REDIRIGE SOLO A LA PORTADA. Mandar a alguien a otra página sin que
     lo pida es quitarle la confirmación de lo que acaba de hacer: llega al
     home y no sabe si la cuenta quedó creada. Se le dice que está listo y se
     le ofrece a dónde ir, que es lo que Diego pidió como mínimo.

     EL CARRITO MANDA. Si tiene algo adentro, casi seguro se registró en el
     medio de una compra --el checkout lo trae acá-- y lo que quiere es
     terminarla, no ver el catálogo de nuevo. */
  function bloqueRecienCreada() {
    if (!recienCreada && !recienEntro) return '';

    var enCarrito = 0;
    try { enCarrito = Carrito.cantidadTotal(); } catch (e) { enCarrito = 0; }

    var acciones = '';
    if (enCarrito > 0) {
      acciones += '<a class="btn btn--primario" href="carrito.html">' +
                  'Seguir con mi compra (' + enCarrito + ')</a>' +
                  '<a class="btn btn--contorno" href="productos.html">Ver productos</a>';
    } else {
      acciones += '<a class="btn btn--primario" href="productos.html">Ver productos</a>' +
                  '<a class="btn btn--contorno" href="index.html">Ir a la portada</a>';
    }

    var nombre = esc(yo.nombre.split(' ')[0]);

    /* Dos textos para dos momentos distintos. Al que recien creo la cuenta
       hay que confirmarle que quedo creada; al que entro eso no le dice
       nada --ya la tenia-- y lo unico que necesita es la salida. */
    var titulo = recienCreada
      ? 'Listo, tu cuenta está creada'
      : 'Hola de nuevo, ' + nombre;
    var texto = recienCreada
      ? 'Ya estás dentro, ' + nombre + '. Tus datos quedaron guardados: ' +
        'no los vas a tener que escribir de nuevo cuando compres.'
      : (enCarrito > 0
          ? 'Ya estás dentro. Tenés una compra empezada: seguí desde donde la dejaste.'
          : 'Ya estás dentro. Tus datos ya están cargados, así que no te los ' +
            'vamos a pedir de nuevo cuando compres.');

    return '<div class="cuenta__listo">' +
             '<h2 class="cuenta__listo__t">' + titulo + '</h2>' +
             '<p class="cuenta__listo__p">' + texto + '</p>' +
             '<div class="cuenta__listo__acciones">' + acciones + '</div>' +
             '<p class="cuenta__listo__pie">Más abajo podés revisar tus datos ' +
             'y ver tus pedidos cuando quieras.</p>' +
           '</div>';
  }

  function pantallaConSesion() {
    return '' +
      '<div class="contenedor cuenta cuenta--adentro">' +

        '<header class="cuenta__cabecera">' +
          '<p class="eyebrow">Mi cuenta</p>' +
          '<h1>Hola, ' + esc(yo.nombre.split(' ')[0]) + '</h1>' +
        '</header>' +

        bloqueRecienCreada() +

        '<p class="cuenta__error" data-error hidden></p>' +

        '<div class="cuenta__grid">' +

          '<section class="cuenta__bloque">' +
            '<h2>Tus datos</h2>' +
            '<form data-form="perfil" novalidate>' +
              '<div class="campo">' +
                '<label for="c-nombre">Nombre y apellido</label>' +
                '<input id="c-nombre" name="nombre" type="text" autocomplete="name" ' +
                       'value="' + esc(yo.nombre) + '" required>' +
              '</div>' +
              '<div class="campo">' +
                '<label for="c-telefono">Celular</label>' +
                '<input id="c-telefono" name="telefono" type="tel" inputmode="tel" ' +
                       'autocomplete="tel" value="' + esc(telefonoLindo(yo.telefono)) + '" required>' +
              '</div>' +
              '<div class="campo">' +
                '<label for="c-ciudad">Ciudad</label>' +
                '<input id="c-ciudad" name="ciudad" type="text" autocomplete="address-level2" ' +
                       'value="' + esc(yo.ciudad || '') + '" required>' +
              '</div>' +
              '<div class="campo">' +
                '<label for="c-direccion">Dirección</label>' +
                '<input id="c-direccion" name="direccion" type="text" autocomplete="street-address" ' +
                       'value="' + esc(yo.direccion || '') + '" required>' +
                '<span class="campo__ayuda">Es la que te vamos a proponer al comprar. ' +
                  'Si un día querés mandar un pedido a otro lado, lo cambiás ahí mismo.</span>' +
              '</div>' +
              campoGimnasio(yo.gimnasio || '') +
              campoDocumento(yo.docTipo || '', yo.documento || '') +
              '<div class="campo">' +
                '<label for="c-email">Correo</label>' +
                '<input id="c-email" type="email" value="' + esc(yo.email) + '" disabled>' +
                '<span class="campo__ayuda">El correo identifica tu cuenta y no se cambia acá. ' +
                  'Si lo necesitás, escribinos.</span>' +
              '</div>' +
              '<button class="btn btn--primario" type="submit">Guardar cambios</button>' +
            '</form>' +
          '</section>' +

          '<section class="cuenta__bloque">' +
            '<h2>' + (yo.conClave ? 'Cambiar contraseña' : 'Poner una contraseña') + '</h2>' +
            (yo.conClave ? '' :
              '<p class="cuenta__nota">Entraste con Google, así que todavía no tenés ' +
              'contraseña acá. Si le ponés una, vas a poder entrar de las dos formas.</p>') +
            '<form data-form="clave" novalidate>' +
              (yo.conClave ?
                '<div class="campo">' +
                  '<label for="c-actual">Contraseña actual</label>' +
                  '<input id="c-actual" name="actual" type="password" ' +
                         'autocomplete="current-password" required>' +
                '</div>' : '') +
              '<div class="campo">' +
                '<label for="c-nueva">' + (yo.conClave ? 'Nueva contraseña' : 'Contraseña') + '</label>' +
                '<input id="c-nueva" name="nueva" type="password" autocomplete="new-password" required>' +
                '<span class="campo__ayuda">Ocho caracteres o más.</span>' +
              '</div>' +
              '<button class="btn btn--contorno" type="submit">Guardar</button>' +
            '</form>' +
          '</section>' +

        '</div>' +

        bloqueMayorista() +

        '<section class="cuenta__bloque cuenta__bloque--ancho" id="pedidos">' +
          '<h2>Tus pedidos</h2>' +
          '<div data-pedidos><p class="texto-apagado">Buscando…</p></div>' +
        '</section>' +

        '<footer class="cuenta__salidas">' +
          '<button class="btn btn--contorno" type="button" data-salir>Cerrar sesión</button>' +
          '<button class="btn btn--fino" type="button" data-salir-todo>' +
            'Cerrar sesión en todos los dispositivos</button>' +
        '</footer>' +

      '</div>';
  }

  /* ------------------------------------------------------------------
     Pintar
     ------------------------------------------------------------------ */
  function pintar() {
    /* LA DEL TOKEN VA PRIMERO, HAYA SESION O NO  ·  corregido el 21/10/2026
       --------------------------------------------------------------------
       La primera version pedia que no hubiera sesion, razonando que quien ya
       esta adentro cambia la clave desde su cuenta. Facundo probo el enlace
       con la sesion abierta y fue a parar a "Hola, Facundo": el enlace era
       valido, no paso nada, y se quedo sin saber que hacer.

       El razonamiento estaba mal. Quien olvido su contrasena puede tener una
       sesion abierta en otro navegador o en el celular --es justamente lo
       normal: la olvidaste porque hace meses que no la escribis--. Y el token
       que vino por correo ya prueba que esa casilla es suya, que es mas de lo
       que prueba una sesion vieja.

       La de "olvide mi contrasena" SI sigue siendo solo sin sesion: ahi no hay
       token, y a quien esta adentro le corresponde el formulario de su cuenta,
       que pide la contrasena actual. */
    if (vista === 'nueva-clave')        caja.innerHTML = pantallaNuevaClave();
    else if (!yo && vista === 'olvide') caja.innerHTML = pantallaOlvide();
    else if (!yo)           caja.innerHTML = pantallaSinSesion();
    else if (!yo.completo)  caja.innerHTML = pantallaCompletar();
    else {
      caja.innerHTML = pantallaConSesion();
      traerPedidos();
    }
    var foco = caja.querySelector('input:not([disabled])');
    if (foco && !yo) foco.focus();

    documentoVivo(caja);

    /* El formulario de cuenta mayorista también se completa solo. Es donde más
       sentido tiene: el campo se llama "Razón social — como figura en la
       factura", que es exactamente el dato que devuelve Odoo.

       Acá no hay selector de CI/RUC: el campo ya es de RUC, así que se conecta
       sin selTipo. Ver assets/js/ruc-autollenar.js. */
    if (window.VitalicaRuc) {
      window.VitalicaRuc.conectar({
        inpDoc: caja.querySelector('#c-ruc'),
        destinos: {
          nombre:    caja.querySelector('#c-comercio'),
          direccion: caja.querySelector('#c-may-dir')
        },
        dondeAvisar: caja.querySelector('#c-ruc')
      });
    }

    dibujarGoogle();

    /* El menu del encabezado tiene "Mis pedidos", que apunta a #pedidos. Como
       esta pagina se dibuja con JavaScript, cuando el navegador busca ese
       ancla todavia no existe: hay que llevarlo a mano despues de pintar. */
    /* #pedidos y #mayorista: el menú y el footer apuntan ahí, y como esta
       página se dibuja con JavaScript, cuando el navegador busca el ancla
       todavía no existe. Hay que llevarlo a mano después de pintar. */
    if (location.hash === '#pedidos' || location.hash === '#mayorista') {
      var destino = caja.querySelector(location.hash);
      if (destino) destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }


  /* ------------------------------------------------------------------
     EL BOTON DE GOOGLE

     Se dibuja despues de cada repintado porque la pantalla se rehace
     entera, y el boton que dibuja Google vive en el DOM: si no se lo
     vuelve a pedir, queda el hueco vacio.

     El script de Google se carga UNA sola vez y recien cuando hace falta.
     Si alguien entra con la sesion ya abierta, no se le pide nada a un
     servidor ajeno. Eso no es solo velocidad: es no contarle a Google que
     esa persona entro, cuando no hay ningun motivo para hacerlo.
     ------------------------------------------------------------------ */
  var googleCargando = false;

  function dibujarGoogle() {
    var hueco = caja.querySelector('[data-google]');
    if (!hueco || !googleId) return;

    if (window.google && window.google.accounts && window.google.accounts.id) {
      pintarBotonGoogle(hueco);
      return;
    }
    if (googleCargando) return;
    googleCargando = true;

    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = function () {
      var h = caja.querySelector('[data-google]');
      if (h) pintarBotonGoogle(h);
    };
    /* Si el script no carga -sin internet, una red que bloquea Google- no se
       muestra ningun error: el formulario de correo y contrasena sigue ahi y
       funciona. Un cartel rojo por algo que la persona no puede arreglar solo
       la asusta. */
    s.onerror = function () { googleCargando = false; };
    document.head.appendChild(s);
  }

  function pintarBotonGoogle(hueco) {
    try {
      window.google.accounts.id.initialize({
        client_id: googleId,
        callback: entrarConGoogle,
        /* Sin la ventanita que aparece sola arriba a la derecha. Tapa el
           contenido, sorprende, y en esta pagina el boton ya esta a la vista. */
        auto_select: false,
        cancel_on_tap_outside: true
      });
      window.google.accounts.id.renderButton(hueco, {
        theme: 'outline',
        size: 'large',
        width: 340,
        shape: 'pill',
        text: 'continue_with',
        locale: 'es'
      });
    } catch (e) { /* si Google cambia su interfaz, queda el formulario normal */ }
  }

  /* VOLVER DE DONDE SE VINO  ·  29/10/2026
     ------------------------------------------------------------------------
     Facundo: "probe ingresar y me llevo a mis datos y no a la pantalla donde
     estaba, probe google y lo mismo".

     Tenia razon y era un agujero de esta pagina, no del checkout. Los
     enlaces del zocalo traen ?volver=checkout; si entro bien, se vuelve ahi.
     Sin esto, alguien a mitad de una compra entra, aterriza en su perfil, y
     tiene que darse cuenta solo de que para seguir comprando hay que navegar
     de nuevo al carrito. La mayoria no se da cuenta: abandona.

     El formulario del checkout no se pierde --se guarda en sessionStorage
     desde el 21/10-- asi que al volver esta todo como lo dejo, ahora ademas
     con los datos de la cuenta.

     Solo se aceptan destinos de la propia web, escritos a mano en esta
     lista. Un 'volver' que admita cualquier direccion es una puerta para
     mandar gente a otro sitio desde un enlace que parece nuestro. */
  var DESTINOS_VOLVER = { checkout: 'checkout.html', carrito: 'carrito.html' };

  function volverSiCorresponde() {
    var v = new URLSearchParams(location.search).get('volver') || '';
    var destino = DESTINOS_VOLVER[v];
    if (destino && yo) { location.href = destino; return true; }
    return false;
  }

  function entrarConGoogle(respuesta) {
    if (!respuesta || !respuesta.credential) return;
    mostrarError('');
    pedir({ accion: 'google', credential: respuesta.credential }).then(function (r) {
      if (!r.ok) { mostrarError(r.error || 'No se pudo entrar con Google.'); return; }
      yo = r.cliente || null;
      if (volverSiCorresponde()) return;
      pintar();
    });
  }

  function traerPedidos() {
    var d = caja.querySelector('[data-pedidos]');
    if (!d) return;

    pedir({ accion: 'pedidos' }).then(function (r) {
      if (!r.ok || !r.pedidos || !r.pedidos.length) {
        d.innerHTML =
          '<p class="texto-apagado">Todavía no hiciste ningún pedido.</p>' +
          '<a class="btn btn--primario mt-4" href="productos.html">Ver productos</a>';
        return;
      }
      d.innerHTML =
        '<ul class="cuenta__pedidos">' +
        r.pedidos.map(function (p) {
          /* LA FACTURA  ·  19/10/2026
             --------------------------------------------------------------
             Cuando Odoo factura el pedido, el número y el CDC llegan solos y
             se muestran acá. El CDC es el código de la factura electrónica:
             con eso el cliente entra al portal de la DNIT y descarga su
             comprobante, sin tener que pedírselo a nadie por WhatsApp.

             El PDF no se puede traer de Odoo —bloquea ese método para las
             llamadas externas— así que esto es lo que sí podemos darle, y
             alcanza. */
          var fac = '';
          if (p.factura) {
            fac = '<div class="cuenta__factura">' +
                    '<strong>Factura ' + esc(p.factura) + '</strong>' +
                    (p.factura_cdc
                      ? '<span class="cuenta__cdc">CDC ' + esc(p.factura_cdc) + '</span>' +
                        '<a class="cuenta__cdc-link" ' +
                           'href="https://ekuatia.set.gov.py/consultas/" ' +
                           'target="_blank" rel="noopener">Descargala en el portal de la DNIT →</a>'
                      : '') +
                  '</div>';
          }

          return '<li class="cuenta__pedido">' +
                   '<div>' +
                     '<strong>' + esc(p.numero) + '</strong>' +
                     '<span class="cuenta__pedido-fecha">' + esc(fechaLinda(p.creado)) + '</span>' +
                     fac +
                   '</div>' +
                   '<div class="cuenta__pedido-der">' +
                     '<span class="cuenta__pedido-total">' + guaranies(p.total) + '</span>' +
                     '<span class="cuenta__pedido-estado">' + esc(p.estado || 'nuevo') + '</span>' +
                   '</div>' +
                 '</li>';
        }).join('') +
        '</ul>';
    });
  }

  /* ------------------------------------------------------------------
     Lo que hace la gente
     ------------------------------------------------------------------ */
  caja.addEventListener('click', function (e) {
    var tab = e.target.closest('[data-ver]');
    if (tab) {
      /* Los enlaces "¿Olvidaste tu contraseña?" y "Volver a ingresar" usan el
         mismo data-ver que las pestañas, asi que caen acá. Como son <a href="#">,
         hay que frenar el salto al ancla o la pagina pega un salto al tope. */
      if (tab.tagName === 'A') e.preventDefault();
      /* Al salir de la pantalla del token se limpia la direccion. Si no, queda
         ?clave=... en la barra y un F5 vuelve a la pantalla de la clave nueva
         con un enlace que quiza ya se uso. */
      if (vista === 'nueva-clave' && tab.dataset.ver !== 'nueva-clave') {
        tokenClave = '';
        try { history.replaceState(null, '', location.pathname); } catch (err) {}
      }
      vista = tab.dataset.ver; pintar(); return;
    }

    if (e.target.closest('[data-salir]')) {
      pedir({ accion: 'salir' }).then(function () { yo = null; vista = 'ingreso'; pintar(); });
      return;
    }

    if (e.target.closest('[data-salir-todo]')) {
      pedir({ accion: 'salir-de-todo' }).then(function () { yo = null; vista = 'ingreso'; pintar(); });
    }
  });

  caja.addEventListener('submit', function (e) {
    var form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    mostrarError('');

    var datos = { accion: form.dataset.form };
    /* input Y select. Decía solo 'input[name]', y por eso lo que se elegía en
       un desplegable no viajaba nunca: el gimnasio se guardaba siempre vacío y
       nadie lo notó, porque el servidor acepta un gimnasio vacío sin chistar.
       Se vio recién con la cédula, que sí se queja cuando falta el tipo. */
    var campos = form.querySelectorAll('input[name], select[name], textarea[name]');
    for (var i = 0; i < campos.length; i++) {
      datos[campos[i].name] = campos[i].value;
    }

    /* Lo único que se revisa acá: que no esté vacío. Todo lo demás lo decide
       el servidor, que es el que no se puede saltear. */
    var vacio = false;
    for (var k = 0; k < campos.length; k++) {
      if (campos[k].required && !campos[k].value.trim()) { vacio = true; campos[k].focus(); break; }
    }
    if (vacio) { mostrarError('Completá los campos que faltan.'); return; }

    /* LOS DOS DEL RESTABLECIMIENTO VAN A api/recuperar.php, no a cuenta.php.
       Se atienden acá arriba y se sale: si siguieran de largo, pedir() los
       mandaria al archivo equivocado y el servidor contestaria "accion
       desconocida". */
    if (datos.accion === 'reset-pedir' || datos.accion === 'reset-cambiar') {
      var cuerpo = (datos.accion === 'reset-pedir')
        ? { accion: 'pedir',   email: datos.email }
        : { accion: 'cambiar', token: tokenClave, clave: datos.clave };

      ocupado(true);
      pedirRecuperar(cuerpo).then(function (r) {
        ocupado(false);

        if (!r.ok) { mostrarError(r.mensaje || 'No se pudo.'); return; }

        if (datos.accion === 'reset-pedir') {
          /* Se vuelve a la pantalla de ingreso con el aviso arriba. Dejarlo en
             el formulario invita a mandarlo de nuevo, y el segundo pedido
             anula el enlace del primero: justo el que acaba de salir. */
          vista = 'ingreso';
          pintar();
          avisar(r.mensaje);
          return;
        }

        /* Clave cambiada. El servidor cerro todas las sesiones a proposito, asi
           que no queda adentro: entra con la nueva, y asi comprueba que anda.
           Se limpia la direccion para que el enlace usado no quede en la barra.

           'yo = null' no es de mas: si cambio la clave CON la sesion abierta,
           la cookie ya no sirve pero la variable todavia tiene sus datos, y
           pintar() le mostraria su cuenta como si nada. La primera accion que
           intentara ahi le contestaria "no autorizado". */
        yo = null;
        tokenClave = '';
        try { history.replaceState(null, '', location.pathname); } catch (err) {}
        vista = 'ingreso';
        pintar();
        avisar(r.mensaje);
      });
      return;
    }

    ocupado(true);
    pedir(datos).then(function (r) {
      ocupado(false);
      if (!r.ok) { mostrarError(r.error || 'No se pudo.'); return; }

      if (datos.accion === 'clave') {
        /* Acá no hay que repintar: los datos no cambiaron y repintar borraría
           el aviso antes de que alcance a leerlo. */
        form.reset();
        mostrarError('');
        avisar('Contraseña actualizada.');
        return;
      }

      yo = r.cliente || null;
      /* Se prende acá y no se apaga: dura lo que dura esta visita. Si la
         persona completa sus datos de entrega en el paso siguiente, el
         cartel tiene que seguir estando cuando llegue a su cuenta. */
      if (datos.accion === 'registro') recienCreada = true;
      if (datos.accion === 'ingreso')  recienEntro  = true;
      /* Solo al ENTRAR o REGISTRARSE se vuelve. Guardar el perfil o pedir
         cuenta mayorista son cosas que se hacen estando en esta pagina: si
         ahi tambien se volviera, la persona perderia de vista que su cambio
         se guardo. */
      if ((datos.accion === 'ingreso' || datos.accion === 'registro')
          && volverSiCorresponde()) return;
      pintar();
      if (datos.accion === 'perfil') avisar('Datos guardados.');
      /* El bloque ya cambió solo a "estamos revisando", pero el aviso de
         arriba es el que confirma que el envío salió. Sin él, el formulario
         desaparece y queda la duda de si se mandó o si se rompió algo. */
      if (datos.accion === 'mayorista') avisar('Solicitud enviada. Te avisamos al celular.');
    });
  });

  /* Un aviso que se va solo. No usa alert() porque eso frena la página entera
     y en el celular tapa todo. */
  function avisar(texto) {
    var p = document.createElement('p');
    p.className = 'cuenta__aviso';
    p.textContent = texto;
    var c = caja.querySelector('.cuenta');
    if (c) c.insertBefore(p, c.firstChild);

    /* EL AVISO VA ARRIBA DE TODO, Y EL BOTON QUE LO DISPARA PUEDE ESTAR
       ABAJO DE TODO.  ·  17/11/2026
       -------------------------------------------------------------------
       "Guardar cambios" está al final de un formulario largo: quien lo toca
       suele tener el encabezado fuera de la pantalla, asi que el aviso
       aparecia y se iba sin que nadie lo viera. Desde afuera eso es
       exactamente igual a que el boton no funcione, y es la mitad de lo que
       reporto Diego.

       Solo se mueve la pagina si el aviso quedo fuera de la vista. Si ya se
       ve, moverla seria un salto molesto y sin motivo. */
    try {
      var caja2 = p.getBoundingClientRect();
      if (caja2.top < 0 || caja2.bottom > (window.innerHeight || 0)) {
        p.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    } catch (e) {}

    setTimeout(function () { p.remove(); }, 4000);
  }

  /* ------------------------------------------------------------------
     Arranque
     ------------------------------------------------------------------ */
  pedir({ accion: 'yo' }).then(function (r) {
    yo = (r && r.ok && r.cliente) || null;
    googleId = (r && r.googleId) || '';

    /* ?crear en la dirección abre directo el formulario de alta. Lo usan los
       enlaces de "creá tu cuenta" que hay en otras páginas: mandar a alguien
       a una pantalla de ingreso cuando toco "crear cuenta" es el tipo de cosa
       que hace que se vaya. */
    try {
      if (new URLSearchParams(location.search).has('crear')) vista = 'registro';
    } catch (err) {}

    pintar();
  });

})();
