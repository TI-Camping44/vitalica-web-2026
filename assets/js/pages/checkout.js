/* ==========================================================================
   VITALICA — pages/checkout.js  ·  ARMAR PEDIDO POR WHATSAPP
   --------------------------------------------------------------------------
   La venta NO se cobra en el sitio: se cierra por WhatsApp con un asesor.
   Este paso final junta los datos del cliente y arma un mensaje prolijo con
   el pedido completo, que se abre directamente en el chat de Vitalica.

   Flujo:
     1) Datos de contacto
     2) Entrega: Gran Asunción / Interior / Retiro en un local
     3) Cómo va a pagar
     4) "Enviar pedido por WhatsApp" → abre wa.me con todo precargado

   QUÉ SÍ Y QUÉ NO HACE ESTO
   -------------------------
   Sí: calcula el envío según la zona, suma el total, numera el pedido y se lo
   manda al asesor con todos los datos para que no haya que preguntar nada.
   No: no cobra. No hay pasarela, no se toca una tarjeta y no se guarda ningún
   dato en ningún servidor — el pedido viaja por WhatsApp y nada más.

   El número de pedido es del lado del cliente: sirve para que las dos partes
   hablen del mismo pedido ("el VIT-...") sin backend. No garantiza unicidad
   absoluta; cuando exista base de datos, el número lo da ella.

   NOTA (IT): si más adelante se integra una pasarela (Bancard vPOS 2.0), el
   punto de reemplazo es la función enviarPedido(): en vez de abrir WhatsApp,
   ahí se crea la operación de pago. Ver HANDOFF-IT.md, sección 5.1.
   ========================================================================== */
(function () {
  var cont = document.querySelector('[data-checkout]');
  if (!cont) return;

  /* EL MODO DE PRUEBA SE PRENDE ANTES QUE NADA  ·  23/10/2026
     Esta llamada parece fuera de lugar acá arriba --el valor se usa recién
     mucho más abajo-- pero tiene que correr antes del corte por carrito
     vacío. Si no, abrir checkout.html?bancard=1 sin productos no prende
     nada: la función devuelve ahí nomás y la bandera nunca se guarda.

     Y ese es justamente el link que se le pasa a quien prueba desde afuera.
     Abrirlo primero, comprar después. Pedirle a alguien que cargue el
     carrito y recién ahí edite la dirección a mano es pedirle que se
     equivoque. */
  var verApagados = modoPruebaBancard();

  // Tomamos una "foto" de los items al entrar al checkout
  var items = Carrito.itemsDetallados();

  // --- Carrito vacío: no hay pedido que armar ---
  if (items.length === 0) {
    cont.innerHTML =
      '<div class="carrito-vacio">' +
        '<h2>Tu carrito está vacío</h2>' +
        '<p class="texto-apagado">Agregá productos antes de armar tu pedido.</p>' +
        '<a class="btn btn--primario btn--grande" href="productos.html">Ver productos</a>' +
      '</div>';
    return;
  }

  function fmt(v) { return v == null ? 'A confirmar' : Vitalica.formatearGs(v); }

  var envios  = VITALICA_CONFIG.envio || {};
  /* UN MEDIO APAGADO, Y UNA PUERTA PARA PROBARLO  ·  23/10/2026
     --------------------------------------------------------------------
     'activo: false' esconde un medio de pago. Es distinto de borrarlo: la
     tarjeta tiene el codigo entero escrito y las claves cargadas, pero
     mientras no certifiquen cobra contra el AMBIENTE DE PRUEBAS. Un cliente
     que pagara ahi creeria que pago, nosotros recibiriamos la confirmacion
     como si fuera buena, y no se habria movido un guarani. Eso no puede
     estar a la vista de nadie.

     Pero para certificar, el equipo de Bancard entra a vitalica.com.py y
     compra. Necesitan verlo. De ahi la puerta: con ?bancard=1 en la
     direccion, los medios apagados aparecen. Queda guardado en la pestaña
     para que sobreviva al viaje de ida y vuelta al formulario de pago.

     Es una puerta y no un secreto: lo unico que hace es mostrar un medio que
     cobra contra un ambiente de pruebas. Quien la encuentre no puede sacarle
     nada. Y el dia que Bancard certifique, se pone 'activo: true' y la
     puerta deja de tener sentido. */
  function modoPruebaBancard() {
    try {
      if (/[?&]bancard=1/.test(location.search)) {
        sessionStorage.setItem('vitalica_bancard_prueba', '1');
        return true;
      }
      return sessionStorage.getItem('vitalica_bancard_prueba') === '1';
    } catch (e) { return /[?&]bancard=1/.test(location.search); }
  }

  var metodos = ((VITALICA_CONFIG.pagos && VITALICA_CONFIG.pagos.metodos) || [])
    .filter(function (m) { return m && (m.activo !== false || verApagados); });

  /* Puntos de retiro PROPIOS. No son los aliados comerciales: en un local
     de un tercero se puede comprar, pero no retirar un pedido de la web.
     Si la lista está vacía, la opción de retiro no se ofrece. */
  var puntosRetiro = (VITALICA_CONFIG.retiro && VITALICA_CONFIG.retiro.puntos) || [];
  var hayRetiro = puntosRetiro.length > 0;

  var checkIcon = '<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 4 4L19 7"/></svg>';
  var waIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15l-1.3 4.7 4.8-1.3A10 10 0 1 0 12 2Zm5.6 14.1c-.2.7-1.4 1.3-2 1.4-.5.1-1.1.1-1.8-.1a14 14 0 0 1-6-5.3c-.5-.7-.8-1.6-.8-2.4 0-.9.5-1.4.7-1.6.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2 0 .4-.1.5l-.4.5c-.1.2-.3.3-.1.6.3.5.8 1.2 1.4 1.7.8.7 1.4.9 1.7 1 .2.1.4.1.5-.1l.7-.8c.2-.2.3-.2.5-.1l1.8.9c.2.1.4.2.4.3.1.2.1.7-.1 1.4Z"/></svg>';
  var pdfIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';

  /* ---- Número de pedido ----------------------------------------------------
     Formato VIT-AAMMDD-XXXX. Lo genera el navegador: sirve como referencia
     compartida en la conversación de WhatsApp, no como identificador de
     sistema. Cuando haya backend, el número lo emite el backend. */
  function generarNumero() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    var fecha = String(d.getFullYear()).slice(2) + p(d.getMonth() + 1) + p(d.getDate());
    var azar = String(Math.floor(Math.random() * 9000) + 1000);
    return 'VIT-' + fecha + '-' + azar;
  }
  var numeroPedido = generarNumero();

  /* ---- Costo del envío según la zona elegida ------------------------------
     Devuelve un número (0 = gratis) o null si la tarifa no está cargada,
     en cuyo caso el sitio dice "a confirmar" en vez de inventar un monto. */
  function costoEnvio(entrega) {
    /* Con cupon de gimnasio el costo sale de lo que mando el servidor, no de
       la tabla del sitio. Si los dos numeros no coinciden --la web cobrando
       25.000 y Odoo cargando el PaP de 30.000-- el cliente ve un total y la
       cotizacion dice otro. */
    if (cuponGym) {
      var op = cuponGym.entregas.filter(function (e) { return e.valor === entrega; })[0];
      return op ? op.costo : null;
    }
    if (entrega === 'retiro') return 0;
    /* ENTREGA EN EL GIMNASIO: sin costo.
       Vitalica tiene convenio con algunos y lleva todo junto a un solo lugar
       en vez de repartir cinco entregas sueltas; por eso puede no cobrarlo.
       Ver VITALICA_CONFIG.gimnasios en data.js. */
    if (entrega === 'gimnasio') return 0;
    var sub = Carrito.subtotal();
    if (envios.gratisDesde != null && sub != null && sub >= envios.gratisDesde) return 0;
    if (entrega === 'gran-asuncion') return envios.granAsuncion != null ? envios.granAsuncion : null;
    if (entrega === 'interior')      return envios.interior     != null ? envios.interior     : null;
    return null;
  }

  /* Agrega la opción "entregar en mi gimnasio" si el cliente tiene uno
     cargado Y ese gimnasio sigue teniendo convenio.
     --------------------------------------------------------------------
     Se revisa contra la lista en vez de confiar en lo que guardó la cuenta:
     si marketing saca un gimnasio del convenio, quien lo tenía elegido deja
     de ver la opción en su próxima compra. Confiar en el dato viejo sería
     regalar envíos de un acuerdo que ya no existe. */
  var miGimnasio = '';
  function gimnasioElegido() {
    return entregaElegida() === 'gimnasio' ? miGimnasio : '';
  }

  function ofrecerEntregaEnGimnasio(nombre) {
    var lista = (VITALICA_CONFIG.gimnasios || []);
    var g = lista.filter(function (x) { return x && x.nombre === nombre; })[0];
    if (!g) return;
    miGimnasio = g.nombre;

    var cont = document.querySelector('.opciones');
    if (!cont || cont.querySelector('[value="gimnasio"]')) return;

    cont.insertAdjacentHTML('beforeend', opcionEntrega(
      'gimnasio',
      'Entregar en mi gimnasio',
      g.nombre + (g.ciudad ? ' · ' + g.ciudad : '') + ' · sin costo de envío',
      false));
  }
  function etiquetaCosto(entrega) {
    var c = costoEnvio(entrega);
    if (c === null) return 'Costo a confirmar';
    /* 'Sin costo' cuando NO HAY envio --retiro o entrega en el gimnasio--, y
       'Envio gratis' cuando si lo hay y Vitalica lo regala. La diferencia no es
       cosmetica: decirle "envio gratis" a alguien que va a pasar a buscarlo es
       prometerle un envio que no existe. 'salon' es el retiro en Casa Central
       del flujo de cupones, asi que entra con los otros dos. */
    if (c === 0) {
      return (entrega === 'retiro' || entrega === 'gimnasio' || entrega === 'salon')
        ? 'Sin costo' : 'Envío gratis';
    }
    return Vitalica.formatearGs(c);
  }

  // ---- Helpers de render ----
  /* QUE EL NAVEGADOR PUEDA COMPLETAR SOLO  ·  13/11/2026
     ------------------------------------------------------------------------
     Hasta hoy estos siete campos salian pelados y el cliente escribia nombre,
     apellido, telefono, email, ciudad y direccion a mano, en el celular, en
     la pantalla de pagar. El navegador y el gestor de contrasenas ya tienen
     esos datos: lo unico que faltaba era decirles cual es cual.

     Los nombres NO son inventados: son los del estandar HTML (WHATWG autofill
     field names). 'address-level2' es la ciudad y 'address-level1' seria el
     departamento, que aca no pedimos. La direccion va como 'street-address'
     --una sola linea-- porque el campo es uno solo.

     'referencia' queda sin autocompletar a proposito: es un texto libre
     distinto en cada pedido ("porton negro", "al lado de la farmacia") y
     ofrecer el de la compra anterior confunde mas de lo que ayuda. */
  var AUTOCOMPLETAR = {
    nombre:    'given-name',
    apellido:  'family-name',
    telefono:  'tel',
    email:     'email',
    ciudad:    'address-level2',
    direccion: 'street-address'
  };

  function campo(label, name, tipo, req) {
    var auto = AUTOCOMPLETAR[name];
    /* El corrector ortografico subraya en rojo los correos y los deja peor:
       no hay nada que corregir en una direccion de correo. */
    var sinCorrector = (tipo === 'email' || tipo === 'tel');
    return '<div class="campo">' +
      '<label for="c-' + name + '">' + label + (req ? '' : ' <span class="texto-apagado">(opcional)</span>') + '</label>' +
      '<input id="c-' + name + '" name="' + name + '" type="' + tipo + '"' +
             (auto ? ' autocomplete="' + auto + '"' : '') +
             (sinCorrector ? ' spellcheck="false" autocapitalize="none"' : '') +
             (req ? ' required' : '') + '>' +
      '<p class="campo__error" id="e-' + name + '" hidden></p>' +
    '</div>';
  }
  function opcionEntrega(val, titulo, desc, checked) {
    return '<label class="opcion">' +
      '<input type="radio" name="entrega" value="' + val + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="opcion__texto"><strong>' + titulo + '</strong><span class="opcion__desc">' + desc + '</span></span>' +
      '<span class="opcion__precio" data-costo="' + val + '">' + etiquetaCosto(val) + '</span>' +
    '</label>';
  }
  /* ¿ESTE PAGO NECESITA WHATSAPP?  ·  21/10/2026
     --------------------------------------------------------------------
     Hasta hoy el sitio mandaba TODOS los pedidos a WhatsApp. Lo planteo
     Facundo: "que si elije retiro en local y demas sea confirmar pedido nomas,
     no que te obligue a ir al whatsapp", y antes "cuando elijan transferencia
     bancaria si debe de llevarte al whatsapp porque hay que confirmar eso".

     La pregunta que lo decide es una sola: ¿hay que arreglar el pago ANTES de
     entregar? Con transferencia si --hay que pasarle la cuenta y recibir el
     comprobante--; pagando en el mostrador no.

     Lo decide la FORMA DE PAGO y no la entrega. Alguien puede elegir retiro y
     pagar por transferencia, y esa transferencia hay que confirmarla igual.

     Sin medios de pago cargados se va a WhatsApp, que es como funcionaba el
     sitio entero hasta hoy: sin saber como paga, hay que hablar. */
  /* El texto y el boton del ultimo paso. Cambian con la forma de pago elegida,
     asi que se arman aparte y se repintan cuando cambia. */
  function bloqueConfirmar() {
    if (pagoNecesitaWhatsapp()) {
      return '<p class="form-bloque__nota">Al continuar se abre WhatsApp con tu pedido ya ' +
             'escrito. Un asesor te confirma disponibilidad y coordina el pago.</p>' +
             '<button type="submit" class="btn btn--whatsapp btn--grande btn--bloque">' +
             waIcon + ' Enviar pedido por WhatsApp</button>';
    }
    /* Sin WhatsApp. Y el texto NO dice "compra confirmada": el sitio todavia no
       cobra, y el pedido se cierra cuando la persona pasa a buscarlo y paga.
       Prometerle una compra cerrada seria el mismo error que mandarle un correo
       con un total que Odoo no va a facturar. */
    /* "EN CASO DE SER NECESARIO"  ·  21/10/2026
       Decia "nos contactamos con vos para avisarte cuando este listo". Eso es
       una promesa: compromete a Vitalica a escribir en todos los pedidos. Si
       alguien pasa a buscarlo y nadie le escribio, el sitio quedo debiendo
       algo. Asi se dice lo que de verdad va a pasar: se escribe si hace falta. */
    /* CON TARJETA SE COBRA ACA, Y HAY QUE DECIRLO  .  25/11/2026
       Esta rama no existia: la tarjeta de Bancard caia en la de abajo, la
       misma que "efectivo al retirar", y el cliente leia "Pagas al
       retirarlo" un segundo antes de que le debitaran el importe. */
    if (pagoCobraAhora()) {
      return '<p class="form-bloque__nota">Al confirmar se abre la pantalla de Bancard ' +
             'para pagar con tu tarjeta. El pedido queda cerrado cuando el pago se ' +
             'aprueba.</p>' +
             '<button type="submit" class="btn btn--primario btn--grande btn--bloque">' +
             'Confirmar y pagar</button>';
    }

    return '<p class="form-bloque__nota">Confirmás tu pedido y, en caso de ser necesario, ' +
           'te escribimos para coordinar. Pagás al retirarlo.</p>' +
           '<button type="submit" class="btn btn--primario btn--grande btn--bloque">' +
           'Confirmar mi pedido</button>';
  }

  /* El WhatsApp de consulta. NO lleva el pedido entero: ese mensaje tiene
     sentido cuando hay que cerrarlo, no cuando ya quedo tomado. Lleva el
     numero, que es lo unico que el asesor necesita para encontrarlo. */
  function urlConsulta(datos) {
    /* OJO: whatsapp es un OBJETO, no el numero  ·  21/10/2026
       Esto decia String(VITALICA_CONFIG.whatsapp || ''), que da
       "[object Object]"; al sacarle lo que no son digitos quedaba vacio y el
       enlace salia como https://wa.me/?text=... --sin numero--, asi que abria
       WhatsApp en la pantalla de elegir contacto. Se lee .numero, igual que en
       el resto del sitio. */
    var numero = (VITALICA_CONFIG.whatsapp && VITALICA_CONFIG.whatsapp.numero) || '';
    var texto = 'Hola Vitalica! Tengo una consulta sobre mi pedido '
              + (datos && datos.numero ? datos.numero : numeroPedido) + '.';
    return 'https://wa.me/' + numero + '?text=' + encodeURIComponent(texto);
  }

  /* ESTE MEDIO, COBRA AHORA?  .  25/11/2026
     --------------------------------------------------------------------
     Tres textos del checkout daban por sentado que la web no cobra nunca:
     "No se cobra nada en la web", "Pagas al retirarlo" y "El precio final
     se confirma por WhatsApp". Eran ciertos hasta que Bancard entro en
     produccion el 30/10/2026. Desde entonces, a quien paga con tarjeta le
     mentian los tres, en la misma pantalla donde se le debita la plata.

     No alcanzaba con pagoNecesitaWhatsapp(): "efectivo al retirar" y
     "tarjeta al retirar" tampoco van a WhatsApp y tampoco cobran. La
     pregunta que hacia falta es otra, y es esta.

     Lo decide el dato (cobraEnLinea en data.js). El 'o el id es tarjeta' es
     una red: si alguien queda con un data.js viejo en la cache, el medio
     sigue reconociendose igual.

     EL MISMO CUIDADO QUE pagoNecesitaWhatsapp(): esto corre mientras se arma
     el HTML, cuando 'form' todavia es undefined. */
  function pagoCobraAhora() {
    if (!metodos.length) return false;
    var id = form ? pagoElegido() : metodos[0].id;
    var m = metodos.filter(function (x) { return x.id === id; })[0];
    if (!m) return false;
    return m.cobraEnLinea === true || m.id === 'tarjeta';
  }

  /* Los dos textos que cambian con la forma de pago y no estan dentro de
     bloqueConfirmar(): el de arriba del paso 3 y el del pie del resumen. */
  function textoEncabezadoPago() {
    return pagoCobraAhora()
      ? 'El pago se procesa en esta misma p&aacute;gina, con Bancard. '
        + 'El importe se debita al confirmar.'
      : 'No se cobra nada en la web. Esto le sirve al asesor para tener todo '
        + 'listo cuando te escriba.';
  }
  function textoNotaResumen() {
    var fin = ' Pedido <strong>' + numeroPedido + '</strong>.';
    if (pagoCobraAhora())       return 'El importe se debita al confirmar.' + fin;
    if (pagoNecesitaWhatsapp()) return 'El precio final se confirma por WhatsApp.' + fin;
    return 'Pag&aacute;s al retirarlo.' + fin;
  }

  function pagoNecesitaWhatsapp() {
    if (!metodos.length) return true;

    /* OJO CON EL MOMENTO EN QUE SE LLAMA: bloqueConfirmar() corre mientras se
       arma el HTML de la pagina, cuando 'form' todavia no existe --es un var
       de mas abajo, que en ese instante vale undefined-- y pagoElegido() le
       pide un querySelector. La primera version reventaba ahi y la pagina
       quedaba en blanco.

       Asi que si el formulario todavia no esta, se contesta con el primer
       medio de la lista, que es el que arranca marcado. Apenas el formulario
       existe, repintarConfirmar() lo vuelve a preguntar con la realidad. */
    var id = form ? pagoElegido() : metodos[0].id;
    var m = metodos.filter(function (x) { return x.id === id; })[0];
    if (!m) return true;
    return m.confirmarPorWhatsapp !== false;
  }

  function opcionPago(m, checked) {
    return '<label class="opcion" data-pago-opcion="' + m.id + '">' +
      '<input type="radio" name="pago" value="' + m.id + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="opcion__texto"><strong>' + m.nombre + '</strong>' +
        (m.descripcion ? '<span class="opcion__desc">' + m.descripcion + '</span>' : '') +
      '</span>' +
    '</label>';
  }

  /* ---- Resumen lateral: subtotal + envío + total ---- */
  function resumen(entrega) {
    var lineas = items.map(function (it) {
      return '<div class="resumen-linea"><span>' + it.cantidad + '× ' + it.producto.nombre +
        (it.varianteTexto ? ' <small class="texto-apagado">' + it.varianteTexto + '</small>' : '') +
        '</span><span>' + fmt(it.subtotalLinea) + '</span></div>';
    }).join('');

    var sub = Carrito.subtotal();
    var unidades = items.reduce(function (s, it) { return s + it.cantidad; }, 0);
    var env = costoEnvio(entrega);

    var htmlEnvio = env === 0
      ? '<span class="envio-gratis">' + ((entrega === 'retiro' || entrega === 'gimnasio') ? 'Sin costo' : 'Gratis') + '</span>'
      : (env === null ? 'A confirmar' : Vitalica.formatearGs(env));

    /* El cupón descuenta sobre el subtotal, nunca sobre el envío: un 20% que
       se coma parte del flete sale del margen sin que nadie lo haya decidido.
       La misma regla está escrita en api/cupones.php, que es quien recalcula
       al guardar el pedido. */
    var desc = descuentoCupon(sub);

    // El total solo se muestra si se puede calcular de verdad.
    var total = (sub != null && env != null) ? sub - desc + env : null;

    /* UN CUPON QUE NO DESCUENTA NO MUESTRA UN MONTO  ·  25/11/2026
       Durante el Black Friday, un pedido que es todo promocion no recibe el
       10% encima: el renglon decia "Cupón GTCMAR 10% − Gs. 0", que parece un
       error del sitio. El cupon igual se aplico y sigue sirviendo --registra
       el gimnasio y habilita la entrega ahi-- asi que no se esconde: se dice
       lo que es. El porque ya se lo explico el cartel de arriba del cupon. */
    /* SOBRE QUE SE CALCULO EL CUPON  ·  25/11/2026
       -------------------------------------------------------------------
       "Cupón GTCMAR 10% − Gs. 4.000" al lado de un subtotal de 287.500 no
       cierra, y el que lo lee se queda pensando que el sitio se equivocó.
       Los 4.000 son el 10% de los 40.000 que NO están en promoción. Hay que
       decirlo en el renglón, no dejarlo deducir.

       Solo se aclara cuando hace falta: si no hay promoción de por medio, la
       base es el subtotal entero y el renglón queda como siempre. */
    /* Quedo sin uso al cambiar la regla --durante la promocion el cupon no
       descuenta, asi que nunca hay "una parte"-- pero se deja calculado: si
       alguna vez vuelve una promocion parcial, el renglon ya sabe decirlo. */
    var baseCup = (Carrito.baseDelCupon && sub != null) ? Carrito.baseDelCupon() : null;
    var soloParte = (baseCup != null && sub != null && baseCup > 0 && baseCup < sub);

    var lineaCupon = !cuponPuesto
      ? ''
      : (desc > 0
          ? '<div class="resumen-linea resumen-linea--cupon"><span>Cupón ' + escapar(cuponPuesto.codigo) +
            ' <small class="texto-apagado">' + escapar(cuponPuesto.etiqueta) +
            (soloParte ? ' sobre ' + fmt(baseCup) : '') + '</small></span>' +
            '<span>− ' + fmt(desc) + '</span></div>'
          : '<div class="resumen-linea resumen-linea--cupon"><span>Cupón ' + escapar(cuponPuesto.codigo) +
            '</span><span class="texto-apagado">aplicado</span></div>');

    return lineas +
      '<div class="resumen-linea resumen-linea--sep"><span>Unidades</span><span>' + unidades + '</span></div>' +
      '<div class="resumen-linea"><span>Subtotal</span><span>' + fmt(sub) + '</span></div>' +
      /* El mismo renglon que en el carrito: si una pantalla dice que se
         ahorran 97.500 y la siguiente no lo menciona, la primera parece un
         error. Ver assets/js/pages/carrito.js. */
      (function (a) {
        return a > 0
          ? '<div class="resumen-linea resumen-linea--ahorro"><span>Ahorro Black Friday</span>' +
            '<span>&minus;' + Vitalica.formatearGs(a) + '</span></div>'
          : '';
      })(Carrito.ahorroPromo ? Carrito.ahorroPromo() : 0) +
      lineaCupon +
      '<div class="resumen-linea resumen-linea--envio"><span>Envío</span><span>' + htmlEnvio + '</span></div>' +
      '<div class="resumen-total"><span>Total</span><span>' + fmt(total) + '</span></div>';
  }

  /* ---- El cupón ------------------------------------------------------------
     cuponPuesto es null mientras no haya ninguno aplicado. Guarda lo que
     contestó el servidor —código, etiqueta y descuento— y NO se recalcula en
     el navegador: si el carrito cambia después de aplicarlo, se vuelve a
     preguntar, porque el descuento depende del subtotal.
     -------------------------------------------------------------------------- */
  var cuponPuesto = null;

  /* ¿YA DECIDIO SEGUIR SIN CUPON?  ·  25/11/2026
     ----------------------------------------------------------------------
     Se prende cuando la persona aprieta "Seguir sin cupón" en el aviso de
     abajo. Dura lo que dura este checkout y viaja con el pedido, para que
     quede registrado que se le ofreció y dijo que no. Sin eso, un pedido de
     gimnasio sin cupón es indistinguible de uno donde nadie preguntó. */
  var sigueSinCupon = false;

  /* EL CUPON DE GIMNASIO CAMBIA LAS OPCIONES DE ENTREGA  ·  21/10/2026
     --------------------------------------------------------------------
     Un cupon de convenio (GTCMAR, BIGGCEN...) no es un descuento mas: en Odoo
     viene con su propio juego de entregas --x_studio_entrega_cupon-- y cada
     una define el delivery. Mientras hay uno puesto, el sitio ofrece ESAS tres
     y no las de siempre:

       gimnasio  -> lo dejamos en el gimnasio, sin costo
       salon     -> retiro en Casa Central, sin costo
       domicilio -> a la direccion, con el PaP (Gs. 30.000)

     "Interior del pais" desaparece a proposito: los catorce gimnasios estan en
     Gran Asuncion, y un cupon de gimnasio con envio a Encarnacion es una
     combinacion que Odoo no sabe armar.

     Las tres y sus costos los manda api/cupon.php; aca no hay numeros
     escritos. */
  var cuponGym = null;        // { gimnasio, entregas: [...] }
  var entregaAntesDelGym = ''; // para devolver la eleccion al quitar el cupon
  /* La referencia a sacar(), que vive adentro del closure del cupon. La usa el
     gancho del autollenado de RUC. Ver alReconocer, mas abajo. */
  var sacarCupon = null;
  /* Igual que sacarCupon: aplicar() vive adentro del closure del cupon y la
     restauracion del formulario necesita poder llamarlo. */
  var aplicarCupon = null;

  function descuentoCupon(sub) {
    if (!cuponPuesto || sub == null) return 0;
    return Math.min(cuponPuesto.descuento || 0, sub);
  }

  function escapar(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* ---- Arma el texto del pedido que se manda por WhatsApp ----
     Usamos saltos de línea reales: encodeURIComponent los convierte a %0A,
     que es como WhatsApp entiende los renglones. */
  function construirMensaje(datos) {
    var L = [];
    L.push('Hola Vitalica! Quiero hacer este pedido desde la web:');
    L.push('');
    L.push('*PEDIDO ' + numeroPedido + '*');
    items.forEach(function (it) {
      var linea = '• ' + it.cantidad + '× ' + it.producto.nombre;
      if (it.varianteTexto) linea += ' (' + it.varianteTexto + ')';
      if (it.subtotalLinea != null) linea += ' — ' + Vitalica.formatearGs(it.subtotalLinea);
      L.push(linea);
    });

    var sub = Carrito.subtotal();
    var env = costoEnvio(datos.entrega);
    L.push('');
    var desc = descuentoCupon(sub);
    if (sub != null) L.push('Subtotal: ' + Vitalica.formatearGs(sub));
    /* El cupón va en el mensaje aunque el vendedor lo vea después en el panel:
       quien atiende por WhatsApp tiene que poder explicar el número sin
       abrir otra pantalla. */
    if (cuponPuesto && desc > 0) {
      L.push('Cupón ' + cuponPuesto.codigo + ' (' + cuponPuesto.etiqueta + '): −' +
             Vitalica.formatearGs(desc));
    }
    L.push('Envío: ' + (env === null ? 'a confirmar' : (env === 0 ? 'sin costo' : Vitalica.formatearGs(env))));
    if (sub != null && env != null) L.push('*TOTAL: ' + Vitalica.formatearGs(sub - desc + env) + '*');

    L.push('');
    L.push('*MIS DATOS*');
    L.push('Nombre: ' + datos.nombre + ' ' + datos.apellido);
    L.push('Teléfono: ' + datos.telefono);
    if (datos.email) L.push('Email: ' + datos.email);
    /* Para quien factura: si no va acá, hay que preguntarlo por chat y el
       pedido se frena mientras tanto. */
    if (datos.documento) {
      L.push((datos.docTipo === 'ruc' ? 'RUC: ' : 'Cédula: ') + datos.documento);
    }

    L.push('');
    L.push('*ENTREGA*');
    L.push(datos.entregaLabel);
    if (datos.entrega === 'retiro') {
      if (datos.local) L.push('Local: ' + datos.local);
    } else if (datos.entrega === 'gimnasio') {
      /* Sin esta línea el pedido llegaba diciendo "Entregar en mi gimnasio"
         y nada más, y logística tenía que preguntar a cuál. El dato existe
         desde que la persona lo eligió: hay que escribirlo. */
      L.push('Gimnasio: ' + (datos.gimnasio || 'sin especificar'));
    } else {
      L.push('Ciudad: ' + datos.ciudad);
      L.push('Dirección: ' + datos.direccion);
      if (datos.referencia) L.push('Referencia: ' + datos.referencia);
    }

    if (datos.pagoLabel) {
      L.push('');
      L.push('*FORMA DE PAGO*');
      L.push(datos.pagoLabel);
    }

    L.push('');
    L.push('Quedo atento/a para confirmar disponibilidad y coordinar la entrega. Gracias!');
    return L.join('\n');
  }

  // ---- Render del formulario + resumen ----
  var htmlPagos = metodos.length
    ? '<div class="form-bloque" data-paso="pago">' +
        '<h2>3 · Cómo querés pagar</h2>' +
        '<p class="form-bloque__nota" data-pago-encabezado>' + textoEncabezadoPago() + '</p>' +
        '<div class="opciones">' +
          metodos.map(function (m, i) { return opcionPago(m, i === 0); }).join('') +
        '</div>' +
        '<div data-pago-nota hidden></div>' +
      '</div>'
    : '';

  /* Selector de punto de retiro. Con un solo punto no se pregunta nada:
     se muestra la dirección y listo. Ofrecer una lista de un solo elemento
     es hacerle elegir al cliente algo que no tiene alternativa. */
  var htmlLocales = '';
  if (hayRetiro) {
    var p0 = puntosRetiro[0];
    var linea = function (p) {
      return p.nombre + ' — ' + p.direccion + (p.ciudad ? ', ' + p.ciudad : '');
    };
    if (puntosRetiro.length === 1) {
      htmlLocales =
        '<div class="punto-retiro" data-selector-local hidden>' +
          '<input type="hidden" name="local" value="' + linea(p0) + '">' +
          '<p class="punto-retiro__titulo">Retirás en</p>' +
          '<p class="punto-retiro__dir"><strong>' + p0.nombre + '</strong><br>' +
            p0.direccion + (p0.ciudad ? '<br>' + p0.ciudad : '') + '</p>' +
          (p0.horario ? '<p class="punto-retiro__horario">' + p0.horario + '</p>' : '') +
        '</div>';
    } else {
      htmlLocales =
        '<div class="selector-local" data-selector-local hidden>' +
          '<label for="c-local">¿Dónde lo retirás?</label>' +
          '<select id="c-local" name="local">' +
            puntosRetiro.map(function (p) {
              return '<option value="' + linea(p) + '">' + linea(p) + '</option>';
            }).join('') +
          '</select>' +
        '</div>';
    }
  }

  cont.innerHTML =
    /* data-paso MARCA CADA BLOQUE POR NOMBRE  ·  29/10/2026
       En el telefono el orden no es el del HTML: el resumen con el total y
       el cupon sube al segundo lugar (ver styles.css, "EL ORDEN EN EL
       TELEFONO"). Ese reordenamiento lo hace el CSS con `order`, y necesita
       poder nombrar cada bloque.

       Se marcan con data-paso y no se cuentan con :nth-child a proposito: el
       bloque de pagos no siempre existe --si no hay ningun medio activo no
       se dibuja-- y contar posiciones haria que el dia que eso pase el orden
       se corra solo y en silencio. */
    '<form class="checkout" id="form-checkout" novalidate>' +
      '<div class="checkout__form">' +

        /* EL ZOCALO DE ACCESO  ·  29/10/2026
           Arranca oculto y lo enciende prellenarDesdeLaCuenta() solo si NO
           hay sesion. Al reves --mostrarlo y esconderlo-- parpadearia en
           cada carga para quien ya entro, que es justo a quien no le sirve. */
        '<div class="acceso" data-acceso hidden>' +
          '<span class="acceso__texto">¿Ya tenés cuenta?</span>' +
          '<div class="acceso__botones">' +
            '<a class="acceso__chip" href="cuenta.html?volver=checkout">' +
              '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/>' +
              '</svg>Ingresar</a>' +
            '<a class="acceso__chip" href="cuenta.html?crear=1&volver=checkout">' +
              '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>' +
              '</svg>Registrarme</a>' +
            '<div class="acceso__google" data-acceso-google></div>' +
          '</div>' +
        '</div>' +

        '<div class="form-bloque" data-paso="datos">' +
          '<h2>1 · Tus datos</h2>' +
          '<p class="form-bloque__nota">No hace falta crear una cuenta. Con estos datos te contactamos para cerrar el pedido.</p>' +
          /* CÉDULA O RUC · 13/10/2026, Y VA PRIMERO DESDE EL 29/10/2026
             ----------------------------------------------------------------
             Va fuera de la grilla porque son dos controles que forman un solo
             dato y no entran en media columna.

             OBLIGATORIO desde el 15/10/2026. Nació opcional —"quien no pide
             factura no tiene por qué dejarlo"— y eso estaba mal: toda venta
             lleva factura, así que el dato se terminaba pidiendo igual por
             WhatsApp, después, cuando la persona ya se fue. Preguntarlo acá,
             cuando está escribiendo sus datos, cuesta menos que perseguirla.

             POR QUÉ AHORA ES EL PRIMER CAMPO Y NO EL ÚLTIMO
             Desde que el formulario se autocompleta por RUC, este campo dejó
             de ser un costo: para quien ya es cliente es el campo que le
             ahorra los otros cuatro. Pero estaba AL FINAL, así que nadie
             llegaba a enterarse: se escribían nombre, apellido, teléfono y
             correo a mano, y recién después aparecía el campo que los habría
             traído solos. El orden anulaba la función.

             Ahora abre el bloque. Quien ya compró escribe su documento y ve
             llenarse el resto; quien es nuevo llena un campo más arriba y
             sigue igual que antes. */
          '<div class="campo" style="margin-bottom:var(--space-4)">' +
            '<label for="c-doc-numero">Cédula o RUC</label>' +
            '<p class="campo__ayuda campo__ayuda--arriba">Si ya nos compraste, escribilo y completamos lo de abajo.</p>' +
            /* TRES CONTROLES QUE SON UN SOLO DATO  ·  29/10/2026
               El tipo, el número y el dígito verificador en su propio
               cuadrito. Antes el dígito iba pegado al número con un guión
               que en el celular no se podía escribir, porque el teclado
               numérico no lo tiene.

               EL CAMPO QUE VIAJA ES EL OCULTO. Los tres de arriba son lo
               que la persona ve y toca; 'documento' guarda el valor
               armado --80142159-4-- y es el que leen el cupón, el pedido y
               todo lo demás. Así nada de eso se entera de que el campo se
               partió en dos. */
            '<div class="campo-doble campo-doble--doc">' +
              '<select id="c-doc-tipo" name="docTipo" aria-label="Tipo de documento" required>' +
                '<option value="">— Elegí —</option>' +
                '<option value="ci">Cédula</option>' +
                '<option value="ruc">RUC</option>' +
              '</select>' +
              '<input id="c-doc-numero" type="text" inputmode="numeric" ' +
                     'placeholder="1234567" aria-label="Número de documento" required>' +
              '<input id="c-doc-dv" type="text" inputmode="numeric" maxlength="1" ' +
                     'placeholder="DV" aria-label="Dígito verificador" ' +
                     'title="Dígito verificador" disabled>' +
            '</div>' +
            '<input id="c-documento" name="documento" type="hidden">' +
            '<span class="campo__ayuda" data-ayuda-doc>Si facturás con RUC, elegí RUC arriba.</span>' +
            /* El documento son tres controles en una fila, asi que el error va
               uno para los tres: decir "completá este campo" tres veces al lado
               de la misma fila no aclara nada. */
            '<p class="campo__error" id="e-doc" hidden></p>' +
          '</div>' +
          '<div class="campos-grid">' +
            campo('Nombre', 'nombre', 'text', true) +
            campo('Apellido', 'apellido', 'text', true) +
            campo('Teléfono (WhatsApp)', 'telefono', 'tel', true) +
            /* Obligatorio desde el 15/10/2026. Era opcional porque el pedido se
               cierra por WhatsApp y el correo no hacía falta para contactar.
               Pero sí hace falta para la factura, y además es la llave con la
               que "Tus pedidos" encuentra las compras que alguien hizo antes
               de tener cuenta: sin correo, ese pedido queda huérfano y la
               persona no lo ve nunca más. */
            campo('Email', 'email', 'email', true) +
          '</div>' +
        '</div>' +

        '<div class="form-bloque" data-paso="entrega">' +
          '<h2>2 · Entrega</h2>' +
          '<div class="opciones">' +
            opcionEntrega('gran-asuncion', 'Gran Asunción', 'Asunción y alrededores · 24–48 h hábiles', true) +
            opcionEntrega('interior', 'Interior del país', 'Envío al interior · 2–5 días hábiles', false) +
            // La opción de retiro solo existe si hay un punto de retiro propio
            // cargado en VITALICA_CONFIG.retiro.puntos.
            (hayRetiro
              ? opcionEntrega('retiro', 'Retiro en nuestro local', 'Pasás a buscarlo', false)
              : '') +
          '</div>' +
          /* El aviso de "esto no está en tu gimnasio" va acá, pegado a la
             opción que lo provoca y no abajo del todo: la decisión que hay
             que tomar es sobre la entrega. */
          '<div data-aviso-stock hidden></div>' +
          htmlLocales +
          '<div class="campos-grid" data-campos-direccion style="margin-top:var(--space-4)">' +
            campo('Ciudad / Localidad', 'ciudad', 'text', true) +
            campo('Dirección', 'direccion', 'text', true) +
          '</div>' +
          '<div data-campo-referencia>' + campo('Referencia para la entrega', 'referencia', 'text', false) + '</div>' +
        '</div>' +

        htmlPagos +

        '<div class="form-bloque" data-paso="confirmar" data-confirmar>' +
          '<h2>' + (metodos.length ? '4' : '3') + ' · Confirmá tu pedido</h2>' +
          '<div data-confirmar-cuerpo>' + bloqueConfirmar() + '</div>' +
        '</div>' +
      '</div>' +

      /* LA COLUMNA DE LA DERECHA  ·  29/10/2026
         Antes era solo el resumen. Ahora tiene dos piezas --el cupón arriba,
         el pedido abajo-- y necesitan un envoltorio para apilarse y pegarse
         juntas al hacer scroll. En el teléfono este envoltorio desaparece
         (display: contents) para que el CSS pueda intercalar sus dos piezas
         entre los pasos del formulario. */
      '<div class="checkout__lateral">' +

        /* EL CUPÓN, EN SU PROPIA SECCIÓN Y PINTADO  ·  29/10/2026
           ------------------------------------------------------------------
           Estaba adentro del resumen, debajo del total, por un motivo bueno:
           es lo único que cambia el número y conviene verlo cambiar mientras
           se escribe. Pero ahí abajo nadie lo veía. Diego pidió que llame la
           atención, y tiene razón: un cupón que no se encuentra es un
           convenio con un gimnasio que no se usa.

           Ahora es una sección aparte, ARRIBA del pedido, con el naranja de
           la marca. Sigue pegado al total --está justo encima-- así que no
           se pierde lo que se había ganado.

           Es un <div> y no un <input> suelto dentro del <form>: si fuera un
           campo más, apretar Enter para aplicar el cupón mandaría el pedido
           entero. Por eso el botón es type="button" y el campo no tiene
           name: no viaja con el formulario, lo lee el código. */
        '<div class="cupon" data-cupon>' +
          '<label for="c-cupon" class="cupon__label">¿Tenés un cupón?</label>' +
          '<p class="cupon__ayuda">Si sos de un gimnasio con convenio, escribí el código del cartel.</p>' +
          '<div class="cupon__fila">' +
            '<input id="c-cupon" type="text" autocomplete="off" spellcheck="false" ' +
                   'maxlength="32" placeholder="Código…" data-cupon-codigo>' +
            '<button type="button" class="cupon__btn" data-cupon-aplicar>Aplicar</button>' +
          '</div>' +
          '<p class="cupon__aviso" data-cupon-aviso role="status"></p>' +
        '</div>' +

      '<aside class="carrito__resumen">' +
        /* UNA SALIDA PARA CORREGIR EL PEDIDO  ·  23/10/2026
           Hasta hoy, el que se equivocaba en una cantidad acá no tenía qué
           apretar: este resumen es una foto, no se edita, y no había link
           de vuelta al carrito. La única salida era el botón de atrás del
           navegador, y eso es pedirle a alguien que adivine.

           El carrito ya sabe hacerlo --tiene +, − y Quitar-- asi que no hay
           nada que reinventar: alcanza con una puerta. Va al lado del
           título porque es donde se mira cuando algo no cuadra. */
        '<div class="resumen-encabezado">' +
          '<h2>Tu pedido</h2>' +
          '<a class="resumen-editar" href="carrito.html">Editar</a>' +
        '</div>' +
        '<div data-resumen>' + resumen('gran-asuncion') + '</div>' +

        '<p class="carrito__nota" data-resumen-nota>' + textoNotaResumen() + '</p>' +
      '</aside>' +
      '</div>' +
    '</form>';

  var form       = document.getElementById('form-checkout');

  /* InitiateCheckout  ·  19/10/2026
     Llegó al checkout con cosas en el carrito. Es el paso previo al pedido y
     lo que marketing usa para el público de "inició checkout sin comprar".
     Si rechazó las cookies, no hace nada. */
  if (window.VitalicaCookies && VitalicaCookies.evento) {
    VitalicaCookies.evento('InitiateCheckout', {
      num_items: items.reduce(function (n, it) { return n + it.cantidad; }, 0),
      value: Carrito.subtotal() || 0,
      currency: 'PYG'
    });
  }

  /* EL DOCUMENTO: TRES CONTROLES, UN SOLO DATO  ·  29/10/2026
     ------------------------------------------------------------------------
     La persona ve el tipo, el número y el dígito verificador en su propio
     cuadrito. Lo que viaja es un campo oculto llamado 'documento' con el
     valor armado --"80142159-4" o "4696950"--, que es el que leen el cupón,
     el autollenado por RUC, el pedido y todo lo demás. Nada de eso se entera
     de que el campo se partió.

     POR QUÉ SE PARTIÓ: el dígito iba pegado al número con un guión, y en el
     celular el teclado numérico no tiene guión. En un teléfono no se podía
     escribir un RUC. Partirlo lo resuelve sin obligar a nadie a cambiar de
     teclado para escribir ocho números.

     CON CÉDULA EL DÍGITO SE BLOQUEA Y SE VACÍA. Una cédula no lo lleva, y un
     cuadrito habilitado al lado es una pregunta que no tiene respuesta: el
     que escriba algo ahí va a terminar con un documento que no es el suyo. */
  (function documentoVivo() {
    var sel = form && form.querySelector('[name="docTipo"]');
    var num = form && form.querySelector('#c-doc-numero');
    var dv  = form && form.querySelector('#c-doc-dv');
    var oculto = form && form.querySelector('[name="documento"]');
    var ayu = form && form.querySelector('[data-ayuda-doc]');
    if (!sel || !num || !dv || !oculto) return;

    /* El dígito verificador del RUC paraguayo: módulo 11, pesos de 2 a 11 de
       derecha a izquierda. Verificado contra 80142159-4, 4696950-0 y
       44444401-7. No consulta nada: es una cuenta sobre el propio número. */
    function digitoVerificador(base) {
      var total = 0, k = 2;
      for (var i = base.length - 1; i >= 0; i--) {
        if (k > 11) k = 2;
        total += parseInt(base.charAt(i), 10) * k;
        k++;
      }
      var r = total % 11;
      return (r === 0 || r === 1) ? 0 : 11 - r;
    }

    /* Arma el valor que viaja y avisa al resto del formulario. El evento es
       necesario: el autollenado por RUC escucha 'input' sobre este campo. */
    function componer() {
      var n = num.value.replace(/\D/g, '');
      var antes = oculto.value;
      oculto.value = (sel.value === 'ruc' && n !== '' && dv.value !== '')
        ? n + '-' + dv.value.replace(/\D/g, '')
        : n;
      if (oculto.value !== antes) {
        oculto.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    /* El camino inverso: algo de afuera --la cuenta del cliente-- escribió el
       documento entero en el campo oculto. Se reparte en los dos cuadritos
       para que la persona vea lo mismo que se va a mandar. */
    function repartir() {
      var v = String(oculto.value || '').trim();
      var m = /^(\d{5,10})-(\d)$/.exec(v);
      if (m) {
        num.value = m[1];
        dv.value  = m[2];
        if (sel.value !== 'ruc') { sel.value = 'ruc'; }
      } else if (/^\d{5,10}$/.test(v)) {
        num.value = v;
        dv.value  = '';
      }
      ajustar();
    }

    function ajustar() {
      var ruc = sel.value === 'ruc';

      num.placeholder = ruc ? '80012345' : '1234567';
      /* Doble barra: esto es una cadena, no una expresión regular. Con una
         sola, JavaScript se come la barra y el patrón queda "d{5,10}", que
         no valida nada y deja pasar cualquier cosa. */
      num.pattern = '\\d{5,10}';
      num.title = ruc
        ? 'El número del RUC, sin el dígito verificador'
        : 'La cédula va sin puntos ni guión: 1234567';

      dv.disabled = !ruc;
      dv.required = ruc;
      if (!ruc) dv.value = '';

      if (ayu) {
        ayu.textContent = ruc
          ? 'El dígito verificador lo completamos nosotros; si no coincide con tu constancia, corregilo.'
          : 'Si facturás con RUC, elegí RUC arriba.';
      }
      componer();
    }

    /* EL DÍGITO VIENE PEGADO AL NÚMERO  ·  03/11/2026
       --------------------------------------------------------------------
       El primer cliente real que facturó por la web escribió su RUC como lo
       tiene en la constancia: 801352614, de corrido, sin guion. Acá se
       tomaron los nueve dígitos como base y se le calculó un verificador
       nuevo, así que se guardó 801352614-3 cuando el suyo es 80135261-4.

       Y rompió algo peor: en Odoo el contacto se busca por ese número, no lo
       encontró, y creó un duplicado del cliente.

       Se reconoce con dos señales, y tienen que darse las dos:

         1. Más de 8 dígitos. Verificado contra el padrón de la DNIT: los
            896.332 RUC tienen exactamente 8 dígitos de base. Ninguno nueve.
         2. Y el último dígito es el verificador válido del resto.

       La segunda sola no alcanza: una base legítima termina en su propio
       verificador una de cada once veces. Las dos juntas no se equivocan,
       porque una base de nueve dígitos no existe.

       Devuelve [base, digito] o null si no hay nada que separar. */
    function separarDigitoPegado(n) {
      if (n.length <= 8) return null;
      var base = n.slice(0, -1);
      var ult  = n.slice(-1);
      return String(digitoVerificador(base)) === ult ? [base, ult] : null;
    }

    /* Al terminar de escribir el número, si es RUC y el dígito está vacío, se
       calcula. No se pisa un dígito ya escrito: la constancia manda sobre
       nuestra cuenta, y pelearle al campo mientras alguien escribe es la
       forma más rápida de que abandone. */
    function completarDigito() {
      if (sel.value !== 'ruc') return;
      var n = num.value.replace(/\D/g, '');
      if (!/^\d{5,10}$/.test(n) || dv.value !== '') return;

      /* Si lo escribió entero, se reparte en los dos cuadritos en vez de
         calcularle un dígito a un número que ya lo tenía. */
      var partido = separarDigitoPegado(n);
      if (partido) {
        num.value = partido[0];
        dv.value  = partido[1];
        componer();
        return;
      }

      dv.value = String(digitoVerificador(n));
      componer();
    }

    /* Si alguien pega "80142159-4" en el cuadro del número --copiado de su
       constancia-- se reparte solo en vez de rebotar. */
    /* CAMBIAR EL NÚMERO BORRA EL DÍGITO  ·  29/10/2026
       Sin esto quedaba el dígito anterior: se escribía 80142159, aparecía el
       4, se corregía el número a 4696950 y el 4 se quedaba ahí, armando
       "4696950-4", que no es el documento de nadie. Lo vi en una captura de
       la prueba, no en el código.

       El dígito depende del número: si el número cambió, el dígito que había
       dejó de corresponderle, incluso si lo escribió la persona a mano. Se
       vacía y se vuelve a calcular al salir del campo. */
    num.addEventListener('input', function () {
      var m = /^(\d{5,10})-(\d)$/.exec(num.value.trim());
      if (m && sel.value === 'ruc') { num.value = m[1]; dv.value = m[2]; }
      else { dv.value = ''; }
      componer();
    });
    num.addEventListener('blur', completarDigito);
    dv.addEventListener('input', componer);
    sel.addEventListener('change', function () { ajustar(); completarDigito(); });

    /* Cuando el documento llega de afuera (la cuenta del cliente), el oculto
       cambia sin que nadie toque los cuadritos. 'change' lo dispara poner(). */
    oculto.addEventListener('change', repartir);

    repartir();
  })();

  /* SI EL RUC YA ES CLIENTE, SE COMPLETA SOLO  ·  15/10/2026
     ------------------------------------------------------------------
     Pedido de Diego: que alguien que ya le compra a Vitalica no tenga que
     volver a escribir sus datos solo porque está comprando por la web.

     Acá se completan ciudad y dirección. La razón social no tiene campo
     propio en el checkout —hay Nombre y Apellido, que son de una persona—
     así que va en el aviso: "Te reconocimos: SERPICO S.R.L.". Alcanza para
     que entienda por qué se le llenaron dos campos solos.

     Nunca pisa lo que ya escribió. Ver assets/js/ruc-autollenar.js. */
  if (window.VitalicaRuc) {
    window.VitalicaRuc.conectar({
      selTipo: form.querySelector('[name="docTipo"]'),
      inpDoc:  form.querySelector('[name="documento"]'),
      destinos: {
        nombre:    form.querySelector('[name="nombre"]'),
        apellido:  form.querySelector('[name="apellido"]'),
        ciudad:    form.querySelector('[name="ciudad"]'),
        direccion: form.querySelector('[name="direccion"]')
      },
      dondeAvisar: form.querySelector('[data-ayuda-doc]'),

      /* SI ESE RUC YA TIENE PRECIO ACORDADO, EL CUPON SE CAE  ·  21/10/2026
         ------------------------------------------------------------------
         Facundo lo probo como invitado con el RUC de Diego: el sitio decia
         "Tenes precio especial acordado con Vitalica" y abajo "Cupon
         aplicado: 10% menos". Las dos cosas juntas, sin una palabra.

         El servidor ya lo rechaza --api/cupon.php y api/pedido.php miran el
         documento-- pero eso no alcanza: el cupon ya estaba aplicado ANTES de
         que escribiera el documento, asi que nadie lo volvia a preguntar y el
         resumen seguia mostrando el descuento hasta el final.

         Entonces se saca acá, apenas el documento se reconoce, y se dice por
         que. Que el cliente se entere en el momento y no cuando el pedido ya
         salio por WhatsApp con un total que no era. */
      alReconocer: function (info) {
        /* EL PADRÓN MANDA SOBRE NUESTRA CUENTA  ·  03/11/2026
           ------------------------------------------------------------
           Si la DNIT dice cuál es el verificador de este RUC, ese es. El
           cálculo de acá queda como respaldo para los que no figuran.

           Esto cierra el caso que la cuenta sola no puede resolver: una
           cédula de siete dígitos escrita con el verificador pegado da ocho
           dígitos, indistinguible de una base legítima de ocho. El padrón
           lo desempata, y de paso devuelve el número ya normalizado. */
        if (info.dv) {
          var nDoc = form.querySelector('#c-doc-numero');
          var dDoc = form.querySelector('#c-doc-dv');
          if (nDoc && dDoc) {
            if (info.ruc && info.ruc !== nDoc.value.replace(/\D/g, '')) {
              nDoc.value = info.ruc;
            }
            if (dDoc.value !== info.dv) {
              dDoc.value = info.dv;
              dDoc.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }
        }

        if (!info.especial || !cuponPuesto) return;
        if (sacarCupon) {
          sacarCupon('Ese RUC ya tiene precios acordados con Vitalica, así que el '
                   + 'cupón no se suma. Entrá a tu cuenta y vas a ver tu precio.');
        }
      }
    });
  }

  var camposDir  = form.querySelector('[data-campos-direccion]');

  /* ------------------------------------------------------------------
     SI HAY SESION, LOS DATOS YA VIENEN CARGADOS

     Es la razon por la que alguien se toma el trabajo de tener cuenta:
     no volver a escribir su nombre y su telefono cada vez. Sin esto, la
     cuenta solo sirve para mirar pedidos viejos.

     TRES DECISIONES

     Se pregunta DESPUES de dibujar el formulario. Si esperara la
     respuesta, el checkout tardaria en aparecer para todo el mundo,
     incluida la mayoria que compra sin cuenta.

     NO se pisa lo que la persona ya escribio. Entre que se dibuja el
     formulario y que contesta el servidor pasan milisegundos, pero si
     alguien llego escribiendo rapido y le borramos lo que puso, eso es
     mucho peor que no prellenar nada.

     Y si falla, no pasa nada: el formulario esta vacio, como siempre.
     ------------------------------------------------------------------ */
  /* Donde termina el nombre y empieza el apellido. La misma regla que
     assets/js/ruc-autollenar.js: en Paraguay casi todos llevan dos
     apellidos, asi que los dos ultimos pedazos son el apellido.

         Facundo Gabriel Colman Vera -> "Facundo Gabriel" / "Colman Vera"
         Juan Perez                  -> "Juan"            / "Perez"

     De tres pedazos no se puede estar seguro y se eligen dos apellidos,
     que es lo habitual aca. Si sale mal, la persona lo corrige y su
     correccion no se vuelve a pisar. */
  function partirNombreCompleto(entero) {
    var entrada = String(entero || '').trim();

    /* Misma regla que assets/js/ruc-autollenar.js, y por el mismo motivo: si
       el nombre viene como "APELLIDO, NOMBRE" --así lo escribe el padrón de
       la DNIT y así quedaron cargados varios contactos de Odoo-- la coma dice
       exactamente dónde cortar y no hay que adivinar nada. */
    var coma = entrada.indexOf(',');
    if (coma > 0) {
      var apellido = entrada.slice(0, coma).trim();
      var nombre   = entrada.slice(coma + 1).trim();
      if (apellido !== '' && nombre !== '') return [nombre, apellido];
    }

    var p = entrada.split(/\s+/).filter(Boolean);
    if (p.length === 0) return ['', ''];
    if (p.length === 1) return [p[0], ''];
    if (p.length === 2) return [p[0], p[1]];
    return [p.slice(0, p.length - 2).join(' '), p.slice(-2).join(' ')];
  }

  var googleIdGuardado = '';

  (function prellenarDesdeLaCuenta() {
    if (typeof fetch !== 'function') return;

    fetch('api/cuenta.php?accion=yo', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        /* Se guarda para poder volver a dibujar el zocalo si la persona
           aprieta "No soy yo": en ese momento ya no hay otra consulta de
           donde sacarlo. */
        googleIdGuardado = (d && d.googleId) || '';
        if (d && d.ok && d.cliente) usarCliente(d.cliente);
        else mostrarAcceso(googleIdGuardado);
      })
      .catch(function () { /* sin PHP o sin red: el formulario queda vacio */ });

    /* LLENAR EL FORMULARIO CON LOS DATOS DE LA CUENTA.
       Esta en una funcion y no adentro del .then porque la usan DOS caminos:
       el de siempre --ya habia sesion al abrir la pagina-- y el nuevo, cuando
       alguien entra con Google desde el zocalo sin salir del checkout. */
    function usarCliente(c) {
      if (!c) return;

        /* El telefono se guarda como 595981123456. Al formulario va en el
           formato que la persona reconoce como suyo. */
        var tel = String(c.telefono || '').replace(/\D/g, '');
        if (/^5959\d{8}$/.test(tel)) {
          tel = '0' + tel.slice(3, 6) + ' ' + tel.slice(6, 9) + ' ' + tel.slice(9);
        }

        /* La cuenta guarda "Nombre y apellido" en un solo campo, porque eso
           es lo que entrega Google y lo que la gente escribe de corrido. El
           checkout los tiene separados.

           EL CORTE CAMBIO EL 29/10/2026. Antes se partia en el PRIMER
           espacio, y "Facundo Gabriel Colman Vera" quedaba como Nombre
           "Facundo" / Apellido "Gabriel Colman Vera". Gabriel es su segundo
           nombre, no parte del apellido.

           Ahora los DOS ULTIMOS pedazos son el apellido, que es como se
           arman los nombres en Paraguay: el apellido del padre y el de la
           madre. Es la misma regla que usa assets/js/ruc-autollenar.js
           cuando el nombre llega por el RUC; estaban dando resultados
           distintos para la misma persona segun por donde entrara. */
        var partido = partirNombreCompleto(c.nombre);

        poner('nombre', partido[0]);
        poner('apellido', partido[1]);
        poner('telefono', tel);
        poner('email', c.email);

        /* Ciudad y dirección, que desde el 2/10/2026 se piden al registrarse.
           Ese era el punto de pedirlas: que acá ya estén. poner() no pisa lo
           que la persona haya escrito, así que mandar un pedido a otra
           dirección sigue siendo escribirla y nada más. */
        poner('ciudad', c.ciudad);
        poner('direccion', c.direccion);

        /* Cédula o RUC, por lo mismo: se cargó una vez en la cuenta y acá ya
           está. El select se completa a mano porque poner() escribe inputs. */
        poner('documento', c.documento);
        var selDoc = form.querySelector('[name="docTipo"]');
        if (selDoc && !selDoc.value && c.docTipo) {
          selDoc.value = c.docTipo;
          selDoc.dispatchEvent(new Event('change'));
        }

        /* El gimnasio habilita una opción de entrega que no existe para
           quien no eligió ninguno. Se guarda acá para que la arme
           ofrecerEntregaEnGimnasio(). */
        if (c.gimnasio) ofrecerEntregaEnGimnasio(c.gimnasio);

        /* "NO SOY YO" CIERRA SESION ACA MISMO  ·  29/10/2026
           ------------------------------------------------------------------
           Antes era un enlace a cuenta.html. Facundo: "al darle a no soy yo
           me lleva a mis datos en vez de alguna ventana para cerrar sesion".

           Tiene razon: quien aprieta eso esta diciendo "esta no es mi cuenta,
           quiero comprar como otro". Mandarlo a SU perfil es lo contrario de
           lo que pidio, y encima lo saca del pedido.

           Ahora sale, se le borran los campos que habia traido la cuenta --y
           solo esos: lo que haya escrito queda-- y vuelve el zocalo por si
           quiere entrar con otra. Todo sin moverse del checkout. */
        var aviso = document.createElement('p');
        aviso.className = 'checkout__quien';
        aviso.innerHTML = 'Comprando como <strong>' + textoSeguro(c.nombre) + '</strong>. ';

        var salir = document.createElement('button');
        salir.type = 'button';
        salir.className = 'checkout__salir';
        salir.textContent = 'No soy yo';
        salir.addEventListener('click', function () {
          salir.disabled = true;
          fetch('api/cuenta.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ accion: 'salir' })
          })
          .then(function () {
            form.querySelectorAll('[data-vitalica-autollenado="1"]').forEach(function (e) {
              e.value = '';
              delete e.dataset.vitalicaAutollenado;
              e.dispatchEvent(new Event('input', { bubbles: true }));
            });
            /* El documento son TRES controles y el que viaja es el oculto.
               Vaciar solo el oculto no alcanza: los dos cuadros visibles
               siguen con el numero y, al recalcularse, lo vuelven a poner.
               Hay que apagar los tres. */
            var num = form.querySelector('#c-doc-numero');
            var dv  = form.querySelector('#c-doc-dv');
            if (num) { num.value = ''; num.dispatchEvent(new Event('input', { bubbles: true })); }
            if (dv) dv.value = '';
            var sel = form.querySelector('[name="docTipo"]');
            if (sel) { sel.value = ''; sel.dispatchEvent(new Event('change', { bubbles: true })); }
            if (aviso.parentNode) aviso.parentNode.removeChild(aviso);
            mostrarAcceso(googleIdGuardado);
          })
          .catch(function () { salir.disabled = false; });
        });
        aviso.appendChild(salir);
        form.insertBefore(aviso, form.firstChild);

      var zocalo = form.querySelector('[data-acceso]');
      if (zocalo) zocalo.hidden = true;
    }

    function poner(nombre, valor) {
      var campo = form.querySelector('[name="' + nombre + '"]');
      if (campo && !campo.value.trim() && valor) {
        campo.value = valor;
        /* Se marca igual que lo que llena el autollenado por RUC. Sirve para
           dos cosas: que al cambiar de documento se pueda corregir, y que al
           apretar "No soy yo" se borre esto y NO lo que escribio la persona.

           Y SE VIGILA: si la persona corrige a mano un campo que trajo la
           cuenta, deja de ser nuestro. Sin esto, alguien que cambiaba el
           telefono y despues apretaba "No soy yo" perdia su correccion
           junto con lo de la cuenta. Lo encontre probando. */
        campo.dataset.vitalicaAutollenado = '1';
        if (campo.dataset.vitalicaVigilado !== '1') {
          campo.dataset.vitalicaVigilado = '1';
          campo.addEventListener('input', function (ev) {
            if (ev.isTrusted) delete campo.dataset.vitalicaAutollenado;
          });
        }
        /* 'documento' es un campo oculto desde el 29/10/2026: lo que se ve
           son el número y el dígito verificador por separado. Sin este aviso
           la cuenta le escribiría el documento al oculto y los dos cuadritos
           quedarían vacíos, como si no hubiera pasado nada. */
        if (nombre === 'documento') {
          campo.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }
    function textoSeguro(t) {
      return String(t == null ? '' : t)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    /* EL ZOCALO DE ACCESO  ·  29/10/2026
       ----------------------------------------------------------------------
       Pedido de Facundo, al estilo del de Clasipar: un renglon chico arriba
       de "Tus datos" con Ingresar, Registrarme y entrar con Google.

       POR QUE ARRIBA Y CHICO: quien ya tiene cuenta se ahorra escribir cinco
       campos, pero quien no la tiene no tiene por que sentir que le piden
       una. Por eso es un renglon y no una tarjeta, y por eso dice "¿Ya tenés
       cuenta?" en vez de "Inicia sesion para continuar": comprar sin cuenta
       sigue siendo el camino principal.

       IR A LA CUENTA NO PIERDE EL PEDIDO. Los dos links salen del checkout,
       pero el formulario se guarda en sessionStorage desde el 21/10/2026 y
       se restaura al volver. Eso ya estaba resuelto.

       CON GOOGLE NO SE SALE DE LA PAGINA, que es mejor todavia: se entra ahi
       mismo y usarCliente() completa el formulario con los datos de la
       cuenta. Lo que la persona ya haya escrito no se pisa. */
    function mostrarAcceso(googleId) {
      var caja = form.querySelector('[data-acceso]');
      if (!caja) return;
      caja.hidden = false;

      var hueco = caja.querySelector('[data-acceso-google]');
      if (!hueco || !googleId) return;

      /* El script de Google se carga RECIEN ACA y solo si hace falta: si no
         hay sesion y Google esta configurado. No se le cuenta a Google que
         alguien abrio el checkout cuando no vamos a usar su boton. */
      function pintar() {
        try {
          window.google.accounts.id.initialize({
            client_id: googleId,
            callback: function (resp) {
              if (!resp || !resp.credential) return;
              fetch('api/cuenta.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ accion: 'google', credential: resp.credential })
              })
              .then(function (r) { return r.ok ? r.json() : null; })
              .then(function (r) {
                if (r && r.ok && r.cliente) usarCliente(r.cliente);
              })
              .catch(function () { /* queda el formulario como estaba */ });
            },
            /* Sin la ventanita que aparece sola arriba a la derecha: en medio
               de una compra, tapar el formulario es lo ultimo que queremos. */
            auto_select: false,
            cancel_on_tap_outside: true
          });
          window.google.accounts.id.renderButton(hueco, {
            theme: 'outline', size: 'medium', shape: 'pill',
            text: 'signin_with', locale: 'es'
          });
        } catch (e) { /* si Google cambia su interfaz, quedan los dos links */ }
      }

      if (window.google && window.google.accounts && window.google.accounts.id) {
        pintar();
        return;
      }
      var sc = document.createElement('script');
      sc.src = 'https://accounts.google.com/gsi/client';
      sc.async = true;
      sc.defer = true;
      sc.onload = pintar;
      document.head.appendChild(sc);
    }
  })();

  var campoRef   = form.querySelector('[data-campo-referencia]');
  var selLocal   = form.querySelector('[data-selector-local]');
  var notaPago   = form.querySelector('[data-pago-nota]');
  var contResumen= form.querySelector('[data-resumen]');

  /* ---- Aplicar y sacar el cupón -------------------------------------------
     Quién decide: el servidor. Acá no se interpreta ninguna regla —vigencia,
     mínimo, usos— porque esas reglas ya están escritas en api/cupones.php y
     una segunda copia en JavaScript es una copia que un día va a decir otra
     cosa. Se manda el código y el subtotal, y se guarda lo que conteste.
     -------------------------------------------------------------------------- */
  (function cuponVivo() {
    var caja   = form.querySelector('[data-cupon]');
    if (!caja || typeof fetch !== 'function') return;

    var input  = caja.querySelector('[data-cupon-codigo]');
    var boton  = caja.querySelector('[data-cupon-aplicar]');
    var aviso  = caja.querySelector('[data-cupon-aviso]');

    function decir(texto, bien) {
      aviso.textContent = texto || '';
      aviso.className = 'cupon__aviso' + (texto ? (bien ? ' cupon__aviso--ok' : ' cupon__aviso--mal') : '');
    }

    function repintar() {
      contResumen.innerHTML = resumen(entregaElegida());
    }

    /* LAS TRES ENTREGAS DEL CUPON, EN LUGAR DE LAS DE SIEMPRE
       --------------------------------------------------------------------
       Se reemplaza el bloque entero y no se agregan opciones al costado: con
       un cupon de gimnasio puesto, "Gran Asuncion" e "Interior" no son
       elecciones validas --Odoo no sabe armar esa combinacion-- y dejarlas a
       la vista es invitar a elegir la que va a fallar.

       Se guarda lo que estaba elegido para devolverlo si el cupon se quita. */
    function pintarEntregasGym() {
      var cont = form.querySelector('.opciones');
      if (!cont || !cuponGym) return;

      var sel = form.querySelector('[name="entrega"]:checked');
      if (sel && !entregaAntesDelGym) entregaAntesDelGym = sel.value;

      cont.innerHTML = cuponGym.entregas.map(function (e, i) {
        return opcionEntrega(e.valor, e.texto, e.detalle, i === 0);
      }).join('');

      /* SE LLAMA DIRECTO, NO SE DISPARA UN EVENTO  ·  corregido el 21/10/2026
         La primera version hacia cont.dispatchEvent(new Event('change')). No
         servia: el listener del formulario filtra por e.target.name ===
         'entrega', y el contenedor es un <div>, que no tiene name. Asi que
         alCambiarEntrega() no corria y quedaban sin actualizar los medios de
         pago y los campos de direccion.

         Se veia feo de verdad: con la entrega en el gimnasio quedaba
         habilitado "Efectivo al retirar", y en el gimnasio no hay mostrador
         --el reparto no cobra, ver data.js--. Recien se arreglaba solo si la
         persona tocaba una de las opciones a mano. */
      alCambiarEntrega();
    }

    function despintarEntregasGym() {
      var cont = form.querySelector('.opciones');
      if (!cont) return;

      var hayRetiroPropio = !!(VITALICA_CONFIG.retiro
        && VITALICA_CONFIG.retiro.puntos && VITALICA_CONFIG.retiro.puntos.length);

      cont.innerHTML =
        opcionEntrega('gran-asuncion', 'Gran Asunción',
                      'Asunción y alrededores · 24–48 h hábiles',
                      entregaAntesDelGym !== 'interior' && entregaAntesDelGym !== 'retiro') +
        opcionEntrega('interior', 'Interior del país',
                      'Envío al interior · 2–5 días hábiles',
                      entregaAntesDelGym === 'interior') +
        (hayRetiroPropio
          ? opcionEntrega('retiro', 'Retiro en nuestro local',
                          'Pasás a buscarlo',
                          entregaAntesDelGym === 'retiro')
          : '');

      entregaAntesDelGym = '';
      alCambiarEntrega();
    }

    /* 'motivo' es opcional y se agrego el 21/10/2026: cuando el cupon lo saca
       el sistema --porque el RUC que acaba de escribir ya tiene precio
       acordado-- hay que decir por que. Sin motivo se comporta igual que
       siempre, que es el caso del boton "Quitar". */
    function sacar(motivo) {
      cuponPuesto = null;
      /* Si el que se saca era de gimnasio, vuelven las entregas de siempre.
         Dejarlas seria ofrecer "En mi gimnasio, sin costo" sin el cupon que lo
         justifica: envio regalado. */
      if (cuponGym) { cuponGym = null; despintarEntregasGym(); }
      input.disabled = false;
      input.value = '';
      boton.textContent = 'Aplicar';
      decir(motivo || '', false);
      repintar();
      /* Lo mismo al quitarlo: si no, queda guardado un cupon que ya no esta y
         al volver se reaplica solo. */
      guardarFormulario();
    }

    /* Se expone para que el gancho del autollenado pueda sacarlo. sacar() vive
       adentro de este closure junto con el input y el boton; sin esta linea, el
       unico que puede quitarlo es quien aprieta "Quitar". */
    sacarCupon = sacar;
    aplicarCupon = function (codigo) { input.value = codigo; aplicar(); };

    /* Quién es, para el "uno por persona". Salen de los campos de arriba, que
       son obligatorios: cuando alguien llega al cupón normalmente ya los
       llenó. Si no, se le pide antes de consultar — es mejor pedirle la cédula
       que decirle "cupón aplicado" y desdecirse al guardar el pedido. */
    function quienEs() {
      var d = form.querySelector('[name="documento"]');
      var m = form.querySelector('[name="email"]');
      return {
        documento: d ? String(d.value || '').trim() : '',
        email:     m ? String(m.value || '').trim() : ''
      };
    }

    function aplicar() {
      var codigo = String(input.value || '').trim().toUpperCase();
      if (!codigo) { decir('Escribí un código.', false); return; }

      var sub = Carrito.subtotal();
      if (sub == null) { decir('No se puede aplicar hasta saber el precio.', false); return; }

      var yo = quienEs();
      if (!yo.documento) {
        decir('Cargá tu cédula o RUC más arriba y volvé a probar.', false);
        var campoDoc = form.querySelector('[name="documento"]');
        if (campoDoc) { campoDoc.focus(); campoDoc.scrollIntoView({ block: 'center' }); }
        return;
      }

      boton.disabled = true;
      decir('Verificando…', true);

      /* La base sobre la que corre el cupon. api/pedido.php la vuelve a
         calcular con los items de verdad --es el numero que se cobra--; esta
         es para que lo que se muestra coincida con eso. Ver
         Carrito.baseDelCupon() y cupones_base_del_cupon(). */
      var baseCupon = Carrito.baseDelCupon ? Carrito.baseDelCupon() : sub;

      fetch('api/cupon.php?codigo=' + encodeURIComponent(codigo) +
            '&subtotal=' + encodeURIComponent(String(sub)) +
            '&base=' + encodeURIComponent(String(baseCupon)) +
            '&documento=' + encodeURIComponent(yo.documento) +
            '&email=' + encodeURIComponent(yo.email), { credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          boton.disabled = false;
          if (!d || !d.ok) {
            cuponPuesto = null;
            decir((d && d.mensaje) || 'Ese código no se pudo aplicar.', false);
            repintar();
            return;
          }
          cuponPuesto = { codigo: d.codigo, etiqueta: d.etiqueta, descuento: d.descuento };

          /* Si es de convenio, cambian las opciones de entrega. Va antes de
             repintar() para que el resumen ya calcule con el costo nuevo. */
          if (d.gym && Array.isArray(d.entregas) && d.entregas.length) {
            cuponGym = { gimnasio: d.gimnasio || '', entregas: d.entregas };
            pintarEntregasGym();
          } else if (cuponGym) {
            cuponGym = null;
            despintarEntregasGym();
          }

          input.value = d.codigo;
          input.disabled = true;
          boton.textContent = 'Quitar';
          /* QUE DECIRLE CUANDO HAY BLACK FRIDAY  ·  25/11/2026
             -------------------------------------------------------------
             Durante la promocion el cupon sigue sirviendo --registra de que
             gimnasio es el socio y le habilita la entrega en el gimnasio--
             pero no descuenta sobre lo que ya tiene el 25% adentro. Si el
             cartel dijera "10% menos" y el total no bajara, el cliente
             pensaria que el sitio esta roto.

             Tres casos y tres frases:
               nada afuera de la promo  -> el cupon no descuenta, se explica
               una parte afuera         -> descuenta solo sobre esa parte
               sin promo                -> lo de siempre */
          var hayPromo = Datos.promoDePreciosVigente && Datos.promoDePreciosVigente();

          decir(
            hayPromo
              ? 'Black Friday: tu cupón ' + d.codigo + ' registra tu gimnasio y te habilita ' +
                'la entrega ahí con envío gratis. Durante la promoción no suma descuento.'
              : (cuponGym
                  ? 'Cupón de ' + cuponGym.gimnasio + ': ' + d.etiqueta + ' en productos. Elegí dónde lo recibís.'
                  : 'Cupón aplicado: ' + d.etiqueta + ' menos.'),
            true);
          repintar();
          /* Y SE GUARDA  ·  21/10/2026
             guardarFormulario() se dispara con 'input' y 'change', y aplicar un
             cupon es un CLIC: no pasaba por ninguno de los dos, asi que el
             codigo nunca quedaba guardado y al volver de la cuenta el cupon no
             reaparecia. Lo encontro la prueba de ida y vuelta. */
          guardarFormulario();
        })
        .catch(function () {
          boton.disabled = false;
          decir('No se pudo verificar. Probá de nuevo o escribinos.', false);
        });
    }

    boton.addEventListener('click', function () {
      if (cuponPuesto) sacar(); else aplicar();
    });

    /* Enter dentro del campo aplica el cupón, no manda el pedido. */
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (!cuponPuesto) aplicar(); }
    });

    /* Si cambia el documento DESPUÉS de aplicar el cupón, hay que preguntar de
       nuevo: el "uno por persona" se resuelve contra ese número, y quien lo
       corrige puede pasar a ser alguien que ya lo usó. Sin esto, cambiar la
       cédula después de aplicar sería la forma de saltarse el límite. */
    var campoDoc = form.querySelector('[name="documento"]');
    if (campoDoc) {
      campoDoc.addEventListener('change', function () {
        if (!cuponPuesto) return;
        var codigo = cuponPuesto.codigo;
        sacar();
        input.value = codigo;
        aplicar();
      });
    }
  })();


  function entregaElegida() {
    var sel = form.querySelector('input[name="entrega"]:checked');
    return sel ? sel.value : 'gran-asuncion';
  }
  function pagoElegido() {
    var sel = form.querySelector('input[name="pago"]:checked');
    return sel ? sel.value : null;
  }

  /* ---- Al cambiar la entrega cambian: dirección, local, resumen y pagos ---- */
  /* LAS TRES ENTREGAS DEL CUPON, TRADUCIDAS A LAS DEL SITIO  ·  21/10/2026
     --------------------------------------------------------------------
     Para los medios de pago y para los campos de direccion, lo unico que
     importa de una entrega es si la persona va a estar parada frente a un
     mostrador de Vitalica o no. Las tres del cupon se contestan asi:

       gimnasio  -> es una entrega en otro lado. No hay mostrador: el reparto
                    no cobra (ver data.js), asi que solo transferencia.
       salon     -> es un retiro en Casa Central. Mostrador: vale efectivo y
                    tarjeta.
       domicilio -> entrega a domicilio, igual que Gran Asuncion.

     Se traduce en vez de agregar 'gimnasio', 'salon' y 'domicilio' a la lista
     'entregas' de cada medio de pago en data.js. Si se agregaran ahi, cada
     medio nuevo tendria que acordarse de las seis, y el dia que alguien se
     olvide de una el checkout se queda sin formas de pago sin que nadie
     entienda por que.

     ESTO ARREGLA ADEMAS UN ERROR QUE YA EXISTIA: 'gimnasio' es una entrega
     posible desde que la cuenta puede tener un gimnasio cargado, y ningun
     medio de pago la declaraba. Con la lista de gimnasios vacia nunca se vio,
     pero el dia que se cargara, quien eligiera esa entrega se quedaba sin
     poder pagar de ninguna forma. */
  /* LO QUE SE ESCRIBIO NO SE PIERDE AL IR A LA CUENTA  ·  21/10/2026
     --------------------------------------------------------------------
     Lo encontro Facundo: "entro como invitado y hago un pedido y si al final
     quiero iniciar sesion o crearme mi cuenta se pierde el pedido donde
     quede".

     El carrito nunca se perdia --vive en localStorage-- pero el formulario si:
     nombre, telefono, correo, documento, ciudad, direccion, la referencia, que
     envio eligio, como paga y el cupon aplicado. Todo eso vivia solo en la
     pantalla, y el icono de cuenta lleva a cuenta.html, que es OTRA pagina: al
     salir del checkout el formulario se destruye y al volver se dibuja vacio.

     Se guarda en sessionStorage y no en localStorage a proposito. Es un
     formulario a medio llenar, no algo que haya que recordar por dias: muere
     cuando se cierra la pestaña, que es exactamente lo que uno espera. Y son
     datos personales --telefono, documento, direccion-- asi que cuanto menos
     duren, mejor.

     Se borra al enviar el pedido, junto con el carrito. */
  var CLAVE_FORM = 'vitalica_checkout';

  function guardarFormulario() {
    if (!form) return;
    try {
      var d = {};
      form.querySelectorAll('input[name], select[name], textarea[name]').forEach(function (e) {
        if (e.type === 'radio') { if (e.checked) d[e.name] = e.value; }
        else if (e.type === 'checkbox') { d[e.name] = e.checked ? 1 : 0; }
        /* Los ocultos no se guardan, con dos excepciones que SI son datos
           que la persona eligió: el local de retiro y el documento.

           'documento' pasó a ser oculto el 29/10/2026, cuando el campo se
           partió en número y dígito verificador. Y al quedar afuera de esta
           línea, dejó de guardarse: al volver a la pestaña el nombre seguía
           ahí --ese sí se guardaba-- pero el documento aparecía vacío. Eso
           es justo lo que Facundo veía en el celular, y lo que hacía que
           borrar el campo no limpiara nada: ya estaba vacío. */
        else if (e.type !== 'hidden' || e.name === 'local' || e.name === 'documento') { d[e.name] = e.value; }
      });
      /* El cupon se guarda por su CODIGO, no el descuento: al volver se vuelve
         a preguntar al servidor. Si entre medio vencio o alguien lo apago, no
         queremos revivir un descuento que ya no corresponde. */
      d.__cupon = cuponPuesto ? cuponPuesto.codigo : '';

      /* QUE CAMPOS LLENO EL SISTEMA, NO LA PERSONA  ·  29/10/2026
         ------------------------------------------------------------------
         Sin esto, lo guardado volvia indistinguible de lo tecleado y el
         autollenado --que tiene prohibido pisar lo que escribio la persona--
         no podia corregirlo ni borrarlo nunca mas.

         Asi se veia: en el celular, con la pestania abierta de ayer, Facundo
         borraba el RUC y su apellido seguia ahi. No venia de la busqueda:
         venia de la memoria del navegador, restaurado como si lo hubiera
         escrito el.

         assets/js/ruc-autollenar.js marca cada campo que llena. Acá se
         guardan esos nombres para volver a marcarlos al restaurar. */
      var auto = [];
      form.querySelectorAll('[data-vitalica-autollenado="1"]').forEach(function (e) {
        if (e.name) auto.push(e.name);
      });
      d.__auto = auto;
      sessionStorage.setItem(CLAVE_FORM, JSON.stringify(d));
    } catch (e) { /* sin sessionStorage el checkout sigue andando igual */ }
  }

  function olvidarFormulario() {
    try { sessionStorage.removeItem(CLAVE_FORM); } catch (e) {}
  }

  function restaurarFormulario() {
    if (!form) return;
    var d = null;
    try { d = JSON.parse(sessionStorage.getItem(CLAVE_FORM) || 'null'); }
    catch (e) { d = null; }
    if (!d) return;

    /* LO GUARDADO POR UNA VERSIÓN VIEJA SE TIRA  ·  29/10/2026
       ------------------------------------------------------------------
       Hasta la 192 no se guardaba __auto, que es lo que dice qué campos
       llenó el sistema. Sin esa lista, lo restaurado vuelve pareciendo
       escrito a mano y queda intocable para siempre.

       En la práctica: alguien con la pestaña abierta de antes del cambio
       sigue viendo "Facundo" / "Gabriel Colman Vera" --el corte viejo del
       nombre-- y nada lo corrige, porque corregirlo sería pisar lo que
       parece haber escrito la persona. Le pasó a Facundo en su
       computadora, y le va a pasar a cualquier cliente con una pestaña de
       ayer.

       No se tira TODO: se tiran solo los cuatro campos que el autollenado
       deduce del documento. Lo demás --el documento, el teléfono, el
       correo, la entrega-- lo escribió la persona y se conserva. Y como el
       documento sobrevive, el autollenado vuelve a correr al abrir la
       página y los rehace bien, con el corte de nombre corregido. La
       persona no pierde nada y no tiene que cerrar ninguna pestaña. */
    if (!d.__auto) {
      ['nombre', 'apellido', 'ciudad', 'direccion'].forEach(function (k) { delete d[k]; });
      d.__auto = [];
    }

    Object.keys(d).forEach(function (k) {
      if (k.slice(0, 2) === '__') return;
      var campos = form.querySelectorAll('[name="' + k + '"]');
      if (!campos.length) return;

      if (campos[0].type === 'radio') {
        for (var i = 0; i < campos.length; i++) {
          /* Una opcion que quedo apagada no se vuelve a elegir: puede haber
             cambiado la entrega y ese medio de pago ya no aplicar. */
          if (campos[i].value === d[k] && !campos[i].disabled) campos[i].checked = true;
        }
      } else if (campos[0].type === 'checkbox') {
        campos[0].checked = !!d[k];
      } else {
        campos[0].value = d[k];
      }
    });

    /* Se vuelven a marcar los que habia llenado el sistema. Sin esto, al
       restaurar pasarian por escritos a mano y quedarian intocables. */
    (d.__auto || []).forEach(function (nombre) {
      var e = form.querySelector('[name="' + nombre + '"]');
      if (e) e.dataset.vitalicaAutollenado = '1';
    });

    /* El documento vive en un campo oculto; los dos cuadros que se ven son
       otros. Este aviso es el que los vuelve a llenar --lo escucha
       documentoVivo()-- y sin él la persona vería su nombre restaurado
       arriba de un documento en blanco. */
    var docOculto = form.querySelector('[name="documento"]');
    if (docOculto && docOculto.value) {
      docOculto.dispatchEvent(new Event('change', { bubbles: true }));
      /* Y este otro despierta al autollenado por RUC, que escucha 'input'.
         Hace falta porque el autollenado se engancha ANTES de que esto
         corra: cuando él miró, el documento todavía estaba vacío. Sin este
         aviso, una sesión restaurada a la que le faltan el nombre y el
         apellido --las guardadas por una versión vieja, ver arriba-- se
         quedaría con esos campos en blanco teniendo el documento cargado. */
      docOculto.dispatchEvent(new Event('input', { bubbles: true }));
    }

    /* Que el resto de la pantalla se entere: los campos de direccion, los
       medios de pago y el resumen dependen de la entrega elegida. */
    alCambiarEntrega();

    /* Y el cupon, que necesita una vuelta al servidor. Va al final para que ya
       esten el documento y el correo, que el servidor usa para decidir. */
    if (d.__cupon && aplicarCupon) aplicarCupon(d.__cupon);
  }

  function entregaEquivalente(entrega) {
    if (entrega === 'salon')     return 'retiro';
    if (entrega === 'domicilio') return 'gran-asuncion';
    if (entrega === 'gimnasio')  return 'gran-asuncion';
    return entrega;
  }

  function alCambiarEntrega() {
    var entrega = entregaElegida();
    /* 'salon' es el retiro en Casa Central del flujo de cupones: es un retiro
       igual, aunque se llame distinto. Sin esto le pediriamos la direccion a
       alguien que va a pasar a buscarlo. */
    var esRetiro = entrega === 'retiro' || entrega === 'salon';
    /* Entregar en el gimnasio tampoco necesita la dirección de casa: el
       destino es el gimnasio, que ya sabemos cuál es. Pedirla igual sería
       pedir un dato que no vamos a usar. */
    var sinDireccion = esRetiro || entrega === 'gimnasio';

    camposDir.hidden = sinDireccion;
    campoRef.hidden = sinDireccion;
    /* El selector de local propio solo en el retiro del SITIO. En 'salon' el
       lugar ya esta decidido --Casa Central, lo pone Odoo-- y ofrecerle elegir
       entre los puntos de retiro seria dejarlo elegir algo que no manda. */
    if (selLocal) selLocal.hidden = (entrega !== 'retiro');

    // Los campos ocultos no pueden seguir siendo obligatorios (bloquearían el submit)
    ['ciudad', 'direccion'].forEach(function (n) {
      var input = form.querySelector('[name="' + n + '"]');
      if (input) input.required = !sinDireccion;
    });

    contResumen.innerHTML = resumen(entrega);
    actualizarPagos(entrega);
    /* Cambió la entrega: si ahora es el gimnasio hay que preguntar qué hay
       ahí, y si dejó de serlo hay que borrar el aviso anterior. */
    revisarStockGimnasio();
    /* actualizarPagos puede haber cambiado cual medio queda elegido --si el
       que estaba se apago-- y de eso depende si el ultimo paso dice "se abre
       WhatsApp" o "confirmar mi pedido". */
    repintarConfirmar();
  }


  /* ========================================================================
     ¿ESTÁ EN EL GIMNASIO?  ·  28/11/2026
     ------------------------------------------------------------------------
     El 27/11 dos pedidos se llevaron las mismas 2 unidades de Flex Xplode
     Grapefruit de CG Performance con cuatro minutos de diferencia. El
     segundo cliente se enteró parado frente al stand.

     Esto es la parte que AVISA. No decide nada: lo que vale es la misma
     cuenta corriendo dentro de api/pedido.php, que además aparta las
     unidades con el archivo trabado. Acá se pregunta para poder mostrarlo
     mientras todavía se puede hacer algo.

     CUÁNDO SE PREGUNTA. Al elegir "entrega en el gimnasio", al cambiar de
     gimnasio, al cambiar un sabor desde el propio aviso, y otra vez al
     apretar confirmar. El carrito no se puede editar en esta pantalla, así
     que no hay más momentos.

     SI NO SE SABE, NO SE AVISA. Sin respuesta, con el archivo viejo o con un
     gimnasio que no figura, 'sabe' viene en false y acá no se muestra nada ni
     se traba el botón. El servidor lo vuelve a mirar y, si tampoco puede,
     el pedido entra marcado para revisar. Perder una venta porque no se pudo
     leer un archivo sería peor que el problema que esto arregla.
     ======================================================================== */
  var stockGim     = null;    // última respuesta de api/stock-gimnasio.php
  var stockEsperar = false;   // el cliente eligió esperar la reposición
  var stockPedido  = 0;       // para descartar respuestas que llegan tarde

  function gimnasioParaStock() {
    if (entregaElegida() !== 'gimnasio') return '';
    return (cuponGym && cuponGym.gimnasio) ? cuponGym.gimnasio : (miGimnasio || '');
  }

  /* Hay algo sin resolver: falta stock y el cliente todavía no eligió qué
     hacer. Mientras sea true, el botón de confirmar no manda el pedido. */
  function stockBloquea() {
    return !!(stockGim && stockGim.sabe && stockGim.faltan &&
              stockGim.faltan.length && !stockEsperar);
  }

  function revisarStockGimnasio(luego) {
    var gim  = gimnasioParaStock();
    var cont = form.querySelector('[data-aviso-stock]');

    if (!gim) {
      stockGim = null; stockEsperar = false;
      if (cont) { cont.hidden = true; cont.textContent = ''; }
      if (luego) luego();
      return;
    }

    /* Cada pedido lleva número. Si el cliente cambia de entrega dos veces
       seguidas, la respuesta de la primera puede llegar después de la
       segunda y pintaría el aviso equivocado. */
    var mio = ++stockPedido;

    fetch('api/stock-gimnasio.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gimnasio: gim,
        items: items.map(function (it) {
          /* El nombre lleva el sabor. Sin el, el aviso dice "no queda Whey
             Protein Complex" cuando lo que no queda es el Doble Chocolate y
             al lado se le esta ofreciendo la Vainilla: dos renglones que se
             contradicen. */
          return {
            codigo:   it.variante || '',
            nombre:   (it.producto ? it.producto.nombre : '') +
                      (it.varianteTexto ? ' ' + it.varianteTexto : ''),
            cantidad: it.cantidad
          };
        })
      })
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (mio !== stockPedido) return;
        stockGim = (d && d.ok) ? d : null;
        /* Si ya no falta nada --cambió el sabor, o entró la reposición-- la
           elección anterior no tiene sentido y se olvida. */
        if (!stockGim || !stockGim.faltan || !stockGim.faltan.length) stockEsperar = false;
        pintarAvisoStock();
        if (luego) luego();
      })
      .catch(function () {
        if (mio !== stockPedido) return;
        stockGim = null;
        pintarAvisoStock();
        if (luego) luego();
      });
  }

  /* Los otros sabores DEL MISMO PRODUCTO que sí están en ese gimnasio y
     alcanzan para lo que pidió.

     No hace falta el campo x_familia de Odoo: el sitio ya agrupa los sabores
     como variantes de un producto, y el stock viaja por código de barras, que
     es la misma llave. El caso real --Grapefruit a Naranja-- es exactamente
     esto. */
  function alternativasPara(codigo, cantidad) {
    var stock = (stockGim && stockGim.stock) || {};
    /* String() en los dos lados: un codigo de barras es todo digitos y
       cualquier descuido del otro lado lo convierte en numero. Comparar con
       === contra un numero no falla, no avisa y simplemente no ofrece nunca
       otro sabor. */
    var cod = String(codigo);
    var it = null;
    for (var i = 0; i < items.length; i++) {
      if (String(items[i].variante) === cod) { it = items[i]; break; }
    }
    if (!it || !it.producto) return [];

    return (Datos.variantes(it.producto.id) || []).filter(function (v) {
      return v && v.codigo && String(v.codigo) !== cod &&
             (Number(stock[v.codigo]) || 0) >= cantidad;
    });
  }

  function cambiarSabor(codigoViejo, codigoNuevo) {
    var it = null;
    for (var i = 0; i < items.length; i++) {
      if (String(items[i].variante) === String(codigoViejo)) { it = items[i]; break; }
    }
    if (!it || !it.producto) return;

    Carrito.quitar(it.producto.id, it.variante);
    Carrito.agregar(it.producto.id, it.cantidad, codigoNuevo);

    /* 'items' se lee una sola vez al abrir el checkout, así que hay que
       volver a leerlo: el resumen, el total y el propio control de stock se
       arman con él. El precio puede cambiar con el sabor. */
    items = Carrito.itemsDetallados();
    contResumen.innerHTML = resumen(entregaElegida());
    revisarStockGimnasio();
  }

  function pintarAvisoStock() {
    var cont = form.querySelector('[data-aviso-stock]');
    if (!cont) return;

    cont.textContent = '';
    var faltan = (stockGim && stockGim.sabe && stockGim.faltan) ? stockGim.faltan : [];
    if (!faltan.length) { cont.hidden = true; repintarConfirmar(); return; }

    cont.hidden = false;
    cont.className = 'sinstock';
    cont.setAttribute('role', 'alert');

    /* Con nodos y no con innerHTML: el nombre del gimnasio y el del producto
       vienen de Odoo, y eso no se pega como HTML. */
    var gim = stockGim.gimnasio || 'tu gimnasio';

    var h = document.createElement('p');
    h.className = 'sinstock__t';
    h.textContent = (faltan.length === 1)
      ? ('En ' + gim + ' no queda ' + (faltan[0].nombre || 'uno de los productos'))
      : ('En ' + gim + ' faltan ' + faltan.length + ' de los productos que pediste');
    cont.appendChild(h);

    faltan.forEach(function (f) {
      var p = document.createElement('p');
      p.className = 'sinstock__p';
      p.textContent = (f.nombre || f.codigo) + ': pediste ' + f.pedidas +
                      (f.libres > 0 ? (' y queda ' + f.libres) : ' y no queda ninguno');
      cont.appendChild(p);

      var alt = alternativasPara(f.codigo, f.pedidas);
      if (!alt.length) return;

      var p2 = document.createElement('p');
      p2.className = 'sinstock__p';
      p2.textContent = 'Para retirar hoy en ' + gim + ':';
      cont.appendChild(p2);

      alt.slice(0, 4).forEach(function (v) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'sinstock__btn';
        b.textContent = Datos.etiquetaVariante(v) || v.codigo;
        b.addEventListener('click', function () { cambiarSabor(f.codigo, v.codigo); });
        cont.appendChild(b);
      });
    });

    var pie = document.createElement('div');
    pie.className = 'sinstock__pie';

    var bEsperar = document.createElement('button');
    bEsperar.type = 'button';
    bEsperar.className = 'sinstock__btn';
    bEsperar.textContent = 'Esperar la próxima reposición';
    bEsperar.disabled = stockEsperar;
    bEsperar.addEventListener('click', function () {
      stockEsperar = true;
      pintarAvisoStock();
    });
    pie.appendChild(bEsperar);

    var bOtra = document.createElement('button');
    bOtra.type = 'button';
    bOtra.className = 'sinstock__btn';
    bOtra.textContent = 'Cambiar la forma de entrega';
    bOtra.addEventListener('click', function () {
      var otra = form.querySelector('input[name="entrega"]:not([value="gimnasio"])');
      if (otra) {
        otra.checked = true;
        alCambiarEntrega();
        otra.focus();
      }
      var bloque = form.querySelector('[data-paso="entrega"]');
      if (bloque) bloque.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    pie.appendChild(bOtra);
    cont.appendChild(pie);

    if (stockEsperar) {
      /* Se dice lo que de verdad va a pasar y nada más. "Te avisamos" sería
         una promesa que nadie se comprometió a cumplir, igual que el aviso
         del cupón: el pedido queda anotado y lo retira cuando llegue. */
      var ok = document.createElement('p');
      ok.className = 'sinstock__ok';
      ok.textContent = 'Queda anotado: lo pagás ahora y lo retirás en ' + gim +
                       ' cuando entre la próxima reposición.';
      cont.appendChild(ok);
    }

    repintarConfirmar();
  }

  /* ---- Habilita solo los medios de pago que aplican a la entrega elegida.
     Pagar con tarjeta o en efectivo en el mostrador no aplica si el pedido
     se envía a domicilio.

     Los que no corresponden se apagan y se explica por qué, en vez de
     desaparecer: si una opción se esfuma, el cliente se pregunta si la vio
     mal o si el sitio está roto.

     La regla NO está escrita acá: cada medio declara sus entregas en
     data.js. Agregar una billetera nueva no obliga a tocar este archivo. */
  function actualizarPagos(entrega) {
    if (!metodos.length) return;

    metodos.forEach(function (m) {
      var opcion = form.querySelector('[data-pago-opcion="' + m.id + '"]');
      if (!opcion) return;
      var aplica = !m.entregas || m.entregas.indexOf(entregaEquivalente(entrega)) !== -1;
      var radio = opcion.querySelector('input');
      radio.disabled = !aplica;
      opcion.classList.toggle('opcion--apagada', !aplica);
      opcion.title = aplica ? '' : 'No disponible con esta forma de entrega';

      /* Y EL MOTIVO EN PANTALLA, NO EN EL TOOLTIP  ·  21/10/2026
         --------------------------------------------------------------
         El motivo vivia solo en opcion.title. Facundo vio los dos medios
         tachados y pregunto "porque me bloquea todo esto?". Si a quien lo
         construyo le pasa, a un cliente le pasa igual: tachado y gris, con el
         mismo subrayado que usamos para los precios viejos, parece un error.

         Y en el celular no hay hover: el tooltip no existe. Es el mismo
         arreglo que se hizo con las presentaciones tachadas de la ficha.

         El texto sale de los datos y no esta escrito aca: si el medio solo
         sirve para el retiro, se dice eso; si sirve para varias entregas y
         ninguna es la elegida, se dice lo generico. El dia que alguien agregue
         una billetera con otras entregas, el aviso se acomoda solo. */
      var motivo = opcion.querySelector('.opcion__motivo');
      if (!aplica) {
        var texto = (m.entregas && m.entregas.length === 1 && m.entregas[0] === 'retiro')
          ? 'Solo si pasás a buscarlo'
          : 'No va con el envío que elegiste';
        if (!motivo) {
          motivo = document.createElement('span');
          motivo.className = 'opcion__motivo';
          var cont = opcion.querySelector('.opcion__texto');
          if (cont) cont.appendChild(motivo);
        }
        motivo.textContent = texto;
      } else if (motivo) {
        motivo.remove();
      }

      if (!aplica && radio.checked) radio.checked = false;
    });

    // Si la selección quedó vacía, elegimos el primer medio que sí aplique.
    if (!form.querySelector('input[name="pago"]:checked')) {
      var primero = form.querySelector('input[name="pago"]:not(:disabled)');
      if (primero) primero.checked = true;
    }
    mostrarNotaPago();
  }

  function mostrarNotaPago() {
    if (!notaPago) return;
    var id = pagoElegido();
    var m = metodos.filter(function (x) { return x.id === id; })[0];
    var texto = m && m.instrucciones ? m.instrucciones : '';

    // Sin instrucciones cargadas decimos la verdad: se mandan por WhatsApp.
    if (m && m.id === 'transferencia' && !texto) {
      texto = 'Te enviamos los datos de la cuenta por WhatsApp al confirmar el pedido.';
    }
    if (!texto) { notaPago.hidden = true; notaPago.innerHTML = ''; return; }
    notaPago.hidden = false;
    notaPago.className = 'opcion__nota';
    notaPago.innerHTML = texto;
  }

  /* El escuchador va en el FORMULARIO, no en cada radio.
     --------------------------------------------------------------------
     Estaba atado a cada input, uno por uno, al dibujar la página. Eso
     funcionaba mientras las opciones fueran siempre las mismas tres. Desde
     que "Entregar en mi gimnasio" se agrega después —cuando contesta la
     consulta de la cuenta—, esa opción nacía sin escuchador: se podía
     elegir y no pasaba nada. El envío seguía cobrándose y seguía pidiendo
     la dirección.

     Delegado en el formulario, cualquier opción que se agregue más tarde
     funciona sola. */
  form.addEventListener('change', function (e) {
    if (e.target && e.target.name === 'entrega') alCambiarEntrega();
  });
  form.querySelectorAll('input[name="pago"]').forEach(function (r) {
    r.addEventListener('change', function () {
      mostrarNotaPago();
      /* El ultimo paso cambia con la forma de pago: con transferencia dice
         "se abre WhatsApp", pagando en el mostrador dice "confirmar mi
         pedido". Si no se repintara, alguien que arranca en transferencia y
         cambia a efectivo seguiria viendo el boton verde de WhatsApp. */
      repintarConfirmar();
    });
  });

  /* Las opciones de pago se rehacen cuando cambia la entrega --no todos los
     medios valen para todas-- y eso puede cambiar cual queda elegido. Por eso
     tambien se repinta ahi. */
  function repintarConfirmar() {
    var hueco = form.querySelector('[data-confirmar-cuerpo]');
    if (hueco) hueco.innerHTML = bloqueConfirmar();

    /* Los otros dos textos que dependen del medio de pago. Van aca y no en
       el escuchador porque repintarConfirmar() ya se llama en los tres
       momentos que importan: al armar la pantalla, al cambiar el medio y al
       cambiar la entrega --que puede apagar el medio que estaba elegido--. */
    var enc = form.querySelector('[data-pago-encabezado]');
    if (enc) enc.innerHTML = textoEncabezadoPago();
    var nota = form.querySelector('[data-resumen-nota]');
    if (nota) nota.innerHTML = textoNotaResumen();

    /* Con stock faltante sin resolver el botón queda apagado. El aviso de
       arriba ya dice qué pasa y ofrece las tres salidas; dejarlo apretable
       sería mandarlo contra un rechazo del servidor. */
    var btn = hueco ? hueco.querySelector('button[type="submit"]') : null;
    if (btn && stockBloquea()) {
      btn.disabled = true;
      btn.title = 'Elegí qué hacer con lo que no está en el gimnasio';
    }
  }
  alCambiarEntrega();
  repintarConfirmar();

  /* Se restaura DESPUES de armar la pantalla y ANTES de que el prefill de la
     cuenta corra: poner() solo completa campos vacios, asi que lo que la
     persona escribio gana sobre lo que dice su ficha, que es lo correcto. */
  restaurarFormulario();

  /* Y se guarda en cada cambio. 'input' alcanza para lo que se escribe y
     'change' para los radios y los desplegables. No hace falta esperar: son
     unos pocos campos y escribir en sessionStorage no se nota. */
  form.addEventListener('input', guardarFormulario);
  form.addEventListener('change', guardarFormulario);

  /* Si el cliente vuelve de Bancard, esto se hace cargo de la pantalla y de
     aca para abajo no se ve nada del formulario.

     Va DESPUES de restaurarFormulario() a proposito: el comprobante se arma
     leyendo el formulario, y los datos que tiene que mostrar son los que la
     persona cargo antes de irse a pagar. */
  vueltaDeBancard();

  /* COMO SE ARMA EL PEDIDO QUE VA AL SERVIDOR  ·  23/10/2026
     --------------------------------------------------------------------
     Estaba escrito adentro del fetch. Se saco afuera porque ahora hay DOS
     caminos que mandan un pedido --el de siempre y el de la tarjeta-- y dos
     copias de esto se desincronizan el dia que alguien agregue un campo en
     una sola. Es el mismo objeto, movido tal cual. */
  function cuerpoDelPedido(datos, idPago) {
    var sub0 = Carrito.subtotal();
    var env0 = costoEnvio(datos.entrega);
    return {
      numero: numeroPedido,
      nombre: datos.nombre, apellido: datos.apellido,
      telefono: datos.telefono, email: datos.email,
      docTipo: datos.docTipo, documento: datos.documento,
      ciudad: datos.ciudad, direccion: datos.direccion,
      referencia: datos.referencia, local: datos.local,
      gimnasio: datos.gimnasio,
      entrega: datos.entrega, entregaLabel: datos.entregaLabel,
      /* Con cupon de gimnasio, 'entrega' ya es uno de los tres valores que
         Odoo entiende (gimnasio / salon / domicilio). Se manda aparte y
         explicito para que el puente no tenga que adivinar cual de los dos
         juegos de entregas vino, y para que un pedido viejo --sin este
         campo-- siga valiendo. */
      /* Queda escrito que se le ofreció el cupón y eligió seguir. Lo lee
         quien revisa el pedido: "no se le dijo" y "se le dijo y no quiso"
         son dos cosas distintas. */
      sinCuponAvisado: (datos.entrega === 'gimnasio' && !cuponPuesto) ? (sigueSinCupon ? 'si' : 'no') : '',
      /* Que el cliente eligió esperar la reposición. El servidor no le cree
         para saber si HAY --eso lo cuenta él-- pero sí para saber si al
         cliente se le mostró el aviso y aun así quiso seguir. Sin esto, un
         pedido de gimnasio al que le falta stock se rechaza. */
      stockEspera: (datos.entrega === 'gimnasio' && stockEsperar) ? 'si' : '',
      entregaCupon: cuponGym ? datos.entrega : '',
      gimnasioCupon: cuponGym ? cuponGym.gimnasio : '',
      pago: idPago || '', pagoLabel: datos.pagoLabel,
      subtotal: sub0, envio: env0,
      /* Se manda el CÓDIGO, no el descuento. api/pedido.php lo vuelve a
         evaluar con api/cupones.php sobre el subtotal que él mismo
         calcula: si alguien edita este JavaScript y manda un descuento
         inventado, el pedido guardado no lo tiene. El total que va acá es
         el que vio el cliente, y sirve para comparar. */
      cupon: cuponPuesto ? cuponPuesto.codigo : '',
      total: (sub0 != null && env0 != null) ? sub0 - descuentoCupon(sub0) + env0 : null,
      items: items.map(function (it) {
        return {
          id: it.producto.id,
          nombre: it.producto.nombre,
          // 'variante' es el código de barras: con eso el backend arma
          // la línea exacta en Odoo, sin adivinar sabor ni tamaño.
          variante: it.variante || null,
          varianteTexto: it.varianteTexto || '',
          cantidad: it.cantidad,
          subtotal: it.subtotalLinea
        };
      })
    };
  }

  /* ========================================================================
     PAGO CON TARJETA — Bancard vPOS  ·  23/10/2026
     ------------------------------------------------------------------------
     Dos momentos separados por un viaje del cliente a Bancard:

       pagarConTarjeta()  se llama al confirmar. Crea el pedido, le pide a
                          Bancard que abra el pago y levanta su formulario.
       vueltaDeBancard()  corre al cargar la pagina. Si el cliente vuelve de
                          pagar, pregunta como quedo y pinta lo que toca.

     LO QUE EL NAVEGADOR NUNCA DECIDE: ni el importe --lo lee el servidor de
     la base-- ni si el pago salio bien. Volver aca no significa que se pago:
     Bancard devuelve al cliente a la misma direccion aunque le rechacen la
     tarjeta. Quien dice la verdad es la confirmacion firmada que le llega a
     nuestro servidor, y eso es lo que consulta api/bancard-estado.php.
     ======================================================================== */
  var CLAVE_PAGO = 'vitalica_pago';

  function pantallaPago(titulo, cuerpo, botones) {
    cont.innerHTML =
      '<div class="confirmacion">' +
        '<h1>' + titulo + '</h1>' +
        cuerpo +
        (botones ? '<div class="confirmacion__acciones">' + botones + '</div>' : '') +
      '</div>';
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function pagarConTarjeta(datos, idPago) {
    var boton = form.querySelector('button[type="submit"]');
    if (boton) { boton.disabled = true; boton.textContent = 'Abriendo el pago seguro…'; }

    var cuerpo = cuerpoDelPedido(datos, idPago);

    /* 1) El pedido primero. Hace falta su id: es el numero de operacion que
          Bancard va a usar, y tiene que apuntar a una fila que ya existe.

          Este fetch SI espera la respuesta, al reves del camino normal, donde
          es deliberadamente opcional y silencioso. Aca no hay nada que seguir
          sin el id. */
    fetch('api/pedido.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo)
    })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d || !d.ok || !d.pedidoId) {
        /* Sin id no se puede cobrar: seria cobrar sin un pedido al que
           atribuirle la plata. Se devuelve al formulario con el carrito
           intacto. */
        throw new Error('No se pudo registrar el pedido.');
      }

      /* Para la vuelta: con esto se rearma el mismo comprobante de siempre. */
      try {
        sessionStorage.setItem(CLAVE_PAGO, JSON.stringify({
          numero: d.numero || numeroPedido, pedido: d.pedidoId
        }));
      } catch (e) { /* sin sessionStorage igual funciona: los datos tambien
                       viajan en la direccion de vuelta */ }

      return fetch('api/bancard-pagar.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pedido: d.pedidoId })
      }).then(function (r) { return r.json(); });
    })
    .then(function (b) {
      if (!b || !b.ok || !b.process_id) {
        throw new Error('Bancard no pudo abrir el pago.');
      }

      pantallaPago(
        'Pagá con tu tarjeta',
        '<p class="confirmacion__intro">Pedido ' + numeroPedido +
          '. Cargá los datos de tu tarjeta en el formulario de Bancard.</p>' +
        '<div id="iframe-container" class="pago-iframe"></div>' +
        '<p class="texto-apagado confirmacion__ayuda">Procesa Bancard. Los datos de tu ' +
          'tarjeta no pasan por Vitalica ni quedan guardados acá.</p>',
        '<button type="button" class="btn btn--contorno btn--grande" data-cancelar-pago>' +
          'Volver y elegir otra forma de pago</button>'
      );

      var volver = cont.querySelector('[data-cancelar-pago]');
      if (volver) {
        /* Recargar y no "deshacer": el carrito sigue lleno y el formulario
           vuelve solo desde sessionStorage, asi que la persona encuentra todo
           como lo dejo. */
        volver.addEventListener('click', function () { location.reload(); });
      }

      /* 2) El javascript del iframe lo sirve Bancard, y la direccion cambia
            entre staging y produccion. La manda el servidor para no tenerla
            escrita en dos lados. */
      var sc = document.createElement('script');
      sc.src = b.iframe_js;
      sc.onload = function () {
        try {
          Bancard.Checkout.createForm('iframe-container', b.process_id, {
            'form-background-color': '#ffffff',
            'button-background-color': '#e2621b',
            'button-text-color': '#ffffff',
            'button-border-color': '#e2621b',
            'input-background-color': '#ffffff',
            'input-text-color': '#11131a'
          });
        } catch (e) {
          pantallaPago('No pudimos abrir el pago',
            '<p class="confirmacion__intro">Tu carrito está intacto. Probá de nuevo o ' +
            'elegí otra forma de pago.</p>',
            '<a class="btn btn--primario btn--grande" href="checkout.html">Volver al pedido</a>');
        }
      };
      sc.onerror = function () {
        pantallaPago('No pudimos abrir el pago',
          '<p class="confirmacion__intro">No se pudo cargar el formulario de Bancard. ' +
          'Tu carrito está intacto.</p>',
          '<a class="btn btn--primario btn--grande" href="checkout.html">Volver al pedido</a>');
      };
      document.head.appendChild(sc);
    })
    .catch(function (err) {
      if (boton) { boton.disabled = false; repintarConfirmar(); }
      pantallaPago('No pudimos abrir el pago',
        '<p class="confirmacion__intro">' + (err && err.message ? err.message : 'Algo falló') +
        ' Tu carrito está intacto: podés intentar de nuevo o elegir otra forma de pago.</p>',
        '<a class="btn btn--primario btn--grande" href="checkout.html">Volver al pedido</a>');
    });
  }

  /* --- La vuelta -----------------------------------------------------------
     Devuelve true si se hizo cargo de la pantalla. */
  function vueltaDeBancard() {
    var q = new URLSearchParams(location.search);
    var numero = q.get('pago');
    var id = parseInt(q.get('pedido') || '0', 10);

    if (!numero && !id) {
      /* Puede que la direccion haya perdido los parametros. Si quedo algo
         guardado de un pago que arrancamos, se usa eso. */
      try {
        var g = JSON.parse(sessionStorage.getItem(CLAVE_PAGO) || 'null');
        if (!g) return false;
        numero = g.numero; id = g.pedido;
      } catch (e) { return false; }
    }
    if (!numero || !id) return false;

    pantallaPago('Estamos confirmando tu pago',
      '<p class="confirmacion__intro">Un momento, le estamos preguntando a Bancard ' +
      'cómo salió. No cierres esta página.</p>', '');

    var intentos = 0;

    function preguntar() {
      intentos++;
      fetch('api/bancard-estado.php?pedido=' + encodeURIComponent(id) +
            '&numero=' + encodeURIComponent(numero), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) throw new Error('no');

        if (d.estado === 'pagado') {
          try { sessionStorage.removeItem(CLAVE_PAGO); } catch (e) {}
          /* El numero del pedido pagado pisa al que se genero al cargar la
             pagina: el comprobante tiene que decir el de la compra, no uno
             nuevo. */
          numeroPedido = numero;
          limpiarDireccion();
          /* Y de aca en adelante es el camino de siempre: arma el mismo
             comprobante, con los mismos items y el mismo PDF. */
          enviarPedido('ya-pagado');
          return;
        }

        if (d.estado === 'rechazado') {
          try { sessionStorage.removeItem(CLAVE_PAGO); } catch (e) {}
          limpiarDireccion();
          pantallaPago('El pago no se pudo completar',
            '<p class="confirmacion__intro">Tu tarjeta fue rechazada y <strong>no se te ' +
            'cobró nada</strong>. Tu carrito sigue como estaba: podés intentar con otra ' +
            'tarjeta o elegir otra forma de pago.</p>',
            '<a class="btn btn--primario btn--grande" href="checkout.html">Volver al pedido</a>');
          return;
        }

        if (d.estado === 'revisando') {
          try { sessionStorage.removeItem(CLAVE_PAGO); } catch (e) {}
          limpiarDireccion();
          pantallaPago('Estamos revisando tu pago',
            '<p class="confirmacion__intro">Tu pedido es el <strong>' + numero + '</strong>. ' +
            'Hubo una diferencia que queremos revisar antes de confirmarlo. Te vamos a ' +
            'escribir hoy mismo.</p>' +
            '<p class="texto-apagado confirmacion__ayuda">Guardá ese número.</p>', '');
          return;
        }

        /* 'esperando': el aviso de Bancard puede tardar unos segundos. Se
           vuelve a preguntar unas pocas veces y despues se le dice la verdad,
           que es que no sabemos todavia. Nunca se da por bueno. */
        if (intentos < 6) { setTimeout(preguntar, 2000); return; }

        pantallaPago('Tu pago está en camino',
          '<p class="confirmacion__intro">Tu pedido es el <strong>' + numero + '</strong>. ' +
          'Todavía no recibimos la confirmación de Bancard. Si el pago salió, te llega el ' +
          'correo en unos minutos; si no, no se te cobró nada.</p>' +
          '<p class="texto-apagado confirmacion__ayuda">Ante la duda, escribinos con ese ' +
          'número y lo verificamos.</p>',
          '<a class="btn btn--contorno btn--grande" href="' + urlConsulta({ numero: numero }) +
            '" target="_blank" rel="noopener">Consultar por WhatsApp</a>');
      })
      .catch(function () {
        if (intentos < 6) { setTimeout(preguntar, 2000); return; }
        pantallaPago('No pudimos verificar tu pago',
          '<p class="confirmacion__intro">Tu pedido es el <strong>' + numero + '</strong>. ' +
          'Escribinos con ese número y lo revisamos.</p>',
          '<a class="btn btn--contorno btn--grande" href="' + urlConsulta({ numero: numero }) +
            '" target="_blank" rel="noopener">Consultar por WhatsApp</a>');
      });
    }

    preguntar();
    return true;
  }

  /* Saca ?pago= y ?pedido= de la barra de direcciones. Si la persona recarga,
     no queremos que vuelva a entrar por este camino con un pago ya resuelto. */
  function limpiarDireccion() {
    try {
      if (window.history && history.replaceState) {
        history.replaceState({}, '', location.pathname);
      }
    } catch (e) {}
  }

  // ---- Enviar pedido ----
  /* 'modo' vale '' en una compra normal y 'ya-pagado' cuando el cliente
     vuelve de Bancard con el pago aprobado. En ese caso el pedido ya esta
     guardado y avisado: lo unico que falta es pintarle el comprobante. */
  /* EL AVISO DE CUPON FALTANTE  ·  25/11/2026
     ----------------------------------------------------------------------
     LO QUE PASO (pedido VIT-261124-8329): un socio de GTC-Fernando Zona Sur
     retiró en su gimnasio y pagó el precio entero. Tenía 10% de descuento y
     nadie se lo nombró. El convenio existe justamente para eso, y una venta
     sin cupón además no comisiona para el gimnasio: pierden los dos.

     POR QUE NO SE APLICA SOLO. Porque el cupón no es nuestro: es del
     gimnasio, y lo que lo habilita es que la persona SEA socia. Ponérselo
     por nosotros sería regalarle el descuento del gimnasio a cualquiera que
     elija "entrega en el gimnasio", y encima le cargaría al gym una comisión
     por una venta que no hizo. Se ofrece; lo pone la persona.

     SE PUEDE SEGUIR SIN CUPON, y eso no es un detalle: alguien puede entrenar
     ahí y no ser socio, o no tener el código a mano. Frenarle la compra sería
     peor que el problema. Lo que no puede pasar es que nadie se lo haya
     dicho. */
  function faltaElCupon() {
    return entregaElegida() === 'gimnasio' && !cuponPuesto && !sigueSinCupon;
  }

  function mostrarAvisoCupon() {
    var caja = form.querySelector('[data-cupon]');
    if (!caja) return;

    var gym = miGimnasio || 'tu gimnasio';
    var ya = caja.querySelector('[data-cupon-falta]');
    if (!ya) {
      ya = document.createElement('div');
      ya.className = 'cupon__falta';
      ya.setAttribute('data-cupon-falta', '');
      ya.setAttribute('role', 'alert');
      caja.appendChild(ya);
    }

    /* Se arma con nodos y no con innerHTML por el nombre del gimnasio, que
       sale de datos cargados en el panel. */
    ya.textContent = '';

    var h = document.createElement('p');
    h.className = 'cupon__falta__t';
    h.textContent = 'Estás comprando en ' + gym + ' sin cupón';
    ya.appendChild(h);

    var p = document.createElement('p');
    p.className = 'cupon__falta__p';
    p.textContent = 'Si sos socio, escribí tu código acá arriba y te hacemos el '
                  + 'descuento. Si no, podés seguir igual.';
    ya.appendChild(p);

    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'cupon__falta__btn';
    b.textContent = 'Seguir sin cupón';
    b.addEventListener('click', function () {
      sigueSinCupon = true;
      ya.remove();
      /* Se vuelve a mandar el formulario, no se llama a enviarPedido() a
         mano: así se repiten las validaciones del navegador, que es lo que
         haría el botón de siempre. */
      if (typeof form.requestSubmit === 'function') form.requestSubmit();
      else form.dispatchEvent(new Event('submit', { cancelable: true }));
    });
    ya.appendChild(b);

    var campo = caja.querySelector('[data-cupon-codigo]');
    caja.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (campo) { try { campo.focus({ preventScroll: true }); } catch (e) { campo.focus(); } }
  }

  function enviarPedido(modo) {
    function val(n) {
      var el = form.querySelector('[name="' + n + '"]');
      return el ? el.value.trim() : '';
    }
    var entrega = entregaElegida();
    var etiquetas = {
      'gran-asuncion': 'Envío a Gran Asunción',
      'interior': 'Envío al interior del país',
      'retiro': 'Retiro en nuestro local',
      /* Las tres del cupon de convenio. 'gimnasio' nombra CUAL gimnasio: es el
         dato que Mario necesita para saber a donde lleva el pedido, y sin el
         la nota dice "Entrega en el gimnasio" sin decir en cual. */
      'gimnasio':  'Entrega en el gimnasio' + (cuponGym && cuponGym.gimnasio ? ' ' + cuponGym.gimnasio : ''),
      'salon':     'Retiro en Casa Central',
      'domicilio': 'Envío a domicilio (Punto a Punto)'
    };
    var idPago = pagoElegido();
    var mPago = metodos.filter(function (x) { return x.id === idPago; })[0];

    var datos = {
      nombre: val('nombre'), apellido: val('apellido'),
      telefono: val('telefono'), email: val('email'),
      docTipo: val('docTipo'), documento: val('documento'),
      ciudad: val('ciudad'), direccion: val('direccion'), referencia: val('referencia'),
      local: val('local'),
      /* El gimnasio no es un campo del formulario: sale de la cuenta y lo
         dejo ofrecerEntregaEnGimnasio() en la propia opcion. */
      gimnasio: gimnasioElegido(),
      entrega: entrega, entregaLabel: etiquetas[entrega],
      pagoLabel: mPago ? mPago.nombre : ''
    };

    /* --- EL CAMINO DE LA TARJETA SE BIFURCA ACA  ·  23/10/2026 -------------
       Con cualquier otro medio, de aca para abajo el pedido se da por hecho:
       se avisa al equipo, se vacia el carrito y se pinta el comprobante. Con
       tarjeta no se puede, porque todavia no hay plata.

       Entonces este camino se corta y empieza otro: crear el pedido en el
       servidor, pedirle a Bancard que abra el pago y levantar su formulario
       aca mismo. El carrito NO se toca: si la tarjeta sale rechazada, el
       cliente tiene que poder reintentar sin armar todo de nuevo. Ahi es
       donde se pierden las ventas.

       'ya-pagado' es la vuelta: el pedido existe, el pago entro y recien
       entonces seguimos por el camino de siempre. */
    if (idPago === 'tarjeta' && modo !== 'ya-pagado') {
      pagarConTarjeta(datos, idPago);
      return;
    }

    /* Lead: el pedido se mandó. Es el evento que mide de verdad, y el que
       marketing excluye de las campañas de adquisición. Va acá y no en el
       botón: acá ya está todo validado y el pedido existe.

       El total se calcula de nuevo en vez de usar sub0/env0, que se declaran
       más abajo: con `var` eso no rompe —quedan undefined— pero el evento
       habría salido con valor 0 y nadie lo habría notado hasta ver los
       informes de Meta en blanco. */
    if (modo !== 'ya-pagado' && window.VitalicaCookies && VitalicaCookies.evento) {
      var subLead = Carrito.subtotal();
      var envLead = costoEnvio(entrega);
      VitalicaCookies.evento('Lead', {
        content_name: 'Pedido web',
        value: (subLead != null && envLead != null)
             ? (subLead - descuentoCupon(subLead) + envLead) : 0,
        currency: 'PYG'
      });
    }

    var numero = (VITALICA_CONFIG.whatsapp && VITALICA_CONFIG.whatsapp.numero) || '';
    var url = 'https://wa.me/' + numero + '?text=' + encodeURIComponent(construirMensaje(datos));

    /* ---- Registrar el pedido en el servidor ------------------------------
       Si existe api/pedido.php, le mandamos el pedido para que quede guardado
       y le llegue un aviso al equipo por email.

       Esto es DELIBERADAMENTE opcional y silencioso:
       • Si el backend no está subido, el fetch falla y no pasa nada.
       • Si el servidor está caído, tampoco pasa nada.
       • No esperamos la respuesta: WhatsApp se abre igual.

       Perder una venta porque el servidor de correo estaba caído sería el
       peor negocio posible. WhatsApp es el camino principal; esto es el
       registro interno.

       keepalive: true hace que el pedido llegue aunque la página cambie
       inmediatamente después. */
    /* Volviendo de Bancard el pedido ya se guardo antes de mandar al cliente
       al formulario. Mandarlo de nuevo lo duplicaria. */
    try {
      if (modo === 'ya-pagado') throw 0;
      fetch('api/pedido.php', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpoDelPedido(datos, idPago))
      }).catch(function () { /* sin backend: seguimos por WhatsApp */ });
    } catch (e) { /* navegador sin fetch, o vuelta de Bancard: idem */ }

    // Analítica: registramos el pedido enviado (si GA4 está cargado)
    if (typeof gtag === 'function') {
      var sub = Carrito.subtotal();
      gtag('event', 'pedido_whatsapp', {
        pedido: numeroPedido,
        items: items.length,
        unidades: items.reduce(function (s, it) { return s + it.cantidad; }, 0),
        entrega: entrega,
        pago: idPago || '(sin elegir)',
        valor: sub == null ? 0 : sub
      });
    }

    /* WHATSAPP SOLO SI HAY QUE ARREGLAR EL PAGO  ·  21/10/2026
       --------------------------------------------------------------------
       Antes se abria siempre. Pagando en el mostrador no hace falta: el pedido
       ya quedo guardado, ya salio a Odoo y el equipo ya recibio el aviso por
       correo. Obligarlo a abrir WhatsApp para decir "listo, paso a buscarlo"
       es un paso de mas, y en el celular es donde mas gente abandona.

       Se abre ANTES de vaciar el carrito: si el navegador bloquea la ventana
       emergente, el cliente todavia tiene su pedido y el enlace de respaldo
       que aparece en la pantalla de gracias. */
    /* Volviendo de Bancard nunca se abre WhatsApp: el pago ya entro y no hay
       nada que coordinar. */
    var conWhatsapp = (modo === 'ya-pagado') ? false : pagoNecesitaWhatsapp();
    if (conWhatsapp) window.open(url, '_blank', 'noopener');

    var env = costoEnvio(entrega);
    var sub2 = Carrito.subtotal();
    var lineas = items.map(function (it) {
      return '<div class="resumen-linea"><span>' + it.cantidad + '× ' + it.producto.nombre +
        (it.varianteTexto ? ' <small class="texto-apagado">' + it.varianteTexto + '</small>' : '') +
        '</span><span>' + fmt(it.subtotalLinea) + '</span></div>';
    }).join('');

    Carrito.vaciar();
    /* El formulario guardado se va con el carrito: el pedido ya salio, y
       dejarlo haria que la proxima compra arranque con los datos del anterior
       --incluido el cupon--. */
    olvidarFormulario();

    var emp = VITALICA_CONFIG.empresa || {};
    var fechaHoy = new Date().toLocaleDateString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric' });

    cont.innerHTML =
      '<div class="confirmacion" data-comprobante>' +

        /* Encabezado que SOLO se ve al imprimir o guardar en PDF.
           En pantalla sobra —el header del sitio ya dice quién sos— pero en
           un papel suelto sin él no se sabe de dónde salió el documento. */
        '<div class="comprobante-cabecera">' +
          '<div>' +
            '<p class="comprobante-marca">VITALICA</p>' +
            '<p class="comprobante-sub">Olimp Sport Nutrition · Paraguay</p>' +
          '</div>' +
          '<div class="comprobante-datos">' +
            (emp.razonSocial ? emp.razonSocial + '<br>' : '') +
            (emp.ruc ? 'RUC ' + emp.ruc + '<br>' : '') +
            (VITALICA_CONFIG.whatsapp ? VITALICA_CONFIG.whatsapp.numeroVisible : '') +
          '</div>' +
        '</div>' +

        '<div class="confirmacion__icono">' + checkIcon + '</div>' +
        /* EL TITULO TAMBIEN CAMBIA  ·  21/10/2026
           Decia "Pedido enviado" y "Te abrimos WhatsApp" siempre. Pagando en el
           mostrador no se abre ninguna ventana, asi que esa frase mandaba a
           buscar algo que no aparecio: la persona se queda esperando un
           WhatsApp que el sitio no abrio, o peor, piensa que fallo. */
        '<h1>' + (conWhatsapp ? '¡Pedido enviado!' : '¡Pedido confirmado!') + '</h1>' +
        '<p class="confirmacion__intro">Gracias, ' + datos.nombre + '. ' +
          (modo === 'ya-pagado'
            ? 'Tu pago fue aprobado y ya estamos preparando tu pedido.'
            : conWhatsapp
              ? 'Te abrimos WhatsApp con tu pedido listo para mandar.'
              : 'Ya lo tenemos. En caso de ser necesario te escribimos para coordinar.') + '</p>' +
        /* LA CONSULTA VA ARRIBA DEL NUMERO, CHICA Y VERDE  ·  21/10/2026
           --------------------------------------------------------------
           Lo pidio Facundo. Estaba abajo del todo, del mismo tamaño que
           "Descargar mi pedido" y "Seguir comprando", y con el contorno gris:
           parecia un cuarto paso pendiente en una pantalla que justamente dice
           que no falta nada. Arriba y chico es lo que es --una puerta por si
           algo no cierra-- y el verde lo lee como WhatsApp sin tener que
           agrandarlo.

           Va PEGADO al numero a proposito: el mensaje que abre ya lleva ese
           mismo numero escrito, asi que lo que se ve en pantalla y lo que le
           llega al asesor dicen lo mismo. Ver urlConsulta(). */
        (conWhatsapp ? '' :
          '<p class="confirmacion__consulta">' +
            '<a href="' + urlConsulta(datos) + '" target="_blank" rel="noopener">' +
              waIcon + ' ¿Tenés una consulta sobre este pedido?' +
            '</a>' +
          '</p>') +
        '<p class="confirmacion__numero">' + numeroPedido + '</p>' +
        '<p class="confirmacion__fecha">' + fechaHoy + '</p>' +
        '<p class="texto-apagado confirmacion__ayuda">Guardá este número: es la referencia de tu pedido.' +
          (conWhatsapp ? '<br>¿No se abrió la ventana? Tocá el botón verde de abajo.' : '') + '</p>' +

        '<div class="confirmacion__resumen">' + lineas +
          (sub2 != null ? '<div class="resumen-linea resumen-linea--sep"><span>Subtotal</span><span>' + Vitalica.formatearGs(sub2) + '</span></div>' : '') +
          (env != null ? '<div class="resumen-linea"><span>Envío</span><span>' + (env === 0 ? 'Sin costo' : Vitalica.formatearGs(env)) + '</span></div>' : '') +
          (sub2 != null && env != null
            ? '<div class="resumen-total"><span>Total</span><span>' + Vitalica.formatearGs(sub2 + env) + '</span></div>' : '') +
        '</div>' +

        '<div class="comprobante-bloques">' +
          '<div>' +
            '<h2>Entrega</h2>' +
            '<p><strong>' + datos.entregaLabel + '</strong><br>' +
              (datos.entrega === 'retiro'
                ? (datos.local || '')
                : (datos.direccion + '<br>' + datos.ciudad +
                   (datos.referencia ? '<br>' + datos.referencia : ''))) +
            '</p>' +
          '</div>' +
          '<div>' +
            '<h2>Forma de pago</h2>' +
            '<p>' + (datos.pagoLabel || 'A coordinar') + '</p>' +
          '</div>' +
          '<div>' +
            '<h2>Tus datos</h2>' +
            '<p>' + datos.nombre + ' ' + datos.apellido + '<br>' + datos.telefono +
              (datos.email ? '<br>' + datos.email : '') + '</p>' +
          '</div>' +
        '</div>' +

        /* LA MISMA ADVERTENCIA, CON EL FINAL QUE CORRESPONDE  ·  21/10/2026
           La primera frase no cambia nunca: el sitio no cobra, y decir lo
           contrario seria el peor error que puede cometer esta pantalla.

           Lo que cambia es como sigue. Con transferencia, el pedido se cierra
           hablando. Pagando en el mostrador no hay nada que hablar: queda
           tomado y se paga al retirarlo. Dejar la misma frase en los dos casos
           le diria a quien va a pasar a buscarlo que todavia falta una charla
           que no existe. */
        /* PAGANDO CON TARJETA ESTA NOTA SE DA VUELTA  ·  23/10/2026
           --------------------------------------------------------------
           Las dos frases de abajo terminan en "todavía no se cobró nada", que
           es cierto con transferencia y en el mostrador. Decirselo a alguien
           que acaba de pagar con la tarjeta seria lo contrario de la verdad, y
           del peor tipo: lo mandaria a mirar el resumen pensando que algo
           fallo. */
        /* DÓNDE Y CUÁNDO LLEGA LA FACTURA  ·  02/11/2026
           --------------------------------------------------------------
           Lo pidió Facundo: quien paga con tarjeta quiere su factura y, si la
           pantalla no dice nada, se queda esperando sin saber si llega, ni a
           dónde, ni cuándo.

           Se le dice el correo con todas las letras --el que ESCRIBIÓ, no uno
           genérico-- porque es el dato que le permite darse cuenta ahí mismo
           si se equivocó al tipearlo, que es cuando todavía se puede arreglar.

           Y no se promete un minuto exacto. "En unos minutos" es verdad; "en
           5 minutos" es una promesa que no controlamos: la factura la emite
           Odoo y la manda el servidor de correo, y el 02/11 descubrimos que
           los dos pueden trabarse. Una pantalla que promete de más es peor
           que una que no promete nada.

           Si no dejó correo no se dice nada de esto: prometerle una factura
           por correo a alguien que no dio correo es mandarlo a esperar algo
           que no va a pasar. */
        (modo === 'ya-pagado' && datos.email
          ? '<p class="confirmacion__factura">' +
              'Tu factura electrónica sale por correo a <strong>' + datos.email + '</strong> ' +
              'en unos minutos. Si no la ves, revisá el correo no deseado.' +
            '</p>'
          : '') +

        '<p class="comprobante-nota">' +
          (modo === 'ya-pagado'
            /* Ya no repite "la factura te llega por correo": eso lo dice el
               bloque de arriba, y ahi ademas figura a que direccion. Dos
               frases diciendo lo mismo le restan peso a las dos. */
            ? '<strong>Tu pago fue aprobado.</strong> Lo procesó Bancard y el importe ya ' +
              'quedó debitado.'
            : '<strong>Esto no es un comprobante de pago.</strong> ' +
              (conWhatsapp
                ? 'Tu pedido queda confirmado cuando hablemos y acordemos el pago. ' +
                  'Todavía no se cobró nada.'
                : 'Tu pedido quedó tomado y, en caso de ser necesario, te escribimos para ' +
                  'coordinar. Pagás al retirarlo: todavía no se cobró nada.')) +
        '</p>' +

        '<div class="confirmacion__acciones">' +
          /* Con transferencia el boton es EL camino: hay que mandar el pedido y
             recibir los datos de la cuenta, asi que va primero y en verde.

             Pagando en el mostrador aca no va nada de WhatsApp: el pedido ya
             quedo tomado y el enlace de consulta vive arriba, junto al numero.
             Quedan las dos acciones que si tienen sentido despues de comprar. */
          (conWhatsapp
            ? '<a class="btn btn--whatsapp btn--grande" href="' + url + '" target="_blank" rel="noopener">' + waIcon + ' Abrir WhatsApp</a>'
            : '') +
          '<button type="button" class="btn btn--contorno btn--grande" data-descargar>' + pdfIcon + ' Descargar mi pedido</button>' +
          '<a class="btn btn--contorno btn--grande" href="productos.html">Seguir comprando</a>' +
        '</div>' +

        '<p class="comprobante-pie">Los suplementos no sustituyen una alimentación equilibrada.</p>' +
      '</div>';

    /* DESCARGAR EL PEDIDO EN PDF
       ----------------------------------------------------------------------
       Antes esto llamaba a window.print(). Funcionaba, pero lo que hacía era
       abrir el diálogo de impresión: para terminar con un PDF había que
       saber que existe "Guardar como PDF" en el destino, elegirlo y después
       encontrar el archivo. En celular muchas veces ni aparece esa opción y
       ofrece imprimir en una impresora que no existe.

       Ahora assets/js/pdf-pedido.js arma el archivo y lo baja de una. Si por
       lo que sea ese archivo no cargó, se vuelve a la impresión: es peor,
       pero es mejor que un botón que no hace nada. */
    var btnDescargar = cont.querySelector('[data-descargar]');
    if (btnDescargar) {
      btnDescargar.addEventListener('click', function () {
        if (global_PdfPedido()) { bajarPdf(datos); return; }

        var tituloOriginal = document.title;
        document.title = 'Pedido ' + numeroPedido + ' - Vitalica';
        window.print();
        setTimeout(function () { document.title = tituloOriginal; }, 500);
      });
    }

    function global_PdfPedido() {
      return typeof PdfPedido !== 'undefined' && PdfPedido && PdfPedido.armar;
    }

    /* Traduce el pedido al formato que espera pdf-pedido.js. Los importes ya
       vienen formateados desde acá: el PDF no vuelve a calcular nada, solo
       escribe. Así no hay forma de que el papel y la pantalla digan números
       distintos. */
    function bajarPdf(d) {
      /* EL SUBTOTAL SALE DE sub2, NO DEL CARRITO  ·  23/10/2026
         ------------------------------------------------------------------
         Acá arriba ya corrió Carrito.vaciar(). Preguntarle el subtotal a un
         carrito vacío devuelve 0, así que el PDF que bajaba el cliente decía
         "Subtotal Gs. 0" y un total que era solo el envío. Los renglones de
         los productos salían bien --esos quedaron capturados en 'items'
         antes de vaciar-- y por eso no saltaba a la vista.

         sub2 se calculó antes de vaciar y es el número que el cliente vio en
         pantalla. El PDF tiene que decir lo mismo que la pantalla. */
      var sub = sub2;
      var env = costoEnvio(d.entrega);
      var total = (sub != null && env != null) ? Vitalica.formatearGs(sub + env) : null;

      var entrega = [d.entregaLabel];
      if (d.entrega === 'retiro') {
        if (d.local) entrega.push('Local: ' + d.local);
      } else {
        entrega.push('Ciudad: ' + d.ciudad);
        entrega.push('Dirección: ' + d.direccion);
        if (d.referencia) entrega.push('Referencia: ' + d.referencia);
      }

      var blob = PdfPedido.armar({
        numero: numeroPedido,
        fecha: fechaHoy,
        items: items.map(function (it) {
          return {
            cantidad: it.cantidad,
            nombre: it.producto.nombre,
            variante: it.varianteTexto || '',
            subtotal: it.subtotalLinea != null ? Vitalica.formatearGs(it.subtotalLinea) : null
          };
        }),
        subtotal: sub != null ? Vitalica.formatearGs(sub) : null,
        envio: env === null ? 'A confirmar' : (env === 0 ? 'Sin costo' : Vitalica.formatearGs(env)),
        total: total,
        cliente: [
          d.nombre + ' ' + d.apellido,
          'Teléfono: ' + d.telefono,
          d.email ? 'Email: ' + d.email : null
        ],
        entrega: entrega,
        pago: [d.pagoLabel]
      });

      PdfPedido.descargar(blob, 'Pedido-' + numeroPedido + '-Vitalica.pdf');
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* EL ERROR VA PEGADO AL CAMPO, NO EN UN GLOBO  ·  13/11/2026
     ------------------------------------------------------------------------
     Antes esto era reportValidity() y nada mas: el navegador abria un globo
     gris sobre el primer campo malo y se cerraba solo a los pocos segundos.
     Si el cliente miraba para otro lado, el globo ya no estaba y el boton
     parecia no hacer nada.

     Ahora se marcan TODOS los campos malos a la vez, cada uno con su mensaje
     debajo, y se lleva el foco al primero. El mensaje se borra apenas el
     cliente corrige ese campo.

     LOS TEXTOS SON NUESTROS Y DICEN QUE HACER. Los del navegador vienen en el
     idioma del navegador --un celular en ingles dice "Please fill out this
     field"-- y no dicen como arreglarlo. Si aparece un caso que no previmos,
     se usa el del navegador antes que dejar al cliente sin explicacion. */
  function mensajeDeError(el) {
    var v = el.validity;
    if (v.valueMissing) {
      return el.type === 'checkbox' || el.type === 'radio'
        ? 'Elegí una opción para seguir.'
        : 'Completá este campo para seguir.';
    }
    if (v.typeMismatch && el.type === 'email') return 'Escribí un correo válido, como nombre@correo.com';
    if (v.typeMismatch && el.type === 'tel')   return 'Escribí un número de celular válido.';
    if (v.tooShort)  return 'Te faltan caracteres: necesita al menos ' + el.minLength + '.';
    if (v.tooLong)   return 'Es muy largo: hasta ' + el.maxLength + ' caracteres.';
    if (v.patternMismatch) return 'Revisá el formato de este dato.';
    return el.validationMessage;
  }

  /* El renglon de error se busca por el CONTENEDOR del campo, no por su
     nombre. Dos motivos: el numero de documento no tiene name --viaja en un
     hidden que se arma con el tipo y el DV-- y el documento son tres controles
     que comparten un solo renglon. Por contenedor los dos casos salen solos. */
  function renglonDe(el) {
    var caja = el.closest('.campo, .campo-doble');
    if (caja && caja.querySelector('.campo__error')) return caja.querySelector('.campo__error');
    /* .campo-doble vive DENTRO de un .campo: si el renglon no esta en la fila,
       se busca un escalon mas arriba antes de darse por vencido. */
    caja = caja && caja.parentElement && caja.parentElement.closest('.campo');
    return caja ? caja.querySelector('.campo__error') : null;
  }

  function limpiarError(el) {
    el.removeAttribute('aria-invalid');
    var p = renglonDe(el);
    if (p) { p.textContent = ''; p.hidden = true; }
  }

  function marcarError(el) {
    el.setAttribute('aria-invalid', 'true');
    var p = renglonDe(el);
    if (p) {
      p.textContent = mensajeDeError(el);
      p.hidden = false;
      /* El campo queda apuntando a su propio mensaje: asi el lector de
         pantalla lo lee junto con la etiqueta, y no como un texto suelto. */
      el.setAttribute('aria-describedby', p.id);
    }
    return !!p;
  }

  /* Apenas lo corrige, se le saca la marca. No se espera a reenviar: dejar
     un campo en rojo que ya esta bien es mentirle al que lo corrigio. */
  form.addEventListener('input', function (e) {
    var el = e.target;
    if (el && el.name && el.checkValidity && el.checkValidity()) limpiarError(el);
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!form.checkValidity()) {
      var malos = form.querySelectorAll(':invalid');
      var conMensaje = true;
      for (var i = 0; i < malos.length; i++) {
        if (!marcarError(malos[i])) conMensaje = false;
      }
      if (malos.length) {
        malos[0].focus();
        malos[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
        /* Respaldo para los campos que no tienen renglon de error propio
           --el documento, los radios de entrega y de pago--: ahi el globo
           del navegador sigue siendo mejor que ningun aviso. */
        if (!conMensaje) malos[0].reportValidity();
      }
      return;
    }
    /* El aviso del cupón va DESPUES de checkValidity(): si al formulario le
       falta un dato, eso se arregla primero. Mostrar los dos avisos a la vez
       sería pedirle dos cosas distintas en el mismo momento. */
    if (faltaElCupon()) { mostrarAvisoCupon(); return; }

    /* Y SE VUELVE A PREGUNTAR EL STOCK, ACÁ MISMO  ·  28/11/2026
       --------------------------------------------------------------------
       Entre que el cliente eligió el gimnasio y que apretó confirmar pueden
       haber pasado diez minutos, y en el medio alguien más pudo llevarse la
       última unidad.

       Hace falta preguntarlo DE NUEVO y esperar la respuesta porque el envío
       del pedido no espera a nadie: manda y pasa a la pantalla de gracias. Si
       el servidor rechazara después, el cliente leería "gracias" por un
       pedido que no existe. */
    if (entregaElegida() === 'gimnasio') {
      revisarStockGimnasio(function () {
        if (stockBloquea()) {
          var cont = form.querySelector('[data-aviso-stock]');
          if (cont) cont.scrollIntoView({ block: 'center', behavior: 'smooth' });
          return;
        }
        enviarPedido();
      });
      return;
    }

    enviarPedido();
  });

})();
