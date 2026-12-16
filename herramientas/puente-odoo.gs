/* ============================================================================
   VITALICA — puente-odoo.gs  ·  EL PUENTE ENTRE LA WEB Y ODOO
   ----------------------------------------------------------------------------
   Esto NO va en el servidor. Se pega en Google Apps Script y se publica como
   aplicación web. Después su dirección se carga en api/config.php.

   POR QUÉ EXISTE
   --------------
   El hosting de la web (SATI) bloquea las conexiones salientes hacia Google
   Cloud, que es donde vive camping44.odoo.com (34.46.110.107). El rechazo lo
   genera su propio firewall en 2 ms y no lo van a destrabar.

   Lo que ese servidor sí alcanza es el borde de Google — 142.251.x —, y
   script.google.com está justo ahí. Comprobado contra el servidor real:

       www.google.com      142.251.150.119   abre en 3 ms
       script.google.com   142.250.114.101   abre en 15 ms, HTTP 302
       camping44.odoo.com  34.46.110.107     Connection refused en 1 ms

   Entonces el camino es:  la web  →  este script  →  Odoo.

   QUÉ HACE Y QUÉ NO
   -----------------
   Reenvía llamadas JSON-RPC. No interpreta pedidos ni arma líneas de venta:
   esa lógica ya está escrita en PHP y tenerla también acá sería mantenerla en
   dos idiomas, que es como se desincronizan las cosas.

   Lo que sí decide, y por eso no es un proxy abierto:
     · exige un secreto compartido,
     · solo deja pasar los modelos y métodos de la lista blanca,
     · anota todo en una planilla.

   La lista blanca importa: la API key de Odoo da acceso COMPLETO al ERP. Si
   mañana alguien saca el secreto del config.php de la web, con la lista puede
   crear un presupuesto, no vaciar la contabilidad.

   ----------------------------------------------------------------------------
   CÓMO SE INSTALA (una sola vez)
   ----------------------------------------------------------------------------
   1. script.google.com → Nuevo proyecto → pegar todo esto.
   2. Configuración del proyecto (el engranaje) → Propiedades del script →
      agregar estas cinco:

          ODOO_URL        https://camping44.odoo.com
          ODOO_DB         (la base, la misma de odoo-credenciales.ini)
          ODOO_USER       (el usuario de Odoo)
          ODOO_API_KEY    (la clave API — generá una NUEVA para esto)
          PUENTE_SECRETO  (una cadena larga al azar, inventada por vos)

      Las credenciales van acá y NO en el servidor web. Ese es medio punto de
      todo esto: la clave de Odoo deja de vivir en un hosting compartido.

   3. Implementar → Nueva implementación → Aplicación web.
          Ejecutar como:    Yo
          Quién tiene acceso: Cualquier usuario
      "Cualquier usuario" suena mal y no lo es: sin el secreto, este script no
      hace nada. Tiene que ser así porque quien llama es un servidor, no una
      persona con cuenta de Google.

   4. Copiar la URL que termina en /exec y ponerla en api/config.php:

          'odoo' => [
            'puente'         => 'https://script.google.com/macros/s/AKfy.../exec',
            'puente_secreto' => 'el mismo secreto de arriba',
            ...
          ],

   5. Abrir api/odoo-sync.php en la web y apretar "Leer de Odoo". Si trae los
      precios, el puente anda.

   Cada vez que se cambie este código hay que volver a IMPLEMENTAR (nueva
   versión). Guardar no alcanza: la URL /exec sigue sirviendo la versión vieja.
   ============================================================================ */


/* --------------------------------------------------------------------------
   Lo que se deja pasar.

   Si falta algo, el error dice exactamente qué agregar. Es a propósito que
   haya que tocar esta lista: cada línea acá es permiso sobre el ERP.
   -------------------------------------------------------------------------- */
const PUENTE_PERMITIDO = {
  'res.partner':            ['search_read', 'search_count', 'create', 'write'],
  /* 'read' y 'action_open_reward_wizard' se sumaron el 21/10/2026 para el
     flujo de cupones: el primero para comprobar como quedo el pedido despues
     de aplicar el codigo, el segundo para reintentar cuando el 10% quedo en
     cero (el caso S01148 del documento, cuya causa no se encontro). */
  /* 'action_confirm' se sumo el 23/10/2026: un pedido pagado con tarjeta
     entra a Odoo ya cobrado, y dejarlo en presupuesto obligaria a confirmarlo
     a mano para algo que ya no tiene nada que decidir. */
  'sale.order':             ['create', 'search_read', 'write', 'read',
                             'action_open_reward_wizard', 'action_confirm'],
  /* FACTURAS: ESTO CAMBIO EL 23/10/2026 Y CONVIENE SABER POR QUE
     ------------------------------------------------------------------------
     Hasta hoy aca decia "solo LEER facturas, y nada mas. Crear o modificar una
     factura desde la web no tiene por que poder hacerse nunca: eso es
     contabilidad". Esa regla valia mientras ningun pedido llegaba cobrado.

     Con el pago con tarjeta si llegan cobrados, y Facundo decidio que el
     circuito se complete solo: confirmar, facturar, validar y asociar el pago.
     La razon es concreta y no es comodidad: SIFEN manda al cliente su factura
     electronica a las 4 horas de validada, y si nadie valida, el cliente que
     ya pago no recibe nada.

     Lo que se abre es acotado a eso: escribir los datos de la factura que el
     pedido ya determina --fecha, talonario, vendedor-- y validarla. No se
     permite borrar, ni modificar facturas ajenas, ni tocar asientos.

     EL RIESGO QUE ESTO TRAE, ESCRITO PARA QUE NO SE OLVIDE: una factura
     validada consume un numero del timbrado y es un documento fiscal. Si
     alguna vez este codigo factura algo que no correspondia, no se borra: hay
     que emitir una nota de credito. Por eso cada paso de puenteCobrarYFacturar_
     comprueba el estado antes de avanzar. */
  'account.move':           ['search_read', 'read', 'write', 'action_post', 'onchange'],

  /* El asistente del boton "Crear factura" de la orden de venta. Hace falta
     porque _create_invoices() empieza con guion bajo y Odoo bloquea los
     metodos privados desde afuera. */
  'sale.advance.payment.inv': ['create', 'create_invoices'],

  /* El asistente del boton "Registrar pago" de la factura. */
  'account.payment.register': ['create', 'action_create_payments'],
  /* 'write' se sumo el 23/10/2026 para escribirle al pago los datos del
     voucher --autorizacion, boleta, marca-- que el asistente no traslada
     porque alla los campos se llaman distinto. */
  'account.payment':          ['search_read', 'write'],
  'sale.order.line':        ['create', 'search_read'],
  /* EL STOCK DE CADA GIMNASIO  ·  29/10/2026
     ------------------------------------------------------------------------
     Para los stands: la pagina del QR muestra SOLO lo que hay en el almacen
     de ese gimnasio, y para saberlo hay que leer las existencias por
     ubicacion. El sync de precios no sirve: trae qty_available, que es el
     total de la empresa, y mostraria en Luque un producto que esta en
     Lambare.

     SOLO LEER, Y ES IMPORTANTE QUE SIGA ASI. Escribir un stock.quant es
     hacer un ajuste de inventario: cambia las existencias sin dejar un
     movimiento que explique por que. Eso se hace en Odoo, con una persona
     que responde por el numero, nunca desde la web.

     stock.warehouse tambien solo lectura: se usa para saber que ubicacion
     raiz tiene cada almacen y buscar los quants adentro. */
  'stock.quant':            ['search_read'],
  'stock.warehouse':        ['search_read'],
  'product.product':        ['search_read', 'search_count'],
  'product.template':       ['search_read'],
  'product.pricelist':      ['search_read'],
  'product.pricelist.item': ['search_read'],
  'res.company':            ['search_read'],
  /* Solo LEER. Se usa para encontrar el id de "Contado" y ponerlo en el
     presupuesto. Crear o editar un termino de pago es contabilidad. */
  'account.payment.term':   ['search_read'],
  /* Los cupones de convenio con gimnasios. Solo LEER: los programas los
     arma Vitalica en Odoo, el puente nada mas los copia para que la web
     pueda validar un codigo sin salir a Odoo en cada tecla. */
  'loyalty.rule':           ['search_read'],
  'loyalty.program':        ['search_read'],
  /* EL ASISTENTE DEL CUPON  ·  21/10/2026
     Es el mismo que usa el boton "Codigo de cupon" de la cotizacion. Se le
     crea una fila con el pedido y el codigo, se llama action_apply y Odoo
     hace el resto: carga la regla, dispara la regla 57 y esta pone el 10%,
     la direccion, la modalidad, el almacen y el delivery.

     Es la unica forma de que el descuento quede ATADO AL PROGRAMA del
     gimnasio. Una linea negativa puesta a mano da el mismo total y deja la
     venta sin atribuir: el tablero de comisiones no la ve y el gimnasio no
     cobra. */
  'sale.loyalty.coupon.wizard': ['create', 'action_apply'],
};

/* --------------------------------------------------------------------------
   SOLO VITALICA.

   Este Odoo tiene dos empresas: CAMPING 44 SA (1) y VITALICA EAS (2). La web
   es de Vitalica y no tiene por qué poder tocar nada de Camping 44 — ni leer
   sus 2.000 productos de caza y pesca, ni crear un pedido contra su
   contabilidad por un company_id mal puesto.

   El puente lo fuerza de dos maneras, porque una sola no alcanza:

     1. Mete allowed_company_ids: [2] en el contexto de TODAS las llamadas.
        Eso hace que Odoo lea y escriba como si Vitalica fuera la única
        empresa que existe.

     2. Si lo que llega es un create o un write, le pisa el company_id a 2.
        Aunque del otro lado alguien mande otro número, acá se corrige.

   Es a propósito que esté acá y no en el PHP: el PHP se puede editar desde el
   hosting, este script no.
   -------------------------------------------------------------------------- */
const PUENTE_EMPRESA = 2;

/* La modalidad de entrega con la que entran los pedidos de la web. Es una de
   las opciones del campo propio de Vitalica en la cotizacion; se agrego el
   20/10/2026 porque la que ya estaba, "Pedidos E-commerce", es de otro
   e-commerce. El texto tiene que coincidir EXACTO con el de Odoo. */
const PUENTE_MODALIDAD = 'Pedidos Web Vitalica';

/* Quien se ocupa de las ventas por transferencia. Es un id y no un nombre a
   proposito: si manana Julia cambia de apellido en Odoo, esto sigue andando;
   si cambia la persona, se cambia aca y en ningun lado mas.

   CUANDO CAMBIE LA PERSONA, REVISAR QUE LA ANTERIOR NO QUEDE ARCHIVADA CON
   VENTAS ENCIMA. Odoo deja asignarle una venta a un usuario archivado sin
   avisar nada, asi que el sintoma no es un error: son pedidos en borrador
   que no mira nadie. Paso con Osmar entre que lo archivaron y el 16/12. */
const PUENTE_VENDEDOR_TRANSFERENCIA = 106;   // Maria Julia Olmedo Cuevas

/* Nombre de la hoja donde queda el registro. Se crea sola la primera vez. */
const PUENTE_HOJA = 'puente';


/* ==========================================================================
   LA ENTRADA
   ========================================================================== */

function doPost(e) {
  var t0 = Date.now();
  var entrada = {};

  try {
    entrada = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return puenteResponder_({ error: 'El cuerpo no es JSON' });
  }

  /* El secreto. Se compara con longitud fija para no filtrar por el tiempo de
     respuesta cuántos caracteres acertó quien prueba. */
  var esperado = PropertiesService.getScriptProperties().getProperty('PUENTE_SECRETO') || '';
  if (!esperado || !puenteIguales_(String(entrada.secreto || ''), esperado)) {
    puenteAnotar_('RECHAZADO', '', 'secreto incorrecto', Date.now() - t0);
    return puenteResponder_({ error: 'No autorizado' });
  }

  var params = entrada.params || {};
  var servicio = String(params.service || '');

  try {
    var resultado;

    if (servicio === 'common') {
      /* El login. No necesita lista blanca: es la puerta, y las credenciales
         las pone este script, no quien llama. Se devuelve un uid de mentira
         —siempre 1— porque del otro lado solo se usa para pasárselo de vuelta
         en la llamada siguiente, y acá el uid real lo resuelve odooUid_(). */
      odooUid_();
      resultado = 1;
      puenteAnotar_('LOGIN', '', 'ok', Date.now() - t0);

    } else if (servicio === 'object') {
      var args   = params.args || [];
      var modelo = String(args[3] || '');
      var metodo = String(args[4] || '');

      var permitidos = PUENTE_PERMITIDO[modelo];
      if (!permitidos) {
        throw new Error('El modelo "' + modelo + '" no está habilitado en el puente. ' +
                        'Si hace falta, agregalo a PUENTE_PERMITIDO.');
      }
      if (permitidos.indexOf(metodo) === -1) {
        throw new Error('El método "' + metodo + '" no está habilitado para ' + modelo + '.');
      }

      var argsOdoo = puenteSoloVitalica_(metodo, args[5] || [], modelo);
      var kwargs   = puenteContextoVitalica_(args[6] || {});

      resultado = odooCall_(modelo, metodo, argsOdoo, kwargs);
      puenteAnotar_('OK', modelo + '.' + metodo, puenteResumen_(resultado), Date.now() - t0);

    } else {
      throw new Error('Servicio no soportado: ' + servicio);
    }

    return puenteResponder_({ result: resultado });

  } catch (err) {
    /* Falla ruidoso: queda en la planilla con el error completo. Un puente que
       falla callado puede estar días sin que nadie lo note, y mientras tanto
       los pedidos no llegan a Odoo y nadie se entera. */
    puenteAnotar_('ERROR', String((params.args || [])[3] || ''), String(err.message || err),
                  Date.now() - t0);
    return puenteResponder_({ error: String(err.message || err) });
  }
}

/* Un GET sirve para ver desde el navegador que está vivo, sin tocar Odoo. */
function doGet() {
  return puenteResponder_({ result: 'El puente está publicado. Las llamadas van por POST.' });
}


/* ==========================================================================
   SOLO VITALICA
   ========================================================================== */

/* El contexto manda. Con allowed_company_ids en [2], Odoo se comporta como si
   Vitalica fuera la única empresa: las búsquedas no ven nada de Camping 44 y
   las escrituras caen donde corresponde.

   Se respeta el resto del contexto que haya mandado quien llama, pero la
   empresa la pone el puente y no se discute. */
function puenteContextoVitalica_(kwargs) {
  var k = kwargs || {};
  var ctx = k.context || {};
  ctx.allowed_company_ids = [PUENTE_EMPRESA];
  k.context = ctx;
  return k;
}

/* Y el cinturón además de los tirantes: en un create o un write, el company_id
   de los valores se fuerza a 2. El contexto ya debería alcanzar, pero un
   company_id explícito en los valores le gana al contexto, y ese es
   exactamente el error que nadie ve hasta que aparece una factura de Vitalica
   en los libros de Camping 44.

   create recibe los valores en args[0]; write los recibe en args[1], después
   de la lista de ids. Puede venir un objeto o una lista de objetos. */
function puenteSoloVitalica_(metodo, args, modelo) {
  if (metodo !== 'create' && metodo !== 'write') return args;

  /* LOS CONTACTOS NO, Y ACÁ ESTÁ EL PORQUÉ  ·  15/10/2026
     ------------------------------------------------------------------------
     La primera versión le ponía company_id = 2 a TODO, contactos incluidos.
     El primer pedido real murió así:

       'S01071' le pertenece a 'VITALICA EAS' y 'Customer'
       (Facundo Gabriel Colman Vera) le pertenece a otra empresa.

     En este Odoo la libreta de contactos es UNA SOLA para las dos empresas
     —me lo dijo Facundo y el error lo confirmó—, y las fichas quedaron
     repartidas entre la 1 y la 2 según quién cargó a quién. Clavarle la
     empresa 2 a un contacto no arregla nada: lo saca de Camping 44 y rompe
     la mitad de las fichas que ya existen.

     Un contacto compartido lleva la empresa VACÍA. Eso en Odoo significa "de
     todas", que es exactamente lo que son. Por eso res.partner queda afuera
     de esta función: su empresa la maneja puenteContactoCompartido_(). */
  if (modelo === 'res.partner') return args;

  /* EL ASISTENTE DEL CUPON TAMPOCO  ·  21/10/2026
     sale.loyalty.coupon.wizard tiene dos campos y ninguno es company_id:
     order_id y coupon_code. Clavarle la empresa lo hace reventar con "Invalid
     field". No hace falta igual: el pedido al que apunta ya es de Vitalica, y
     de ahi sale la empresa de todo lo que el asistente cree. */
  if (modelo === 'sale.loyalty.coupon.wizard') return args;

  /* Los dos asistentes de facturacion tampoco: son modelos transitorios que no
     tienen company_id, y meterselo hace que Odoo rechace la llamada entera con
     "Invalid field". La empresa ya viaja en el contexto. */
  if (modelo === 'sale.advance.payment.inv') return args;
  if (modelo === 'account.payment.register') return args;

  var i = (metodo === 'create') ? 0 : 1;
  var v = args[i];
  if (!v) return args;

  if (Array.isArray(v)) {
    for (var j = 0; j < v.length; j++) {
      if (v[j] && typeof v[j] === 'object') v[j].company_id = PUENTE_EMPRESA;
    }
  } else if (typeof v === 'object') {
    v.company_id = PUENTE_EMPRESA;
  }
  args[i] = v;
  return args;
}


/* ==========================================================================
   ODOO
   ========================================================================== */

function odooRpc_(url, params) {
  var resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: params, id: Date.now() })
  });
  var body = JSON.parse(resp.getContentText());
  if (body.error) {
    var d = body.error.data || {};
    throw new Error('Odoo ' + (d.name || 'error') + ': ' + (d.message || body.error.message));
  }
  return body.result;
}

/* El login es la llamada más cara y no cambia entre ejecuciones: se cachea. */
function odooUid_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('odoo_uid');
  if (hit) return Number(hit);

  var p = PropertiesService.getScriptProperties();
  var res = odooRpc_(p.getProperty('ODOO_URL') + '/jsonrpc', {
    service: 'common',
    method: 'login',
    args: [p.getProperty('ODOO_DB'), p.getProperty('ODOO_USER'), p.getProperty('ODOO_API_KEY')]
  });
  if (!res) throw new Error('Odoo: login rechazado — revisar la API key o la base');

  cache.put('odoo_uid', String(res), 21600);  // 6 h, el máximo de CacheService
  return res;
}

function odooCall_(model, method, args, kwargs) {
  var p = PropertiesService.getScriptProperties();
  try {
    return odooRpc_(p.getProperty('ODOO_URL') + '/jsonrpc', {
      service: 'object', method: 'execute_kw',
      args: [p.getProperty('ODOO_DB'), odooUid_(), p.getProperty('ODOO_API_KEY'),
             model, method, args, kwargs || {}]
    });
  } catch (err) {
    /* Si el uid cacheado quedó viejo, se tira y se prueba UNA vez más. Sin
       reintento infinito: si falla dos veces, falla de verdad. */
    if (String(err.message || '').match(/session|uid|Access Denied/i)) {
      CacheService.getScriptCache().remove('odoo_uid');
      return odooRpc_(p.getProperty('ODOO_URL') + '/jsonrpc', {
        service: 'object', method: 'execute_kw',
        args: [p.getProperty('ODOO_DB'), odooUid_(), p.getProperty('ODOO_API_KEY'),
               model, method, args, kwargs || {}]
      });
    }
    throw err;
  }
}


/* ==========================================================================
   EL REGISTRO EN LA PLANILLA
   ==========================================================================
   Esta es la parte que pedía Diego: poder abrir una planilla y ver qué pasó.
   Cada llamada deja una fila. Si Odoo falla, el error queda escrito ahí y no
   en un log que nadie mira.

   Nunca rompe el puente: si la planilla no se puede escribir —cuota, permisos,
   lo que sea— el pedido igual se manda a Odoo. Primero que funcione, después
   que quede anotado.
   ========================================================================== */

/* EL REGISTRO NO VA EN EL CAMINO  ·  15/10/2026
   ---------------------------------------------------------------------------
   La primera versión escribía la fila en la planilla en el momento, dentro de
   la llamada. Medido contra el puente ya publicado, con el secreto incorrecto
   —o sea sin tocar Odoo siquiera—, daba esto:

       12,5 s  ·  19,1 s  ·  49,0 s

   Todo eso era SpreadsheetApp. La web cortaba por timeout y el pedido no
   llegaba. La función que puse para que se pudiera mirar lo que pasaba era la
   que impedía que pasara.

   Ahora la línea se guarda en memoria —CacheService, que son milisegundos— y
   puenteVolcar() la pasa a la planilla cada cinco minutos, desde un disparador
   por tiempo. Diego ve lo mismo; el pedido no espera.

   Si la memoria se vacía antes del volcado se pierde alguna línea de registro.
   Es un log, no son los datos: el pedido ya está en Odoo. Preferible eso a que
   un pedido no entre porque la planilla tardó. */
function puenteAnotar_(estado, que, detalle, ms) {
  try {
    var cache = CacheService.getScriptCache();
    var buf = cache.get('puente_buffer');
    var filas = buf ? JSON.parse(buf) : [];
    filas.push([new Date().toISOString(), estado, que, String(detalle).slice(0, 300), ms + ' ms']);
    /* Tope por el límite de 100 KB por clave. Si se llena antes del volcado,
       se tiran las más viejas: las últimas son las que importan. */
    if (filas.length > 200) filas = filas.slice(-200);
    cache.put('puente_buffer', JSON.stringify(filas), 21600);
  } catch (err) { /* que no se anote nunca puede frenar un pedido */ }
}

/**
 * Pasa lo acumulado a la planilla. Lo corre un disparador por tiempo, no una
 * llamada del puente: acá sí se puede tardar, porque no hay nadie esperando.
 *
 * Se instala una sola vez con puenteCrearDisparador().
 */
function puenteVolcar() {
  var cache = CacheService.getScriptCache();
  var buf = cache.get('puente_buffer');
  if (!buf) return;

  var filas;
  try { filas = JSON.parse(buf); } catch (e) { cache.remove('puente_buffer'); return; }
  if (!filas.length) return;

  /* Se vacía ANTES de escribir. Si el volcado falla a mitad se pierden esas
     líneas, pero si se vaciara después, una falla las duplicaría en la próxima
     corrida y el registro mentiría. */
  cache.remove('puente_buffer');

  var hoja = puenteHoja_();
  hoja.getRange(hoja.getLastRow() + 1, 1, filas.length, 5).setValues(filas);
}

/** Instala el disparador que vuelca cada 5 minutos. Correr UNA sola vez. */
function puenteCrearDisparador() {
  var ya = ScriptApp.getProjectTriggers();
  for (var i = 0; i < ya.length; i++) {
    if (ya[i].getHandlerFunction() === 'puenteVolcar') {
      Logger.log('El disparador ya estaba instalado. No hago nada.');
      return;
    }
  }
  ScriptApp.newTrigger('puenteVolcar').timeBased().everyMinutes(5).create();
  Logger.log('Listo: el registro se vuelca a la planilla cada 5 minutos.');
}

function puenteHoja_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    /* Script suelto, sin planilla: se crea una la primera vez y queda
       guardada su id para las siguientes. */
    var p = PropertiesService.getScriptProperties();
    var id = p.getProperty('PUENTE_HOJA_ID');
    if (id) {
      ss = SpreadsheetApp.openById(id);
    } else {
      ss = SpreadsheetApp.create('Vitalica · puente a Odoo');
      p.setProperty('PUENTE_HOJA_ID', ss.getId());
    }
  }
  var h = ss.getSheetByName(PUENTE_HOJA);
  if (!h) {
    h = ss.insertSheet(PUENTE_HOJA);
    h.appendRow(['Cuándo', 'Estado', 'Qué', 'Detalle', 'Tardó']);
    h.setFrozenRows(1);
  }
  return h;
}

/* Un resumen corto del resultado: en la planilla interesa "creó el id 4821",
   no el objeto entero. */
function puenteResumen_(r) {
  if (r === null || r === undefined) return '';
  if (typeof r === 'number' || typeof r === 'boolean') return String(r);
  if (Array.isArray(r)) return r.length + ' registro(s)';
  return 'ok';
}


/* ==========================================================================
   AYUDANTES
   ========================================================================== */

function puenteResponder_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* Comparación de largo fijo: así el tiempo de respuesta no delata cuántos
   caracteres del secreto acertó quien está probando. */
function puenteIguales_(a, b) {
  if (a.length !== b.length) return false;
  var r = 0;
  for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}


/* ==========================================================================
   LA COLA DE PEDIDOS  ·  15/10/2026
   --------------------------------------------------------------------------
   Esta es la parte que de verdad importa, y va al revés que el resto: acá
   Apps Script NO espera a que lo llamen, va a buscar.

   El motivo está medido. Una llamada al puente tarda entre 4 y 14 segundos
   sin forma de predecir cuál toca:

       4,0 s   14,4 s   11,5 s   13,1 s   4,4 s

   Un cliente apretando "comprar" no puede quedar esperando eso, y el hosting
   corta las conexiones salientes largas. Entonces la web guarda el pedido —eso
   tarda milisegundos y nunca falla— y esto lo viene a buscar cada cinco
   minutos.

   Nadie espera. Si Odoo está caído, el pedido queda en la cola y entra en la
   pasada siguiente. Si Google tarda quince segundos, no se entera nadie.

   Se instala con puenteCrearDisparadorPedidos(), una sola vez.
   ========================================================================== */

/* El presupuesto se crea en estado borrador, NO confirmado. Es a propósito y
   es la misma regla que ya tenía el sitio: la web no sabe si hay stock de esa
   variante ni si el cliente va a pagar. Un vendedor lo confirma y recién ahí
   pasa a pedido de venta. */
function puenteEmpujarPedidos() {
  var p = PropertiesService.getScriptProperties();
  var url = p.getProperty('WEB_COLA_URL');       // https://vitalica.com.py/api/cola.php
  var sec = p.getProperty('PUENTE_SECRETO');
  if (!url || !sec) {
    Logger.log('Faltan WEB_COLA_URL o PUENTE_SECRETO en las propiedades del script.');
    return;
  }

  /* Logger.log ADEMÁS de la planilla, y no en vez de.

     La planilla es para Diego: ahí quedan los pedidos y los errores. El
     Logger es para quien corre esto a mano desde el editor, que necesita ver
     qué pasó AHORA, incluso cuando no pasó nada. Sin estas líneas, correr la
     función con la cola vacía mostraba "Se completó la ejecución" y nada más,
     y no había forma de distinguir "no había pedidos" de "no llegué a la
     web". */
  Logger.log('Preguntando a ' + url);

  var pend = puenteWebPost_(url, { secreto: sec, accion: 'pendientes' });
  if (!pend || !pend.ok) {
    var detalle = 'No se pudo leer la cola: ' + JSON.stringify(pend);
    puenteAnotar_('ERROR', 'cola', detalle, 0);
    Logger.log(detalle);
    return;
  }

  Logger.log('Pedidos esperando: ' + pend.pedidos.length);
  if (!pend.pedidos.length) {
    Logger.log('No hay pedidos nuevos para mandar.');
  }

  /* OJO CON EL `return` QUE HABÍA ACÁ  ·  19/10/2026
     ----------------------------------------------------------------------
     Cuando no había pedidos nuevos esta función se iba, y como la vuelta
     -puenteTraerEstados_- está al final, no se ejecutaba nunca. Lo normal es
     que no haya pedidos nuevos: o sea que la vuelta solo corría en el minuto
     exacto en que alguien compraba.

     Resultado: S01093 se confirmó, se entregó y se facturó en Odoo, y el
     panel de la web siguió diciendo "Nuevo".

     Las dos mitades son independientes y las dos tienen que correr siempre.
     Por eso ahora el bucle se saltea solo si no hay nada, en vez de cortar
     la función entera. */
  /* Si alguno fue retiro en el gimnasio, al final se vuelve a sincronizar el
     stock de los stands. Ver el porque abajo del bucle. */
  var huboRetiroEnGimnasio = false;

  for (var i = 0; i < pend.pedidos.length; i++) {
    var ped = pend.pedidos[i];
    var t0 = Date.now();
    try {
      var id = puenteCrearPedidoEnOdoo_(ped);

      /* El id que devuelve create() es el número interno de la base —22993— y
         nadie busca por ese número: en Odoo se busca por S01073. Una llamada
         más para leer el nombre y que el registro diga algo que se pueda usar.
         La primera vez puse solo el id y Facundo lo buscó sin encontrarlo. */
      var nombre = '' + id;
      try {
        var r = odooCall_('sale.order', 'search_read', [[['id', '=', id]]],
                          puenteContextoVitalica_({ fields: ['name'], limit: 1 }));
        if (r && r.length) nombre = r[0].name;
      } catch (e) { /* si falla, queda el id: no vale perder el pedido por esto */ }

      /* El nombre viaja a la web para que el panel lo muestre: el vendedor
         busca S01073 en Odoo, no 22993. */
      puenteWebPost_(url, { secreto: sec, accion: 'hecho', numero: ped.numero,
                            odoo_id: id, odoo_nombre: nombre });
      if (String(ped.entregaTipo || '') === 'gimnasio') huboRetiroEnGimnasio = true;

      puenteAnotar_('PEDIDO', ped.numero, 'creado en Odoo como ' + nombre, Date.now() - t0);
      Logger.log('  ' + ped.numero + ' → ' + nombre + ' en Odoo');

      /* --- Y si vino pagado con tarjeta, se factura y se cobra -------------
         EL ORDEN IMPORTA: el 'hecho' de arriba ya se mando. Si la facturacion
         falla, el pedido NO vuelve a la cola, y eso es a proposito: volver
         significaria crear la venta de nuevo en Odoo, y tendriamos dos
         cotizaciones del mismo pedido para arreglar a mano.

         Un pedido creado y sin facturar se arregla con dos clicks en Odoo. Dos
         pedidos duplicados, no. */
      if (String(ped.pagoId || '') === 'tarjeta') {
        var tf = Date.now();
        try {
          var resultado = puenteCobrarYFacturar_(id, ped);
          puenteAnotar_('FACTURA', ped.numero, resultado, Date.now() - tf);
          Logger.log('    facturado: ' + resultado);
        } catch (ef) {
          var mf = String(ef.message || ef);
          puenteAnotar_('ERROR', ped.numero,
            'El pedido entro a Odoo como ' + nombre + ' pero NO se facturo: ' + mf +
            ' — hay que terminarlo a mano', Date.now() - tf);
          Logger.log('    NO SE FACTURO: ' + mf);

          /* Y SE LE AVISA A ALGUIEN  ·  30/10/2026
             ----------------------------------------------------------------
             Hasta hoy esto terminaba aca: el renglon rojo en la planilla y el
             Logger. Las dos cosas hay que ir a mirarlas. El 29/10 se cobro un
             pedido que no se facturo y nos enteramos al dia siguiente,
             buscandolo.

             Un pedido cobrado que no se factura tiene que gritar. El correo
             lo manda la web --ahi estan el SMTP y la lista de destinatarios,
             y una segunda lista aca seria otra cosa que queda vieja--, asi
             que lo unico que hace el puente es contarselo.

             Va dentro de su propio try: si avisar falla, el pedido siguiente
             tiene que procesarse igual. Lo peor que puede pasar es quedarnos
             sin el aviso, y para eso esta el corte de dos veces al dia. */
          try {
            puenteWebPost_(url, { secreto: sec, accion: 'sin_factura',
                                  numero: ped.numero, nota: mf,
                                  odoo_nombre: nombre });
          } catch (ea) {
            Logger.log('    (ademas, no se pudo avisar: ' + ea + ')');
          }
        }
      }
    } catch (err) {
      var msg = String(err.message || err);
      puenteWebPost_(url, { secreto: sec, accion: 'error', numero: ped.numero, nota: msg });
      puenteAnotar_('ERROR', ped.numero, msg, Date.now() - t0);
      Logger.log('  ' + ped.numero + ' FALLÓ: ' + msg);
    }
  }
  Logger.log('Listo.');

  /* EL STOCK DEL GIMNASIO SE REFRESCA AHORA, NO DENTRO DE QUINCE MINUTOS
     ------------------------------------------------------------------------
     Recien se creo una venta que reserva mercaderia en el almacen de un
     gimnasio. Hasta que el sync de stands vuelva a correr, la web sigue
     ofreciendo esas unidades: es justo la ventana por la que entro el segundo
     pedido de Flex Xplode, cuatro minutos despues del primero.

     Del lado de la web eso ya lo tapa el apartado de api/pedido.php, que
     descuenta en el momento. Esto es la otra mitad: en cuanto Odoo tiene la
     reserva de verdad, el archivo publicado la refleja y el apartado se
     puede soltar sin que el descuento se cuente dos veces.

     Se dispara SOLO cuando hubo un pedido de gimnasio --son pocos por dia--
     asi que no cambia en nada el gasto del script, y por eso no hizo falta
     bajar el disparador de quince minutos y arriesgar la cuota diaria de
     Apps Script, de la que tambien vive el empuje de pedidos.

     Va en su propio try: el stock es un aviso, los pedidos son la plata. */
  if (huboRetiroEnGimnasio) {
    try {
      puenteSyncStockStands();
    } catch (e) {
      puenteAnotar_('AVISO', 'stock stands',
        'No se pudo refrescar el stock despues de un pedido de gimnasio: ' +
        String(e.message || e), 0);
    }
  }

  /* Y antes de irse, la vuelta: qué pasó en Odoo con los que ya mandamos. */
  puenteTraerEstados_(url, sec);
}


/* ==========================================================================
   LA VUELTA  ·  19/10/2026
   --------------------------------------------------------------------------
   Hasta hoy esto iba en un solo sentido. El pedido llegaba a Odoo, Ilana
   confirmaba la cotización, pasaba a "Orden de venta"... y el panel de la web
   seguía diciendo "Nuevo". El cliente, en "Tus pedidos", también.

   Ahora en la misma pasada se pregunta por los que ya están en Odoo y no
   terminaron, y si cambiaron, se le avisa a la web.

   Va dentro del mismo disparador a propósito: un segundo disparador es otra
   cosa que configurar, que se olvida, y que un día alguien borra sin saber
   qué hacía.
   ========================================================================== */

/* De los tres campos de Odoo al único estado que maneja el panel.
   El orden de las comprobaciones importa: cancelado gana sobre todo, y la
   entrega gana sobre la confirmación. */
function puenteEstadoWeb_(o) {
  if (o.state === 'cancel') return 'cancelado';

  if (o.state === 'sale') {
    if (o.delivery_status === 'full')    return 'entregado';
    if (o.delivery_status === 'started' ||
        o.delivery_status === 'partial') return 'enviado';
    return 'confirmado';
  }

  /* 'sent' es cotización enviada al cliente: alguien ya lo contactó. */
  if (o.state === 'sent') return 'contactado';

  /* draft y to_approve_manager no mueven nada: el pedido todavía no se
     confirmó y el panel puede estar más adelantado por trabajo del vendedor. */
  return '';
}

function puenteTraerEstados_(url, sec) {
  var r = puenteWebPost_(url, { secreto: sec, accion: 'seguimiento' });
  if (!r || !r.ok || !r.pedidos || !r.pedidos.length) return;

  /* Una sola llamada a Odoo para todos, no una por pedido. */
  var ids = r.pedidos.map(function (p) { return Number(p.odoo_id); });
  var enOdoo = odooCall_('sale.order', 'search_read', [[['id', 'in', ids]]],
                 puenteContextoVitalica_({
                   fields: ['id', 'name', 'state', 'delivery_status', 'invoice_ids'] }));

  var porId = {};
  for (var i = 0; i < enOdoo.length; i++) porId[enOdoo[i].id] = enOdoo[i];

  /* LAS FACTURAS, EN UNA SOLA LLAMADA  ·  19/10/2026
     ----------------------------------------------------------------------
     Se juntan los ids de factura de TODOS los pedidos y se piden de una vez,
     en vez de una llamada por pedido. Con cuarenta pedidos serían cuarenta
     llamadas a Odoo por minuto, y Apps Script tiene seis minutos por
     ejecución.

     Solo se piden las de los pedidos que todavía no tienen factura guardada:
     una vez que está, no cambia. */
  var faltaFactura = {};
  var idsFactura = [];
  for (var k = 0; k < r.pedidos.length; k++) {
    if (r.pedidos[k].factura) continue;                 // ya la tiene
    var oo = porId[Number(r.pedidos[k].odoo_id)];
    if (!oo || !oo.invoice_ids || !oo.invoice_ids.length) continue;
    faltaFactura[r.pedidos[k].numero] = oo.invoice_ids[0];
    idsFactura.push(oo.invoice_ids[0]);
  }

  var porFactura = {};
  if (idsFactura.length) {
    /* 'posted' = asentada. Una factura en borrador todavía no existe para la
       DNIT y no tiene CDC: mandarla sería darle al cliente un número que
       puede cambiar. */
    var facturas = odooCall_('account.move', 'search_read',
      [[['id', 'in', idsFactura], ['state', '=', 'posted']]],
      puenteContextoVitalica_({ fields: ['id', 'name', 'cdc'] }));
    for (var m = 0; m < facturas.length; m++) porFactura[facturas[m].id] = facturas[m];
  }

  var cambios = 0;
  for (var j = 0; j < r.pedidos.length; j++) {
    var ped = r.pedidos[j];
    var o = porId[Number(ped.odoo_id)];
    if (!o) continue;

    var nuevo = puenteEstadoWeb_(o);

    /* La factura de este pedido, si la encontramos recién. */
    var fac = porFactura[faltaFactura[ped.numero]] || null;

    /* Se manda si cambió el estado O si hay factura nueva. Un pedido ya
       entregado puede facturarse después, y esa factura tiene que llegar
       igual aunque el estado no se mueva. */
    if ((!nuevo || nuevo === ped.estado) && !fac) continue;

    var carga = { secreto: sec, accion: 'estado', numero: ped.numero,
                  estado: nuevo || ped.estado };
    if (fac) {
      carga.factura = fac.name;
      carga.factura_cdc = fac.cdc || '';
    }

    var resp = puenteWebPost_(url, carga);
    /* La web puede rechazar el cambio de estado por no ir para atrás: eso no
       es un error, y la factura se guarda igual. */
    if (resp && resp.ok) {
      if (resp.cambio) {
        cambios++;
        puenteAnotar_('ESTADO', ped.numero, o.name + ': ' + ped.estado + ' → ' + nuevo, 0);
        Logger.log('  ' + ped.numero + ' (' + o.name + '): ' + ped.estado + ' → ' + nuevo);
      }
      if (fac) {
        puenteAnotar_('FACTURA', ped.numero, fac.name, 0);
        Logger.log('  ' + ped.numero + ' → factura ' + fac.name);
      }
    }
  }
  if (cambios) Logger.log('Estados actualizados: ' + cambios);
}

/** Arma el presupuesto en Odoo y devuelve su id. */
/**
 * ¿El código de este pedido es un cupón de convenio con un gimnasio?
 *
 * Se pregunta A ODOO y no a lo que mandó la web, aunque la web ya lo sabe. Es
 * a propósito: Odoo es donde el programa existe de verdad, donde está el 10%,
 * la sucursal y el almacén, y donde la regla 57 va a actuar. Si alguien archiva
 * un programa o le cambia el código, acá se entera en el mismo momento; si
 * confiáramos en la copia de la web, seguiríamos aplicando un cupón que allá ya
 * no existe.
 *
 * Es el mismo dominio que usa puenteSyncCupones() y el mismo que recomienda
 * TI-0067: lo que distingue a un cupón de gimnasio de los otros programas es
 * tener "Sucursal de entrega" cargada.
 *
 * Devuelve { programa, nombre } o null.
 */
/**
 * El programa de convenio de un gimnasio, buscado POR NOMBRE.
 *
 * Hermano de puenteCuponDeGimnasio_(), que busca por codigo. Este existe
 * para los pedidos que piden entrega en el gimnasio SIN cupon: ahi lo unico
 * que tenemos es el nombre que la web guardo en la cuenta del cliente.
 *
 * Usa EL MISMO dominio que el sync de cupones --programa de Vitalica, activo,
 * con "Sucursal de entrega" cargada-- asi que no puede devolver un programa
 * que la web no considere de convenio.
 *
 * El nombre se compara sin el sufijo " · Miembros" / " · Staff", que es el
 * mismo recorte que hace puenteSyncCupones() antes de mandarle el nombre a la
 * web. Por eso lo que llega de la web coincide con lo que hay aca.
 *
 * Devuelve { programa, nombre, almacen } o null. Si el programa no tiene
 * almacen cargado devuelve null a proposito: sin almacen no aporta nada y es
 * preferible que el pedido siga el camino de siempre.
 */
function puenteGimnasioPorNombre_(nombre) {
  var n = String(nombre || '').trim();
  if (!n) return null;

  var reglas = odooCall_('loyalty.rule', 'search_read',
    [[['mode', '=', 'with_code'],
      ['program_id.company_id', '=', PUENTE_EMPRESA],
      ['program_id.active', '=', true],
      ['program_id.x_studio_sucursal_de_entrega', '!=', false]]],
    puenteContextoVitalica_({ fields: ['program_id'], limit: 200 }));

  var ids = [];
  for (var i = 0; i < reglas.length; i++) {
    var pid = Array.isArray(reglas[i].program_id) ? reglas[i].program_id[0] : 0;
    if (pid && ids.indexOf(pid) === -1) ids.push(pid);
  }
  if (!ids.length) return null;

  var prog = odooCall_('loyalty.program', 'read',
    [ids, ['id', 'name', 'x_studio_almacen_del_gimnasio']],
    puenteContextoVitalica_({}));

  for (var j = 0; j < prog.length; j++) {
    var limpio = String(prog[j].name || '')
      .replace(/\s*\u00b7\s*(Miembros|Staff)\s*$/i, '').trim();
    if (limpio.toLowerCase() !== n.toLowerCase()) continue;
    var alm = Array.isArray(prog[j].x_studio_almacen_del_gimnasio)
      ? prog[j].x_studio_almacen_del_gimnasio[0] : 0;
    if (alm) return { programa: prog[j].id, nombre: limpio, almacen: alm };
  }
  return null;
}

function puenteCuponDeGimnasio_(codigo) {
  var cod = String(codigo || '').toUpperCase().trim();
  if (!cod) return null;

  var r = odooCall_('loyalty.rule', 'search_read',
    [[['code', '=', cod],
      ['mode', '=', 'with_code'],
      ['program_id.company_id', '=', PUENTE_EMPRESA],
      ['program_id.active', '=', true],
      ['program_id.x_studio_sucursal_de_entrega', '!=', false]]],
    puenteContextoVitalica_({ fields: ['code', 'program_id'], limit: 1 }));

  if (!r || !r.length || !Array.isArray(r[0].program_id)) return null;

  /* EL ALMACEN DEL GIMNASIO  ·  02/11/2026
     Hace falta una segunda consulta: search_read sobre loyalty.rule no puede
     traer un campo del programa --'program_id.x_studio_almacen_del_gimnasio'
     sirve para filtrar, no para leer--. Son los 14 programas de convenio y
     los 14 lo tienen cargado, verificado el 02/11.

     Si algun dia falta, se devuelve 0 y el pedido sale igual del deposito por
     defecto. Perder una venta porque a un programa le falta un campo seria
     peor que despachar desde donde se despachaba hasta ayer. */
  var alm = 0;
  try {
    var pr = odooCall_('loyalty.program', 'read',
      [[r[0].program_id[0]], ['x_studio_almacen_del_gimnasio']],
      puenteContextoVitalica_({}));
    if (pr && pr.length && Array.isArray(pr[0].x_studio_almacen_del_gimnasio)) {
      alm = pr[0].x_studio_almacen_del_gimnasio[0];
    }
  } catch (e) { /* el cupon vale igual; solo no sabremos de que deposito sale */ }

  return {
    programa: r[0].program_id[0],
    nombre:   String(r[0].program_id[1] || ''),
    almacen:  alm
  };
}

/**
 * Aplica el código como lo aplica el botón "Código de cupón" de la cotización,
 * y después comprueba que haya quedado bien.
 *
 * POR QUÉ NO ALCANZA CON CREAR Y LISTO  ·  TI-0067, sección 9
 * -----------------------------------------------------------
 * El 21/10 un vendedor con permiso "solo sus documentos" cargó GTCMAR y el
 * pedido quedó con el 10% en Gs. 0 y el delivery "sin costo" en Gs. 20.000. Con
 * usuario administrador no se reproduce —cinco pruebas— y la causa no se
 * encontró. Lo que sí se sabe es cómo se arregla: volver a llamar al botón
 * "Promociones" (action_open_reward_wizard), que recalcula.
 *
 * Así que acá se aplica, se lee el resultado, y si el descuento quedó en cero
 * se reintenta una vez. Dos cosas que no se hacen: no se escribe la línea a
 * mano —eso la desata del programa y el gimnasio pierde la comisión— y no se
 * reintenta en bucle: si después del segundo intento sigue en cero, el pedido
 * queda anotado para que alguien lo mire, con el número a la vista.
 *
 * Devuelve el descuento que quedó, en guaraníes y positivo. 0 si no se logró.
 */
/**
 * Este pedido trae un cupon que NO descuenta nada, por estar todo en promocion?
 *
 * La web manda baseCupon: la parte del subtotal sobre la que corrio el cupon.
 * Si es menor que el subtotal, hubo una promocion de por medio; si ademas el
 * descuento quedo en cero, es que TODO el pedido estaba en promocion y el
 * cupon no tenia sobre que aplicarse.
 *
 * Importa por lo que se hace despues: en ese caso no se aplica la recompensa.
 * Aplicarla descontaria sobre un precio que ya tiene el 25% adentro, y la
 * factura de Odoo dejaria de coincidir con lo que cobro Bancard.
 *
 * Un pedido MEZCLADO --algo en promocion y algo no-- devuelve false y sigue
 * el camino de siempre: ahi el cupon si descuenta, sobre lo que quedo afuera,
 * y Odoo recalcula la linea al confirmar hasta el mismo numero.
 *
 * Un pedido viejo, de antes de que la web mandara baseCupon, tambien devuelve
 * false: sin el dato no se cambia el comportamiento.
 */
function puenteCuponSinDescuentoExtra_(ped) {
  if (!ped || !ped.cupon) return false;
  var base = Number(ped.baseCupon);
  var sub  = Number(ped.subtotal);
  if (!isFinite(base) || !isFinite(sub) || sub <= 0) return false;
  if (base >= sub) return false;                       // no hubo promocion
  return Math.round(Number(ped.descuento) || 0) === 0; // y no descuento nada
}

function puenteAplicarCuponGym_(pedidoId, codigo, programaId) {
  var ctx = puenteContextoVitalica_({});

  function aplicar() {
    var w = odooCall_('sale.loyalty.coupon.wizard', 'create',
      [{ order_id: pedidoId, coupon_code: String(codigo).toUpperCase() }], ctx);
    /* action_apply devuelve la acción del popup "Recompensas disponibles",
       que viene vacío porque la regla 57 ya aplicó el 10%. Se ignora: es
       normal, lo dice el documento. */
    try { odooCall_('sale.loyalty.coupon.wizard', 'action_apply', [[w]], ctx); }
    catch (e) { /* el popup puede fallar; lo que importa es el pedido */ }
  }

  function descuentoActual() {
    /* SE FILTRA ACA Y NO EN LA CONSULTA  ·  corregido el 21/10/2026
       --------------------------------------------------------------
       La primera version ponia ['is_reward_line','=',true] en el dominio. No
       sirve: ese campo NO esta almacenado en Odoo (store = false), y un filtro
       sobre un campo asi no da error --seria lo mejor-- sino que se IGNORA en
       silencio. La consulta devolvia las cuatro lineas del pedido y la suma
       daba 363.000: los 330.000 del producto mas los 33.000 del descuento.

       Y eso no era solo un numero feo en el registro. De este valor depende el
       reintento de abajo: con 363.000 nunca es cero, asi que el caso S01148
       --el descuento que queda en Gs. 0-- no se habria detectado jamas. El
       arreglo se habria quedado sin disparar justo el dia que hiciera falta.

       Leer el campo si funciona; lo que no funciona es buscarlo. Asi que se
       traen todas las lineas y se filtra en el puente. */
    var ls = odooCall_('sale.order.line', 'search_read',
      [[['order_id', '=', pedidoId]]],
      puenteContextoVitalica_({ fields: ['price_unit', 'is_reward_line'] }));

    var total = 0;
    for (var i = 0; i < ls.length; i++) {
      if (ls[i].is_reward_line === true) total += Math.abs(Number(ls[i].price_unit) || 0);
    }
    return Math.round(total);
  }

  aplicar();
  var desc = descuentoActual();

  if (!desc) {
    /* El caso S01148. Se reintenta UNA vez con el botón Promociones. */
    try { odooCall_('sale.order', 'action_open_reward_wizard', [[pedidoId]], ctx); }
    catch (e) { /* si el metodo no esta disponible, se sigue igual */ }
    desc = descuentoActual();
    puenteAnotar_(desc ? 'AVISO' : 'ERROR', 'sale.order',
      'El cupon ' + codigo + ' quedo en 0 y se reintento; ' +
      (desc ? 'ahora da ' + desc : 'SIGUE EN 0, hay que mirarlo a mano') +
      ' (pedido ' + pedidoId + ')', 0);
  }

  return desc;
}

/* ============================================================================
   DE PEDIDO PAGADO A FACTURA COBRADA  ·  23/10/2026
   ----------------------------------------------------------------------------
   Cuando el pedido se pago con tarjeta, la plata ya entro antes de que este
   pedido llegara a Odoo. Entonces no hay nada que decidir: se confirma, se
   factura, se valida y se le asocia el cobro.

   POR QUE SE AUTOMATIZA HASTA EL FINAL Y NO HASTA LA MITAD: SIFEN le manda al
   cliente su factura electronica a las 4 horas de validada. Si nadie valida,
   el cliente que ya pago no recibe nada. Esa fue la razon de Facundo para
   pedir el circuito completo, y es buena.

   LO QUE ESTO CUESTA, DICHO SIN ADORNOS: una factura validada consume un
   numero del timbrado y es un documento fiscal. Si alguna vez factura algo que
   no correspondia, no se borra; hay que emitir una nota de credito. Por eso
   cada paso mira el estado antes de avanzar, y por eso nada de esto corre si
   el pedido no viene con pago confirmado.

   LAS DECISIONES YA TOMADAS (23/10/2026, con Facundo):
     serie      001-001, talonario 44 "VITALICA - FACTURA 001 (Consumidor
                Final)", vaya el pedido a domicilio o lo retiren
     equipo     "Sin Comisiones" (30). Propuse "E-commerce" para separar el
                origen de la politica de comision y eligio este.
     vendedor   el usuario con el que entra el puente
     diario     99 tarjetas de credito / 100 de debito, segun lo que diga
                Bancard. Son los mismos que usa el equipo en el mostrador.
   ============================================================================ */

/* Los ids salen de Odoo y estan escritos aca a proposito: si alguien los
   cambia alla, queremos que esto falle con un error legible y no que elija
   solo otro talonario o entre en otro diario. */
const FACT_TALONARIO   = 44;    // VITALICA - FACTURA 001 (Consumidor Final) -> 001-001
const FACT_EQUIPO      = 30;    // Sin Comisiones
const FACT_DIARIO_CRED = 99;    // Diario de Tarjetas de Credito
const FACT_DIARIO_DEB  = 100;   // Diario de Tarjetas de Debito
const FACT_DIARIO_QR_DEB = 145;   // Diario QR Bancard Debito (QR sin tarjeta, 23/11/2026)


/* La marca que manda Bancard, traducida al desplegable de Odoo.

   Bancard la manda como texto libre --"VISA -", "MASTERCARD", a veces con
   espacios o guiones-- y Odoo espera un codigo:

     1 Visa   2 Mastercard   3 American Express   4 Maestro
     5 Panal  6 Cabal        99 Otro

   Ante la duda devuelve 'Otro' y no una marca equivocada: un cobro que dice
   "Otro" se corrige mirando el voucher; uno que dice "Visa" cuando era Cabal
   nadie lo revisa porque no parece un error. */
function puenteMarcaDeTarjeta_(marca) {
  var m = String(marca || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!m) return '99';
  if (m.indexOf('VISA') === 0)    return '1';
  if (m.indexOf('MASTER') === 0)  return '2';
  if (m.indexOf('AMERICAN') === 0 || m.indexOf('AMEX') === 0) return '3';
  if (m.indexOf('MAESTRO') === 0) return '4';
  if (m.indexOf('PANAL') === 0)   return '5';
  if (m.indexOf('CABAL') === 0)   return '6';
  return '99';
}

/**
 * QUE PRODUCTO DE ENVIO VA EN LA LINEA  ·  04/11/2026
 * ---------------------------------------------------------------------------
 * Lo pidio Facundo el 04/11: un envio a Gran Asuncion tiene que facturarse
 * como punto a punto, no como delivery comun. Son dos productos distintos de
 * Odoo, no dos precios del mismo:
 *
 *   [DELIVERY VITALICA]  id 25092  "Delivery"       lista 20.000
 *   [1000]               id 25574  "Delivery PaP"   lista 30.000
 *
 * El interior sigue con el delivery comun. No es una decision mia: a Facundo
 * le hablaron de Gran Asuncion y nada mas, y cambiar el interior "por
 * simetria" seria inventar una regla que nadie dio.
 *
 * El precio se sigue pisando con lo que cobro la web --30.000 Gran Asuncion,
 * 40.000 interior-- igual que antes. Manda el sitio, que es lo que el cliente
 * vio y pago. Que el PaP tenga 30.000 de lista y Gran Asuncion cobre 30.000
 * es una coincidencia comoda, no algo en lo que apoyarse: si manana el sitio
 * sube el envio, la factura tiene que salir por lo nuevo.
 *
 * CON CUPON DE GIMNASIO ESTO NO CORRE. Ahi no mandamos linea de envio: la
 * pone la regla 57 de Odoo. Ver el bloque de arriba.
 */
function puenteProductoDeEnvio_(entrega) {
  return String(entrega || '') === 'gran-asuncion' ? '1000' : 'DELIVERY VITALICA';
}


/**
 * LA DESCRIPCION DE LA TARJETA TIENE TOPE: 20 CARACTERES  ·  04/11/2026
 * ---------------------------------------------------------------------------
 * Este campo ya rompio dos facturas, por motivos opuestos.
 *
 * El 02/11 iba VACIO y la factura 001-001-0000683 no generaba el XML. Lo
 * llene, y escribi aca que era "texto libre y cualquier cosa cierta sirve".
 * Era falso. El 04/11 la factura 001-001-0000692 volvio a caer, ahora por
 * pasarse de largo:
 *
 *   XML malformado: 'Tarjeta procesada por Bancard vPOS - Boleta 5839359199'
 *   is not a valid value of union type 'tdDesDenTarj'
 *
 * El Manual Tecnico de la DNIT, grupo E7.1.1, lo dice en una sola linea:
 *
 *   dDesDenTarj  Descripcion de denominacion de la tarjeta  A  4-20  1-1
 *
 * Alfanumerico, de 4 a 20. Ni vacio ni largo. Y para los codigos 1 a 6 el
 * manual fija el texto exacto --1= "Visa", 2= "Mastercard"...-- asi que
 * tampoco sirve inventarlo: la marca sola, sin el numero enmascarado. Ese
 * numero antes se pegaba aca y hacia 21 caracteres, uno de mas; habria
 * roto la primera factura que llegara con marca.
 *
 * El numero de boleta no se pierde: va en x_studio_nro_boleta_tarjeta, que
 * es el campo que administracion mira para cotejar el cobro.
 */
var PUENTE_DESC_TARJETA_MAX = 20;

var PUENTE_NOMBRE_TARJETA = {
  '1': 'Visa',
  '2': 'Mastercard',
  '3': 'American Express',
  '4': 'Maestro',
  '5': 'Panal',
  '6': 'Cabal'
};

function puenteDescripcionTarjeta_(ped) {
  var codigo = puenteMarcaDeTarjeta_(ped.pagoMarca);

  /* Sin marca el codigo es 99 y el texto es libre, pero con el mismo tope.
     "Bancard vPOS" dice lo unico que se sabe con certeza de ese cobro. */
  var t = PUENTE_NOMBRE_TARJETA[codigo] || 'Bancard vPOS';

  /* El corte no deberia hacer nada --ninguno de los textos de arriba llega a
     20-- y esta justamente para que siga sin hacer nada el dia que alguien
     agregue uno mas largo. */
  return t.slice(0, PUENTE_DESC_TARJETA_MAX);
}


/* ==========================================================================
   LOS DATOS DE LA TARJETA, DE UNA SOLA FUENTE  ·  02/12/2026
   --------------------------------------------------------------------------
   SIN tipo_tarjeta NO HAY FACTURA ELECTRONICA. El modulo paraguayo valida
   "tiene una denominacion de tarjeta invalida (sin valor)" y el cron "Enviar
   Facturas No Enviadas" saltea esa factura PARA SIEMPRE: no reintenta, no
   avisa, y la factura se queda fuera de SIFEN sin que nadie se entere. Es el
   peor tipo de error: silencioso y permanente.

   POR QUE HABIA DOS LUGARES Y AHORA HAY UNO
   --------------------------------------------------------------------------
   Los mismos campos se llaman distinto en el asistente de registrar pago y en
   el pago que queda creado:

       asistente                          pago creado
       x_codigo_autorizacion_tarjeta  ->  x_studio_codigo_autorizacion_tarjeta
       x_nro_boleta_tarjeta           ->  x_studio_nro_boleta_tarjeta
       tipo_tarjeta                   ->  tipo_tarjeta
       descripcion_tipo_tarjeta       ->  descripcion_tipo_tarjeta

   Por eso el codigo ya escribia los datos DOS veces: una en el asistente y
   otra sobre el pago. Pero la segunda escritura no incluia tipo_tarjeta --se
   daba por hecho que el asistente lo trasladaba-- y los dos primeros campos
   de la tabla demuestran que el asistente no traslada todo.

   Ahora los tres salen de aca y los dos caminos escriben lo mismo. Agregar un
   campo nuevo es tocar una funcion, no acordarse de dos lugares.
   ========================================================================== */
function puenteDatosTarjeta_(ped) {
  /* '99' = "Otro". puenteMarcaDeTarjeta_ ya devuelve 99 cuando no hay marca;
     el || es el cinturon sobre los tirantes, porque un '' aca es una factura
     que no sale. */
  return {
    tipo:   puenteMarcaDeTarjeta_(ped.pagoMarca) || '99',
    desc:   puenteDescripcionTarjeta_(ped),
    aut:    ped.pagoAut    ? String(ped.pagoAut)    : '',
    boleta: ped.pagoTicket ? String(ped.pagoTicket) : ''
  };
}

/** Los mismos datos, con los nombres que usa el ASISTENTE de registrar pago. */
function puenteTarjetaParaAsistente_(ped) {
  var t = puenteDatosTarjeta_(ped);
  var v = {
    tipo_tarjeta:             t.tipo,
    descripcion_tipo_tarjeta: t.desc,
    x_entidad_tarjeta:        'bancard'
  };
  if (t.aut)    v.x_codigo_autorizacion_tarjeta = t.aut;
  if (t.boleta) v.x_nro_boleta_tarjeta          = t.boleta;
  return v;
}

/** Y con los nombres que tienen esos mismos campos en el PAGO ya creado. */
function puenteTarjetaParaPago_(ped) {
  var t = puenteDatosTarjeta_(ped);
  var v = {
    tipo_tarjeta:             t.tipo,
    descripcion_tipo_tarjeta: t.desc
  };
  if (t.aut)    v.x_studio_codigo_autorizacion_tarjeta = t.aut;
  if (t.boleta) v.x_studio_nro_boleta_tarjeta          = t.boleta;
  return v;
}


function puenteCobrarYFacturar_(pedidoId, ped) {
  var ctx = puenteContextoVitalica_({});
  var hoy = Utilities.formatDate(new Date(), 'America/Asuncion', 'yyyy-MM-dd');

  /* --- 1) Confirmar ------------------------------------------------------ */
  var o = odooCall_('sale.order', 'read', [[pedidoId], ['name', 'state']], ctx)[0];
  if (o.state === 'draft' || o.state === 'sent') {
    odooCall_('sale.order', 'action_confirm', [[pedidoId]], ctx);
  }

  /* --- 2) La factura, por el asistente ------------------------------------
     _create_invoices() es privado y Odoo bloquea los metodos privados desde
     afuera. El camino publico es este asistente, el mismo que usa el boton
     "Crear factura" de la pantalla. */
  var ctxWiz = puenteContextoVitalica_({ context: {
    active_model: 'sale.order', active_ids: [pedidoId], active_id: pedidoId
  }});
  var wiz = odooCall_('sale.advance.payment.inv', 'create',
    [{ advance_payment_method: 'delivered' }], ctxWiz);
  odooCall_('sale.advance.payment.inv', 'create_invoices', [[wiz]], ctxWiz);

  var conFacturas = odooCall_('sale.order', 'read',
    [[pedidoId], ['name', 'invoice_ids', 'payment_term_id']], ctx)[0];
  if (!conFacturas.invoice_ids || !conFacturas.invoice_ids.length) {
    throw new Error('Odoo no creo la factura del pedido ' + conFacturas.name);
  }
  var facturaId = conFacturas.invoice_ids[conFacturas.invoice_ids.length - 1];

  /* --- 3) Completar lo que el pedido ya determina -------------------------
     EL TIMBRADO SE ESCRIBE A MANO, Y ESE ES EL PUNTO FINO. En la pantalla,
     elegir el talonario dispara un evento que copia el numero de timbrado y su
     vencimiento. Un write por API no dispara ningun evento, asi que la factura
     se quedaria sin timbrado: valida para Odoo, invalida para la DNIT.
     Se leen del propio talonario y se escriben. */
  var tal = odooCall_('ruc.documentos.timbrados', 'read',
    [[FACT_TALONARIO], ['name', 'fecha_final', 'suc', 'sec']], ctx)[0];

  var datos = {
    invoice_date:      hoy,
    talonario_factura: FACT_TALONARIO,
    timbrado:          tal.name,
    /* LA SUCURSAL Y LA SECUENCIA TAMBIEN  ·  23/10/2026
       Las agrego despues de que la primera prueba reventara dentro de Odoo con
       "local variable 'cdc_suc' referenced before assignment". Ese error no es
       del puente: es del modulo paraguayo armando el CDC, que lo construye con
       la sucursal y la secuencia de la factura y se encuentra con que estan
       vacias.

       Es el mismo problema que el timbrado y por el mismo motivo: en la
       pantalla las copia el evento del talonario, y un write por API no
       dispara ningun evento. Si no estan, la factura no se puede validar. */
    suc:               tal.suc,
    sec:               tal.sec,
    invoice_user_id:   odooUid_(),
    team_id:           FACT_EQUIPO
  };
  if (tal.fecha_final) datos.vencimiento_timbrado = tal.fecha_final;
  /* El termino de pago se hereda del pedido, pero se vuelve a escribir: si por
     lo que sea el pedido entro sin termino, la factura no puede quedarse sin
     uno. */
  if (conFacturas.payment_term_id) datos.invoice_payment_term_id = conFacturas.payment_term_id[0];

  odooCall_('account.move', 'write', [[facturaId], datos], ctx);

  /* --- 3b) EL NUMERO DE FACTURA SE LO PEDIMOS A ODOO  ·  23/10/2026 -------
     Escribir el talonario no alcanza. El modulo paraguayo arma el CDC
     concatenando, entre otras cosas, el numero de la factura, y si no esta
     revienta adentro de Odoo con un error que no dice nada util:

         local variable 'cdc_suc' referenced before assignment
         factura_electronica/models/invoice.py:1609 generar_codigo_control

     Ese numero lo calcula el propio modulo cuando uno elige el talonario en
     la pantalla. Nosotros escribimos por API, que no dispara eventos, asi que
     se lo pedimos explicitamente con onchange --el mismo mecanismo que usa la
     pantalla por debajo-- y escribimos lo que devuelva.

     SE LE PREGUNTA, NO SE CALCULA. Seria facil leer la ultima factura de la
     serie y sumarle uno, y seria un error grave: dos facturas con el mismo
     numero son un problema fiscal, no un bug. El que sabe cual sigue es
     Odoo. */
  var och = odooCall_('account.move', 'onchange',
    [[facturaId],
     { talonario_factura: FACT_TALONARIO },
     ['talonario_factura'],
     { nro: {}, nro_factura: {}, suc: {}, sec: {},
       timbrado: {}, vencimiento_timbrado: {} }],
    ctx);

  if (och && och.value && Object.keys(och.value).length) {
    odooCall_('account.move', 'write', [[facturaId], och.value], ctx);
  }

  /* --- 4) Validar — ACA SE EMITE ----------------------------------------- */
  var f = odooCall_('account.move', 'read', [[facturaId], ['state']], ctx)[0];
  if (f.state === 'draft') {
    odooCall_('account.move', 'action_post', [[facturaId]], ctx);
  }
  f = odooCall_('account.move', 'read',
    [[facturaId], ['name', 'state', 'amount_total', 'payment_state', 'timbrado']], ctx)[0];

  if (f.state !== 'posted') {
    throw new Error('La factura quedo en ' + f.state + ', no se cobra nada');
  }

  /* --- 5) El cobro -------------------------------------------------------
     EL MONTO SALE DE LA FACTURA, NO DEL PEDIDO WEB. Si por alguna razon Odoo
     calculo un total distinto --un redondeo, una regla de descuento-- lo que
     vale para la contabilidad es la factura. Y si no coincide con lo que
     Bancard cobro, NO se registra el pago: se deja la factura emitida sin
     cobrar y se anota, que es un caso raro para que alguien mire, y no una
     contabilidad mal hecha en silencio. */
  var cobrado = Math.round(Number(ped.total) || 0);
  var facturado = Math.round(Number(f.amount_total) || 0);

  if (cobrado > 0 && Math.abs(cobrado - facturado) > 1) {
    puenteAnotar_('AVISO', 'account.move',
      'El pedido ' + ped.numero + ' se cobro ' + cobrado + ' y la factura ' +
      f.name + ' dio ' + facturado + '. NO se registro el pago; hay que ' +
      'mirarlo a mano.', 0);
    return f.name + ' (emitida, SIN cobrar: el monto no coincide)';
  }

  /* UN COBRO SIN TARJETA NO VA A UN DIARIO DE TARJETAS  ·  30/10/2026
     ------------------------------------------------------------------------
     El 30/10 se prendio el QR en el formulario de Bancard. El manual 1.25.1
     (pagina 12) dice que 'account_debit' es "un debito en cuenta que NO
     involucra tarjeta", y que lo devuelven PIX y algunas transacciones con QR.

     Mandar eso al Diario de Tarjetas de Credito seria registrar como tarjeta
     algo que explicitamente no lo es. La plata no se pierde --la factura se
     emite igual-- pero la conciliacion no cuadra, y esa clase de error se
     descubre semanas despues, cuando alguien tiene que explicar una
     diferencia y ya nadie se acuerda de que paso.

     Entonces no se adivina: se emite la factura, NO se registra el pago, y se
     anota el motivo. Mismo criterio que dos lineas mas arriba cuando el monto
     no coincide. Una persona lo registra en el diario que corresponda --QR
     Debito 145 o QR Credito 146, que Guillermo creo el 30/10-- y listo.

     ESTO ES TEMPORAL Y SE RESUELVE SOLO CUANDO SEPAMOS LEER 'payment_origin'.
     api/bancard.php ya se lo pide a Bancard y api/bancard-confirmar.php lo
     anota entero en bancard.log. Con el primer cobro por QR que entre, el
     valor queda escrito y se puede mapear los cuatro diarios de una. */
  /* QR SIN TARJETA VA SOLO A "QR BANCARD DEBITO"  ·  23/11/2026
     ------------------------------------------------------------------------
     Antes un debito en cuenta (account_debit: QR desde la app del banco o
     PIX) se dejaba SIN cobrar para registrarlo a mano. Facundo definio el
     23/11 que va al diario QR Bancard Debito (id 145), asi que se registra
     solo, igual que una tarjeta. Asi la factura queda pagada y el envio a
     SIFEN (que solo manda las de contado ya cobradas) sale sin esperar a
     nadie.

     El tipo se normaliza porque no sabemos con que palabra exacta lo manda
     la web: se aceptan las variantes en ingles y en castellano. */
  var tipoPago = String(ped.pagoTipo || '').toLowerCase()
                   .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z_]/g, '');
  var diario;
  if (tipoPago === 'account_debit' || tipoPago === 'accountdebit' ||
      tipoPago === 'debito_en_cuenta' || tipoPago === 'debitoencuenta' ||
      tipoPago === 'qr' || tipoPago === 'pix') {
    diario = FACT_DIARIO_QR_DEB;
  } else if (tipoPago === 'debit' || tipoPago === 'debito' || tipoPago === 'td') {
    diario = FACT_DIARIO_DEB;
  } else {
    diario = FACT_DIARIO_CRED;
    /* Sin tipo, no hay forma de saber si fue debito: queda en credito (como
       siempre) pero anotado, para revisarlo contra Bancard. */
    if (!tipoPago) {
      puenteAnotar_('AVISO', 'account.payment',
        'El pedido ' + ped.numero + ' llego sin tipo de pago de Bancard ' +
        '(credito/debito/QR). Se registro en Tarjetas de Credito: revisar ' +
        'contra el portal de Bancard.', 0);
    }
  }

  /* La referencia, con el mismo formato que escribe el equipo en el mostrador:
     factura/ticket/autorizacion. Asi un cobro automatico se lee igual que uno
     hecho en caja. */
  var ref = f.name
          + '/' + (ped.pagoTicket || '-')
          + '/' + (ped.pagoAut || '-');

  var ctxPago = puenteContextoVitalica_({ context: {
    active_model: 'account.move', active_ids: [facturaId], active_id: facturaId
  }});
  /* LOS CAMPOS PROPIOS DEL COBRO CON TARJETA  ·  23/10/2026
     --------------------------------------------------------------------
     Los pidio administracion. La pantalla de registrar un pago tiene campos
     para la marca, la entidad, el codigo de autorizacion y el numero de
     boleta, y hasta ahora los llenaba una persona leyendo el voucher. Bancard
     manda esos datos --si se le piden al abrir el pago-- asi que se llenan
     solos y quedan donde administracion los busca, en vez de amontonados en
     el memo.

     El memo igual lleva la referencia completa: es el formato que ya venia
     usando el equipo, y no vamos a romper una costumbre que funciona. */
  var cobro = {
    journal_id:    diario,
    amount:        f.amount_total,
    payment_date:  hoy,
    communication: ref,
    /* 'es_tarjeta' NO se manda aunque exista: es de solo lectura, lo deduce
       Odoo del diario. El cobro PDTC/2026/00105, hecho a mano por el equipo en
       este mismo diario, lo tiene marcado sin que nadie lo tocara. Escribir un
       campo de solo lectura puede hacer fallar la creacion entera del pago, y
       perder un cobro por un campo que se llena solo seria absurdo. */
    x_entidad_tarjeta: 'bancard'
  };

  /* TODOS los campos de la tarjeta salen de una sola funcion, con los nombres
     que entiende el asistente. Ver puenteDatosTarjeta_. */
  var tarjetaWiz = puenteTarjetaParaAsistente_(ped);
  for (var kw in tarjetaWiz) {
    if (Object.prototype.hasOwnProperty.call(tarjetaWiz, kw)) cobro[kw] = tarjetaWiz[kw];
  }

  var wp = odooCall_('account.payment.register', 'create', [cobro], ctxPago);
  odooCall_('account.payment.register', 'action_create_payments', [[wp]], ctxPago);

  /* LOS DATOS DEL VOUCHER SE ESCRIBEN DE NUEVO SOBRE EL PAGO  ·  23/10/2026
     --------------------------------------------------------------------
     En el asistente esos campos se llaman x_codigo_autorizacion_tarjeta y
     x_nro_boleta_tarjeta; en el pago que queda creado se llaman
     x_studio_codigo_autorizacion_tarjeta y x_studio_nro_boleta_tarjeta.
     Nombres distintos, asi que no hay ninguna garantia de que el asistente
     los traslade: lo mas probable es que se pierdan en el camino.

     Se los vuelve a escribir sobre el pago, que es donde administracion los
     va a buscar. Si falla, se anota y no se corta: el pago ya esta hecho y
     la factura cobrada, y perder eso por un campo informativo seria un mal
     negocio. */
  var pagoCreadoId = 0;
  try {
    var creado = odooCall_('account.payment', 'search_read',
      [[['ref', '=', ref]]],
      puenteContextoVitalica_({ fields: ['id'], order: 'id desc', limit: 1 }));

    if (creado && creado.length) {
      pagoCreadoId = creado[0].id;
      /* AHORA TAMBIEN VA tipo_tarjeta. Antes no estaba: se confiaba en que el
         asistente lo trasladara, y los otros dos campos de esta misma lista
         prueban que el asistente no traslada todo. */
      odooCall_('account.payment', 'write',
                [[pagoCreadoId], puenteTarjetaParaPago_(ped)], ctx);
    } else {
      puenteAnotar_('AVISO', 'account.payment',
        'No se encontro el cobro del pedido ' + ped.numero + ' por su referencia ' +
        '"' + ref + '", asi que no se le pudieron escribir los datos de la ' +
        'tarjeta. REVISAR: sin denominacion la factura no sale a SIFEN.', 0);
    }
  } catch (e) {
    puenteAnotar_('AVISO', 'account.payment',
      'El cobro del pedido ' + ped.numero + ' quedo hecho pero sin los datos ' +
      'del voucher: ' + String(e.message || e), 0);
  }

  /* --- Y SE COMPRUEBA QUE HAYA QUEDADO  ·  02/12/2026 --------------------
     Escribir no es lo mismo que haber escrito. Este campo decide si la
     factura llega o no a SIFEN, y el modo en que falla --el cron la saltea
     callado, para siempre-- hace que nadie se entere hasta que alguien
     concilia semanas despues. Asi que se relee y, si no quedo, se reintenta
     una vez y se grita.

     Se usa search_read y no read porque la lista blanca de este puente solo
     habilita search_read y write sobre account.payment. Ver PUENTE_PERMITIDO. */
  if (pagoCreadoId) {
    try {
      var comoQuedo = odooCall_('account.payment', 'search_read',
        [[['id', '=', pagoCreadoId]]],
        puenteContextoVitalica_({ fields: ['name', 'tipo_tarjeta'], limit: 1 }))[0];

      if (!comoQuedo || !comoQuedo.tipo_tarjeta) {
        odooCall_('account.payment', 'write',
                  [[pagoCreadoId], { tipo_tarjeta: puenteDatosTarjeta_(ped).tipo }], ctx);

        var reintento = odooCall_('account.payment', 'search_read',
          [[['id', '=', pagoCreadoId]]],
          puenteContextoVitalica_({ fields: ['name', 'tipo_tarjeta'], limit: 1 }))[0];

        if (reintento && reintento.tipo_tarjeta) {
          puenteAnotar_('AVISO', 'account.payment',
            'El cobro ' + reintento.name + ' del pedido ' + ped.numero + ' quedo ' +
            'sin denominacion de tarjeta y se corrigio en el segundo intento.', 0);
        } else {
          /* ERROR y no AVISO: esta factura NO va a salir a SIFEN hasta que
             alguien le cargue la denominacion a mano. */
          puenteAnotar_('ERROR', ped.numero,
            'El cobro de la factura ' + f.name + ' quedo SIN denominacion de ' +
            'tarjeta y no se pudo corregir. La factura no va a salir a SIFEN: ' +
            'hay que abrir el pago en Odoo y cargarle "Denominacion de la ' +
            'tarjeta" a mano.', 0);
        }
      }
    } catch (e2) {
      puenteAnotar_('AVISO', 'account.payment',
        'No se pudo comprobar la denominacion de tarjeta del cobro del pedido ' +
        ped.numero + ': ' + String(e2.message || e2), 0);
    }
  }

  var fin = odooCall_('account.move', 'read',
    [[facturaId], ['name', 'payment_state', 'amount_residual']], ctx)[0];

  return fin.name + '  ' + fin.payment_state +
         (Math.round(Number(fin.amount_residual) || 0) === 0 ? '' :
          '  (queda saldo ' + fin.amount_residual + ')');
}

/* EL DIGITO VERIFICADOR DEL RUC PARAGUAYO  ·  30/10/2026
   Modulo 11, pesos de 2 a 11 de derecha a izquierda. No consulta nada: es
   una cuenta sobre el propio numero. Verificado contra cuatro contactos
   reales de Odoo: 5151625-0, 4696950-0, 44444401-7 y 80142159-4. */
function puenteDv_(base) {
  var total = 0, k = 2;
  for (var i = String(base).length - 1; i >= 0; i--) {
    if (k > 11) k = 2;
    total += parseInt(String(base).charAt(i), 10) * k;
    k++;
  }
  var r = total % 11;
  return (r === 0 || r === 1) ? 0 : 11 - r;
}

/* LOS CAMPOS FISCALES DE UN CONTACTO  ·  30/10/2026
   ---------------------------------------------------------------------------
   El 29/10 un pedido cobrado con tarjeta no se pudo facturar:

       ValidationError: El contacto Bancard Pruebas o su contacto padre
       no tienen RUC y DV validos.

   Hasta hoy el puente creaba el contacto con 'vat' y nada mas, y si la
   persona pagaba con cedula ni siquiera eso: la cedula iba al campo de
   comentario. Ese contacto no se puede facturar nunca. No se habia notado
   porque facturaba una persona, que al toparse con el problema completaba los
   campos a mano sin decir nada. Con el cobro con tarjeta eso se automatizo y
   el agujero quedo a la vista.

   ESTOS VALORES NO SON INVENTADOS. Salen de leer tres contactos que hoy se
   facturan bien (ver puentePruebaContacto):

                      RUC              CEDULA            innominado
     vat              4696950-0        5151625-0         44444401
     ruc              4696950          5151625           44444401
     dv               0                0                 -
     rucdv            4696950-0        5151625           44444401
     tipo_ident.      [1,"RUC"]        [2,"CI"]          [5,"Sin nombre"]
     situacion        CONTRIBUYENTE    NO_CONTRIBUYENTE  NO_CONTRIBUYENTE
     naturaleza       "1"              "2"               "2"
     tipo_operacion   "2"              "2"               "2"

   DOS DETALLES QUE SE PRESTAN A ERROR: tipo_identificacion es un many2one
   --se manda el id, no el texto-- y rucdv lleva guion con RUC pero NO con
   cedula. Cualquiera de los dos mal escrito rompe la creacion del pedido
   para todos, no solo para los de tarjeta. */
function puenteDatosFiscales_(docTipo, documento) {
  var limpio = String(documento || '').replace(/[^0-9\-]/g, '');
  var partes = limpio.split('-');
  var base   = String(partes[0] || '').replace(/\D/g, '');
  if (!base) return null;

  /* EL DIGITO PEGADO AL NUMERO  ·  03/11/2026
     --------------------------------------------------------------------
     Lo encontro Facundo con el primer cliente real que facturo por la web.
     Escribio su RUC como lo tiene en la constancia --801352614, de corrido,
     con el digito pegado y sin guion-- y aca se tomaron los nueve digitos
     como si fueran la base. Resultado: se guardo 801352614-3, o sea un RUC
     de ochocientos millones con un digito inventado, cuando el suyo es
     80135261-4.

     Y eso rompio una segunda cosa, peor: mas abajo el contacto se busca por
     'ruc' y 'vat'. Con la base mal, no encontro el contacto que YA EXISTIA
     y creo uno duplicado. Dos fichas del mismo cliente, cada una con una
     compra colgando.

     En las pruebas no aparecio porque todas escribieron el documento como
     lo esperabamos: la base sola, o con guion. El guion se parte bien desde
     siempre; nueve digitos de corrido, no.

     COMO SE DISTINGUE, SIN ADIVINAR
     Con dos señales que tienen que darse las dos:

       1. Mas de 8 digitos. Verificado contra el padron de la DNIT: los
          896.332 RUC tienen exactamente 8 digitos de base. Ninguno nueve.
       2. Y el ultimo digito es el verificador valido del resto.

     Pedir las dos evita el riesgo de cortar un numero que no habia que
     cortar: que una base legitima termine justo en su propio verificador
     pasa una de cada once veces, pero combinado con el largo no pasa nunca,
     porque una base de nueve digitos no existe. */
  var dvPegado = '';
  /* Y EL DE 8 DIGITOS  ·  23/11/2026
     El 18/11 un cliente escribio 51486130: su RUC 5148613-0 con el digito
     pegado. Como eran 8 digitos (no 9) no se corto, se guardo 51486130-4,
     SIFEN rechazo la factura y se creo un contacto duplicado (el suyo ya
     existia). Con RUC de persona de 8 digitos que NO empieza con 8 (los de
     empresas, 80xxxxxx, si tienen 8 de base) y cuyo ultimo digito es el
     verificador de los 7 primeros, se toma como digito pegado. */
  var rucOcho = (String(docTipo) === 'ruc' && base.length === 8 &&
                 base.charAt(0) !== '8');
  if (partes.length === 1 && (base.length > 8 || rucOcho) &&
      String(puenteDv_(base.slice(0, -1))) === base.slice(-1)) {
    dvPegado = base.slice(-1);
    base     = base.slice(0, -1);
  }

  /* Si la persona escribio el digito, manda el suyo: su constancia vale mas
     que nuestra cuenta. Si no, se calcula. */
  var dv = (partes.length > 1 && partes[1] !== '')
         ? String(partes[1]).replace(/\D/g, '')
         : (dvPegado !== '' ? dvPegado : String(puenteDv_(base)));

  var esRuc = String(docTipo) === 'ruc';
  var out = {
    vat:    base + '-' + dv,
    ruc:    base,
    dv:     dv,
    rucdv:  esRuc ? (base + '-' + dv) : base,
    tipo_identificacion: esRuc ? 1 : 2,
    situacion:           esRuc ? 'CONTRIBUYENTE' : 'NO_CONTRIBUYENTE',
    naturaleza_receptor: esRuc ? '1' : '2',
    tipo_operacion:      '2'
  };
  /* CEDULA: TIPO DE DOCUMENTO DEL RECEPTOR  ·  23/11/2026
     Sin "Tipo Documento Receptor" Odoo no arma el XML de SIFEN de un cliente
     que no tiene RUC ("Debe completar el Tipo de Documento del receptor").
     Paso con S01363 (11/11) y S01408 (19/11): cobradas y sin factura. */
  if (!esRuc) {
    out.tipo_documento_receptor = '1';   // Cedula paraguaya
    out.nro_documento = base;
  }
  return out;
}

function puenteCrearPedidoEnOdoo_(ped) {
  var ctx = puenteContextoVitalica_({});

  /* 1) El cliente. Se busca por documento y si no está, se crea.
        El documento es la llave y no el correo: una persona cambia de correo,
        no de cédula. Si no mandó documento, se busca por correo.

        SE BUSCA POR 'ruc' Y NO SOLO POR 'vat'  ·  30/10/2026
        -------------------------------------------------------------------
        Antes era  vat = documento  a secas. Pero el vat guardado lleva el
        digito --"5151625-0"-- y quien paga con cedula escribe "5151625": la
        busqueda no encontraba nada y se creaba un contacto NUEVO en cada
        compra. La misma persona, varias fichas, y la factura de cada compra
        colgando de una distinta.

        'ruc' guarda el numero base sin digito en los dos casos, con RUC y
        con cedula, asi que es la llave que de verdad identifica. Se buscan
        las dos por si algun contacto viejo tiene una y no la otra. */
  var fiscal = ped.cliente.documento
    ? puenteDatosFiscales_(ped.cliente.docTipo, ped.cliente.documento)
    : null;

  var dominio = fiscal
    ? ['|', ['ruc', '=', fiscal.ruc], ['vat', '=', fiscal.vat]]
    : (ped.cliente.email ? [['email', '=', ped.cliente.email]] : null);

  var partnerId = 0;
  if (dominio) {
    var hay = odooCall_('res.partner', 'search_read', [dominio],
                        puenteContextoVitalica_({ fields: ['id', 'name', 'company_id',
                          'vat', 'ruc', 'dv', 'rucdv', 'tipo_identificacion',
                          'situacion', 'naturaleza_receptor', 'tipo_documento_receptor',
                                'nro_documento'], limit: 1 }));
    if (hay && hay.length) {
      partnerId = hay[0].id;
      puenteContactoCompartido_(hay[0]);
      puenteContactoFiscalCompleto_(hay[0], fiscal);
    }
  }

  if (!partnerId) {
    var nuevo = {
      name:  ped.cliente.nombre || ('Cliente web ' + ped.numero),
      email: ped.cliente.email || false,
      phone: ped.cliente.telefono || false,
      city:  ped.cliente.ciudad || false,
      street: ped.cliente.direccion || false,
      /* Los campos fiscales de la localizacion paraguaya. Sin estos, Odoo
         crea el contacto igual pero despues se niega a publicar su factura,
         que es exactamente lo que paso el 29/10. Ver puenteDatosFiscales_.

         Antes aca decia que la cedula iba al comentario "porque no es un
         identificador tributario". Es cierto que no lo es, pero Odoo igual
         necesita el numero en sus campos para poder facturar: 1.814
         contactos de Vitalica estan cargados asi, con tipo CI. */
      comment: false,
      /* Vacía = compartida entre las dos empresas, que es lo que corresponde
         a un contacto. Ver puenteSoloVitalica_. */
      company_id: false
    };

    /* Se agregan uno por uno y no con un objeto literal para que quede claro
       que vienen todos del mismo lugar, y para no repetir la lista. */
    if (fiscal) {
      for (var campoF in fiscal) {
        if (Object.prototype.hasOwnProperty.call(fiscal, campoF)) nuevo[campoF] = fiscal[campoF];
      }
    }

    partnerId = odooCall_('res.partner', 'create', [nuevo], ctx);
  }

  /* 2) Las líneas, por código de barras. Un producto que no aparece corta el
        pedido entero: mejor que quede en la cola con el motivo escrito a que
        entre a Odoo a la mitad y alguien facture de menos. */
  var lineas = [];

  /* Lo mismo que las lineas pero en crudo, para el control de stock del
     gimnasio de mas abajo. Ahi hacen falta el id de Odoo y la cantidad, y
     volver a buscarlos por codigo de barras serian N llamadas repetidas. */
  var paraStock = [];

  for (var i = 0; i < ped.items.length; i++) {
    var it = ped.items[i];
    if (!it.codigo) throw new Error('El ítem "' + it.nombre + '" no tiene código de barras.');

    var prod = odooCall_('product.product', 'search_read', [[['barcode', '=', it.codigo]]],
                         puenteContextoVitalica_({ fields: ['id'], limit: 1 }));
    if (!prod || !prod.length) {
      throw new Error('No existe en Odoo el código ' + it.codigo + ' (' + it.nombre + ').');
    }

    lineas.push([0, 0, {
      product_id:   prod[0].id,
      product_uom_qty: it.cantidad,
      price_unit:   it.precio_unit,
      /* EL DESCUENTO EN CERO, SIEMPRE  ·  28/11/2026
         ------------------------------------------------------------------
         price_unit ya es el precio que la web le cobro al cliente. Si ademas
         queda un % en 'discount', Odoo descuenta DOS VECES.

         No era teorico. La tarifa Publico esta en "mostrar el descuento
         aparte" (discount_policy = without_discount): con las reglas de
         Black Friday al 75%, Odoo calcula la linea como precio de lista con
         25% de descuento. El puente le pisaba el price_unit con el precio ya
         rebajado y dejaba el 25% puesto.

         Resultado del 27/11/2026: a Manu Girett (S01495) Bancard le cobro
         412.500 --correcto, 2 x 206.250-- y la factura 001-001-0000802 salio
         por 309.375. La empresa facturo 103.125 de menos. Lo mismo con
         S01497. El cliente NO pago de mas: la factura salio corta.

         Fuera de una promocion esto no cambia nada: ahi el descuento ya era
         cero. Lo que hace es que no pueda volver a aparecer uno. */
      discount:     0
    }]);

    paraStock.push({ id: prod[0].id, cantidad: Number(it.cantidad) || 0,
                     nombre: String(it.nombre || it.codigo || '') });
  }

  /* 3) DONDE SE ESCRIBE LA ENTREGA Y EL PAGO  ·  reescrito el 20/10/2026
        --------------------------------------------------------------------
        Diego hizo un pedido pidiendo retiro y bajo a pagarlo con Mario. A
        Mario, en la cotizacion, no le figuraba ni el lugar de retiro ni la
        forma de pago. Los dos datos SI llegaban: estaban en 'note'.

        El problema es que 'note' en Odoo no se llama "Nota". Se llama
        "Terms and conditions" y es donde van las condiciones comerciales,
        al pie del presupuesto. Nadie la mira para saber como se entrega un
        pedido, y hacen bien.

        Ahora la misma informacion va a tres lugares, cada uno por un motivo:

          1. UN RENGLON DE NOTA ENTRE LAS LINEAS (display_type line_note).
             Es lo que arregla el caso de Diego: aparece arriba de los
             productos, en la misma lista que Mario ya esta mirando, y sale
             impreso en el presupuesto. No lleva precio ni cantidad, asi que
             no toca el total.

          2. EL TERMINO DE PAGO, en payment_term_id, que es el campo que
             Odoo tiene para eso y se ve en la cabecera. Se busca por nombre
             y no por id: un id a mano se rompe el dia que alguien reordena
             la lista.

          3. 'note' se deja como estaba. No molesta, y quien ya se
             acostumbro a buscarla ahi la sigue encontrando.

        EL DEPOSITO SI SE TOCA, DESDE EL 02/11/2026. Hasta ayer este
        comentario decia lo contrario --"eso lo define Diego con deposito, no
        el sitio"-- y era cierto mientras nadie lo hubiera decidido.

        Se decidio: un pedido con cupon que el cliente RETIRA EN EL GIMNASIO
        sale del almacen de ese gimnasio. Si retira en Casa Central o es
        delivery, sale del nuestro. Lo definio Facundo el 02 y 03/11.
        Ver donde se arma 'venta.warehouse_id' mas abajo. */
  var local = (ped.cliente && ped.cliente.local) ? String(ped.cliente.local).trim() : '';

  /* EL LUGAR VA EN SU PROPIO RENGLON  ·  20/10/2026
     La primera version pegaba todo con guiones y salia
     "Retiro en nuestro local — Vitalica — Avda. Artigas 2061, San
     Estanislao, Asunción": dos guiones seguidos en una linea larga. Mario
     lee esto de un vistazo antes de despachar, asi que el lugar va aparte. */
  var lugar = '';
  if (ped.entregaTipo === 'retiro') {
    lugar = local;
  } else {
    var d = [];
    if (ped.cliente.direccion) d.push(ped.cliente.direccion);
    if (ped.cliente.ciudad)    d.push(ped.cliente.ciudad);
    lugar = d.join(', ');
  }

  var renglon = ['PEDIDO WEB ' + ped.numero];
  if (ped.entrega) renglon.push('Entrega: ' + ped.entrega);
  if (lugar)       renglon.push((ped.entregaTipo === 'retiro' ? 'Lugar: ' : 'Dirección: ') + lugar);
  if (ped.pago)    renglon.push('Pago: ' + ped.pago);
  if (ped.cupon) {
    /* Con cupon de gimnasio el monto NO se escribe en el renglon: lo pone
       Odoo y escribirlo aca seria arriesgarse a que los dos numeros no
       coincidan. Se nombra el gimnasio, que es lo que Mario necesita. */
    /* CON BLACK FRIDAY SE DICE QUE NO HUBO DESCUENTO EXTRA  ·  25/11/2026
       Si no, quien lee la nota ve un cupon de convenio y espera encontrar un
       10% que no esta, y lo busca o lo agrega a mano. */
    var sinExtra = puenteCuponSinDescuentoExtra_(ped);
    renglon.push(sinExtra
      ? ('Cupón: ' + ped.cupon + ' (Black Friday, sin descuento extra)')
      : (gym
          ? ('Cupón ' + ped.cupon + ' · ' + gym.nombre)
          : ('Cupón ' + ped.cupon + ' (-' + ped.descuento + ')')));
  }

  /* La de 'note' se arma igual que antes, en una sola linea: ahi el formato
     no importa, y quien ya la busca la sigue encontrando igual. */
  var comoSeEntrega = (ped.entrega || '') + (lugar ? ' — ' + lugar : '');

  /* El renglón va PRIMERO, con sequence 0, para que no quede escondido
     abajo de diez productos. */
  lineas.unshift([0, 0, {
    display_type: 'line_note',
    name: renglon.join('\n'),
    sequence: 0,
    product_id: false,
    product_uom_qty: 0,
    price_unit: 0
  }]);

  /* EL CUPON TIENE QUE BAJAR EL TOTAL, NO SOLO FIGURAR  ·  20/10/2026
     --------------------------------------------------------------------
     Lo pidio Diego: "poner la opcion del cupon tambien en la pagina web,
     entonces ya sale eso directamente al sistema". El casillero del cupon ya
     estaba en el checkout; lo que faltaba era la segunda mitad.

     Hasta hoy el cupon viajaba SOLO como texto en el renglon de nota. Las
     lineas iban al precio completo, asi que el total de Odoo no tenia el
     descuento: el cliente veia un precio en la web y Odoo mostraba otro. Si
     alguien facturaba por lo que veia, facturaba de mas.

     Se hace igual que lo hacen ellos a mano, y eso se miro antes de
     escribirlo: en Odoo los descuentos de Vitalica son UNA LINEA NEGATIVA con
     el producto de servicio "DESCUENTO". En el pedido S00727 hay 330.000 de
     producto, una linea de -30.000, y el total da 300.000. El IVA sale solo
     porque el producto de descuento lleva el mismo 5% que el resto.

     Va en guaranies y no en porcentaje aunque el cupon sea de porcentaje: la
     web ya hizo esa cuenta y redondeo. Mandar el porcentaje seria hacerla dos
     veces, y la segunda podria dar un guarani distinto. Lo que entra a Odoo
     es exactamente lo que vio el cliente.

     Si el producto DESCUENTO no aparece, el pedido entra igual, sin la linea,
     y queda el cupon escrito en el renglon. Perder una venta por no poder
     cargar un descuento seria peor que cargarlo a mano. */
  var descuento = Math.round(Number(ped.descuento) || 0);
  var prodDescuento = 0;

  /* ¿ES UN CUPON DE CONVENIO CON UN GIMNASIO?  ·  21/10/2026
     --------------------------------------------------------------------
     Si lo es, el descuento NO se manda: lo pone Odoo. La diferencia no es de
     forma. Una linea negativa con el producto DESCUENTO da el mismo total y
     deja la venta SIN ATRIBUIR: el tablero de comisiones reconoce la venta de
     un gimnasio por la linea de recompensa atada a su programa, y una linea
     generica no lo es. El socio se lleva su 10% y el gimnasio no cobra.

     Asi que para estos el pedido se arma pelado --solo los productos-- y
     despues se aplica el codigo con el mismo asistente que usa el boton
     "Codigo de cupon" de la cotizacion. De ahi en adelante trabaja la regla
     57 de Odoo: pone el 10%, la direccion de entrega, la modalidad, el
     almacen y la linea de delivery que corresponda.

     Tampoco se manda la linea de delivery, por lo mismo: la pone la regla
     segun donde se entrega. Gs. 0 al gimnasio, ninguna en retiro, y el
     [1000] Delivery PaP cuando va a la direccion del cliente. */
  var gym = puenteCuponDeGimnasio_(ped.cupon);

  if (descuento > 0 && !gym) {
    var pd = odooCall_('product.product', 'search_read',
      [[['default_code', '=', 'DESCUENTO']]],
      puenteContextoVitalica_({ fields: ['id'], limit: 1 }));

    if (pd && pd.length) {
      prodDescuento = pd[0].id;
      lineas.push([0, 0, {
        product_id:      prodDescuento,
        name:            'Descuento cupón ' + (ped.cupon || ''),
        product_uom_qty: 1,
        price_unit:      -descuento
      }]);
    } else {
      puenteAnotar_('AVISO', 'sale.order',
        'No existe el producto DESCUENTO: el cupon ' + ped.cupon +
        ' de ' + descuento + ' quedo sin aplicar en ' + ped.numero, 0);
    }
  }

  /* EL ENVIO TIENE QUE SER UNA LINEA, NO UN RENGLON DE TEXTO  ·  23/10/2026
     --------------------------------------------------------------------
     Lo encontro Facundo preguntando por Bancard, pero el problema ya existia.

     La web cobra el envio --30.000 Gran Asuncion, 40.000 interior-- y hasta
     hoy ese numero llegaba a Odoo SOLO como texto en la nota. La cotizacion
     salia por el valor de los productos, sin el flete. Si nadie lo agregaba a
     mano, Vitalica facturaba de menos: cobraba 360.000 y facturaba 330.000.

     Con transferencia se tapaba porque el asesor cierra el pedido a mano y lo
     acomoda. Con tarjeta no se tapa: el cobro es automatico y la factura
     tiene que dar exactamente lo cobrado, o queda con pago parcial.

     El producto existe en Odoo: [25092] DELIVERY VITALICA, tipo servicio, con
     IVA. Se le pisa el precio con lo que realmente cobro la web, porque su
     precio de lista (20.000) no es el del sitio y manda el sitio: es lo que
     el cliente vio y pago.

     CON CUPON DE GIMNASIO NO VA. Ahi la linea de delivery la pone la regla 57
     de Odoo segun donde se entrega --Gs. 0 al gimnasio, PaP a domicilio-- y
     agregar la nuestra la duplicaria. Mismo criterio que el descuento. */
  var envio = Math.round(Number(ped.envio) || 0);
  if (envio > 0 && !gym) {
    /* VA ped.entregaTipo, NO ped.entrega  ·  12/11/2026
     ---------------------------------------------------------------------
     ped.entrega es la ETIQUETA que ve el cliente --"Envio a Gran Asuncion"--
     y nunca podia ser igual a 'gran-asuncion'. Con el label la comparacion
     daba falso siempre y TODO envio salia como Delivery comun: desde el
     04/11 ningun pedido de Gran Asuncion se facturo como PaP (S01275 y
     S01287 son los dos que pasaron). El monto estaba bien --se pisa con lo
     que cobro la web-- pero el producto no, y es el producto el que dice
     que ese pedido hay que mandarlo por punto a punto.

     api/cola.php ya lo deja escrito donde arma el dato: entregaTipo existe
     justamente para decidir con un valor fijo y no con un texto que
     marketing puede reescribir desde el panel. Era una palabra. */
  var codEnvio = puenteProductoDeEnvio_(ped.entregaTipo);
    var pe = odooCall_('product.product', 'search_read',
      [[['default_code', '=', codEnvio]]],
      puenteContextoVitalica_({ fields: ['id'], limit: 1 }));

    if (pe && pe.length) {
      lineas.push([0, 0, {
        product_id:      pe[0].id,
        name:            'Envío' + (comoSeEntrega ? ' — ' + comoSeEntrega : ''),
        product_uom_qty: 1,
        price_unit:      envio
      }]);
    } else {
      /* Igual que con DESCUENTO: se avisa y el pedido entra sin la linea. Un
         pedido con el flete faltante es un problema; perder la venta entera
         porque alguien renombro un producto es uno peor. */
      puenteAnotar_('AVISO', 'sale.order',
        'No existe el producto de envio ' + codEnvio + ': el envio de ' + envio +
        ' quedo sin cargar en ' + ped.numero, 0);
    }
  }

  var nota = 'Pedido web ' + ped.numero
           + (comoSeEntrega ? ' · ' + comoSeEntrega : '')
           + (ped.pago ? ' · ' + ped.pago : '')
           + (ped.cupon ? ' · Cupón ' + ped.cupon + ' (-' + descuento + ')' : '');

  var venta = {
    partner_id: partnerId,
    client_order_ref: ped.numero,
    note: nota,
    order_line: lineas,
    company_id: PUENTE_EMPRESA
  };

  var termino = puenteTerminoDePago_(ped.pagoId);
  if (termino) venta.payment_term_id = termino;

  /* LA TARIFA LA PONE LA WEB  ·  01/12/2026
     ------------------------------------------------------------------------
     Antes no se escribia, y entonces la elegia Odoo desde la ficha del
     cliente. El 30/11 el pedido VIT-261130-7480 salio en "Embajadores"
     mientras la web le cobraba precio de Black Friday de la tarifa Publico:
     la cabecera y la linea decian cosas distintas y hubo que arreglarlo a
     mano.

     Quien cobro fue la web, asi que es la web la que dice con que tarifa.
     Ver api/pedido.php. Si el nombre no existe en Odoo no se escribe nada y
     el pedido entra como entraba antes. */
  if (ped.lista) {
    var tarifaId = puenteTarifaPorNombre_(ped.lista);
    if (tarifaId) {
      venta.pricelist_id = tarifaId;
    } else {
      puenteAnotar_('AVISO', ped.numero || 'pedido',
        'La tarifa "' + ped.lista + '" no existe en Odoo. El pedido entra con ' +
        'la de la ficha del cliente, que es como entraba antes.', 0);
    }
  }

  /* LAS TRANSFERENCIAS LE CAEN A QUIEN LAS GESTIONA  ·  12/11/2026
     Pasaron de Osmar a Julia el 16/12/2026.
     --------------------------------------------------------------------
     Una venta por transferencia no termina cuando entra el pedido: hay que
     pasarle la cuenta al cliente, esperar el comprobante, mirar el extracto
     y recien ahi confirmar. Antes lo hacia Osmar; ahora lo hace Julia
     (Maria Julia Olmedo Cuevas, usuario 106).

     Hasta el 12/11 el pedido entraba a nombre del usuario del puente
     --Facundo-- y alguien tenia que acordarse de reasignarselo. Se hacia a
     mano; esto automatizo lo que ya venian haciendo.

     POR QUE SE CAMBIO AHORA, Y NO SOLO PORQUE CAMBIO LA PERSONA: el usuario
     de Osmar quedo ARCHIVADO en Odoo y el puente le siguio asignando ventas.
     Odoo lo permite sin chistar, asi que no fallo nada: las ventas quedaron
     en borrador a nombre de alguien que ya no entra al sistema, esperando a
     que las mire alguien que no las ve. S01581 y S01590, del 15/12, son dos.

     ES UN ID Y NO UN NOMBRE, a proposito: si manana Julia cambia de apellido
     en Odoo, esto sigue andando. Y si el dia que la persona cambie nadie
     toca esta linea, el sintoma es el de arriba --ventas en borrador que no
     mira nadie--, asi que conviene revisarla cuando alguien deja el puesto.

     Verificado el 16/12/2026 que el usuario 106 tiene acceso a Vitalica
     (company_ids = [2, 1]): sin eso, asignarle una venta de Vitalica seria
     asignarsela a alguien que no puede abrirla.

     POR QUE NO CAMBIA EL EQUIPO NI LAS COMISIONES: igual que antes, el
     pedido queda en el mismo equipo de ventas. Cambia a quien se le
     atribuye, no si comisiona.

     Los demas medios de pago no se tocan: con tarjeta la plata ya entro y
     no hay nada que gestionar. */
  if (String(ped.pagoId || '') === 'transferencia') venta.user_id = PUENTE_VENDEDOR_TRANSFERENCIA;

  /* MODALIDAD DE ENTREGA  ·  20/10/2026
     --------------------------------------------------------------------
     Vitalica ya tenia un campo propio para esto en la cotizacion, con
     nueve modalidades. Habia una que decia "Pedidos E-commerce", pero es
     de otro e-commerce, asi que el 20/10 se agrego "Pedidos Web Vitalica"
     y es la que va acá.

     Sirve para lo que la nota no puede: filtrar y contar. Con esto deposito
     puede listar todos los pedidos que entraron por la web, y el dia que
     alguien quiera saber cuantos fueron en el mes, es un filtro y no leer
     notas una por una.

     Si alguien renombra o borra la opcion en Odoo, el create falla entero y
     el pedido se queda en la cola con el motivo escrito. Por eso va en un
     try aparte: que no se pueda completar una clasificacion no es razon
     para perder una venta. */
  /* Con cupon de convenio la modalidad arranca en "Convenio VITALICA", que es
     con la que Odoo deja cargar el codigo. La regla 57 la cambia despues sola
     --a Retiro Empaque o a PaP-- segun donde se entrega. Sin cupon queda la de
     siempre, "Pedidos Web Vitalica". */
  venta.x_studio_modalidad_de_entrega = gym ? 'Convenio VITALICA' : PUENTE_MODALIDAD;

  /* CON CUPON O SIN EL  ·  28/11/2026
     ------------------------------------------------------------------------
     Este bloque entraba solo con cupon --`if (gym)`-- y adentro habia un
     camino escrito el 25/11 para el socio que retira en su gimnasio SIN
     cupon. Ese camino no podia correr nunca: empieza con `if (!gymStand)` y
     gymStand arranca valiendo gym, que ahi dentro siempre es distinto de
     null. Codigo muerto.

     Mientras tanto api/cola.php si mandaba el dato --'entregaTipo' y
     'gimnasio'-- y lo dice en su propio comentario. O sea que la web avisaba
     de que gimnasio era y el puente no lo escuchaba: esos pedidos salieron
     del deposito de Casa Central con una nota que decia "Entrega en el
     gimnasio".

     Ahora se entra por las dos puertas. Los campos del flujo de convenio
     siguen siendo solo del cupon; el deposito no, porque no depende de que
     haya cupon sino de donde va a ir el cliente a buscarlo. */
  var retiraEnStand = String(ped.entregaTipo || '') === 'gimnasio';

  if (gym || retiraEnStand) {
    /* Donde se entrega. Vacio significa gimnasio para Odoo, pero se manda
       explicito: lo eligio el cliente en el checkout y dejarlo vacio seria
       confiar en un valor por defecto que manana puede cambiar.

       Los tres valores son los de x_studio_entrega_cupon y vienen tal cual
       desde api/cola.php: 'gimnasio', 'salon' o 'domicilio'. */
    var donde = String(ped.entregaCupon || '').trim();
    /* Se normaliza UNA vez y se usa el mismo valor en los dos lugares --el
       campo de Odoo y el deposito--. Si se preguntara dos veces por 'donde'
       sin normalizar, un valor vacio dejaria el campo en 'gimnasio' y el
       deposito en el de casa central: dos renglones del mismo pedido
       diciendo cosas distintas. */
    var dondeRetira = (donde === 'salon' || donde === 'domicilio')
      ? donde : 'gimnasio';

    /* x_studio_entrega_cupon ES del flujo de convenio: escribirlo en un pedido
       sin cupon le dejaria puesta una modalidad que despues nadie sabe de
       donde salio. Sin cupon el campo no se toca y lo unico que cambia es el
       deposito, que es de lo que se trata. */
    if (gym) venta.x_studio_entrega_cupon = dondeRetira;

    /* EL GIMNASIO CUANDO NO HAY CUPON  ·  25/11/2026
       ------------------------------------------------------------------
       Desde la version 218 de la web, un socio puede pedir entrega en su
       gimnasio SIN cupon: el gimnasio sale de su cuenta y api/pedido.php lo
       valida contra la lista de convenio antes de aceptar el pedido.

       Hasta hoy el puente solo sabia de gimnasios por el cupon, asi que
       esos pedidos salian del deposito por defecto. Eso fue el pedido
       VIT-261124-8329: el cliente retiro en GTC-Fernando Zona Sur y la
       entrega se armo desde Casa Central. Hubo que cancelarla y rehacerla.

       SE USA UNA VARIABLE APARTE, no se pisa gym. gym significa "este
       pedido trae un cupon de convenio" y mas abajo decide si se aplica el
       codigo. Si lo pisaramos aca, un pedido sin cupon intentaria aplicar
       un codigo vacio. gymStand sirve para UNA sola cosa: de que deposito
       sale la mercaderia.

       SI LA BUSQUEDA FALLA, gymStand queda en null y el pedido entra como
       entraba hasta ayer: por el deposito por defecto. Nunca peor. */
    var gymStand = gym;
    if (!gymStand && dondeRetira === 'gimnasio' && ped.gimnasio) {
      try {
        gymStand = puenteGimnasioPorNombre_(ped.gimnasio);
      } catch (e) {
        gymStand = null;
        puenteAnotar_('AVISO', 'sale.order',
          'No se pudo resolver el gimnasio "' + ped.gimnasio + '" del pedido ' +
          (ped.numero || '') + ': ' + String(e.message || e), 0);
      }
    }

    /* DE DONDE SALE EL STOCK  ·  02/11/2026, corregido el 03/11
       --------------------------------------------------------------------
       Lo define DONDE RETIRA EL CLIENTE, no el hecho de que haya cupon:

         gimnasio   retira en el gimnasio   -> sale del almacen del gimnasio
         salon      retira en Casa Central  -> sale del nuestro
         domicilio  se lo llevamos          -> sale del nuestro

       La primera version de esto ponia el almacen del gimnasio en los tres
       casos, razonando que "lo que define de donde sale el producto es el
       convenio". Estaba mal y lo corrigio Facundo: si el cliente va a
       retirar a Casa Central o le mandamos a la casa, el producto sale de
       nuestro deposito; no tiene sentido descontarselo al gimnasio y que
       despues alguien lo traiga de vuelta.

       POR QUE HAY QUE ESCRIBIRLO Y NO ALCANZA CON DEJARLO EN BLANCO
       Con S01255 --el primer pedido web a un gimnasio-- el pedido decia
       "VITALICA EAS - CC" y la entrega termino tomando de GTCGP igual. O sea
       que el stock del gimnasio bajaba mientras el pedido, y el panel de
       convenios que lo lee de ahi, decian que salia de central. Poniendolo
       aca el pedido y la entrega dicen lo mismo desde el minuto cero.

       Si el programa no tiene almacen cargado, gym.almacen vale 0 y no se
       escribe nada: el pedido entra con el deposito por defecto. Ver
       puenteCuponDeGimnasio_. */
    if (dondeRetira === 'gimnasio' && gymStand && gymStand.almacen) {
      venta.warehouse_id = gymStand.almacen;

      /* EL TILDE "VENTA DE GIMNASIO"  ·  11/11/2026
         --------------------------------------------------------------------
         Escribir warehouse_id NO alcanza, y durante nueve dias creimos que si.
         La regla 57 de Odoo corre DESPUES --cuando se aplica el cupon-- y
         vuelve a decidir el deposito desde cero:

             desde_gimnasio = record.x_studio_venta_de_gimnasio
                              and programa.almacen and not en_salon
             almacen = programa.almacen if desde_gimnasio else CASA_CENTRAL

         Sin el tilde cae en el else y PISA lo que escribimos aca. Por eso
         S01206, S01211, S01319, S01336 y S01337 salieron de Casa Central
         teniendo el almacen del gimnasio puesto en el create: cinco unidades
         descontadas del deposito equivocado, y el stand del gimnasio contando
         de mas lo que ya no estaba en la percha.

         Los tres que si salieron bien --S01196, S01197, S01200-- son los que
         un vendedor tildo a mano.

         El tilde no arrastra nada mas: lo leen la regla 57 y un onchange del
         formulario (automatizacion 45). No toca comisiones ni facturacion.
         Verificado el 11/11/2026. */
      venta.x_studio_venta_de_gimnasio = true;

      /* Y SE MIRA SI DE VERDAD HAY  ·  28/11/2026
         --------------------------------------------------------------------
         Esta es la ultima lectura y la unica que ve Odoo en el momento. La
         web ya aviso al cliente con el stock publicado y ya aparto lo que
         vendio ella misma, pero ninguna de las dos cosas ve lo que se vendio
         en el mostrador del propio gimnasio entre una sincronizacion y la
         siguiente.

         NO BLOQUEA. A esta altura el cliente ya cerro el pedido y, si pago
         con tarjeta, ya pago: cortar aca seria cobrar y no entregar. Lo que
         hace es dejarlo escrito arriba de todo, para que quien prepara la
         entrega se entere ahora y no el cliente en el mostrador. */
      var avisoStock = puenteAvisoStockGimnasio_(gymStand, paraStock, ped);
      if (avisoStock) {
        for (var ln = 0; ln < lineas.length; ln++) {
          if (lineas[ln][2] && lineas[ln][2].display_type === 'line_note') {
            lineas[ln][2].name += '\n' + avisoStock;
            break;
          }
        }
        puenteAnotar_('AVISO', ped.numero || 'pedido',
          'Sin stock en ' + (gymStand.nombre || 'el gimnasio') +
          ': el pedido entro con la nota de reposicion.', 0);
      }
    }
  }

  /* Los campos de la cabecera que usa Vitalica para registrar un descuento
     global. La linea negativa de arriba es la que mueve el total; esto es
     para que el pedido quede igual que uno cargado a mano y se pueda filtrar
     por descuento como cualquier otro. 'descuento_b' es "Descuento Global
     Monto", que es el que corresponde: monto fijo en guaranies. */
  if (prodDescuento) {
    venta.aplicar_descuento   = true;
    venta.tipo_descuento      = 'descuento_b';
    venta.monto_descuento     = descuento;
    venta.producto_descuento  = prodDescuento;
  }

  var pedidoId = odooCall_('sale.order', 'create', [venta], ctx);

  /* EL CODIGO SE APLICA DESPUES DE CREAR, no en el create.
     El asistente necesita un pedido que ya exista para apuntarle, igual que el
     vendedor: primero carga la cotizacion y recien ahi toca "Codigo de cupon".

     Si falla, el pedido NO se pierde: queda creado, sin el 10%, y anotado en
     la planilla del puente para que alguien lo complete a mano. Tirar el
     pedido entero porque no se pudo aplicar un descuento seria cambiar una
     venta por un descuento. */
  /* EL SOCIO DEL GIMNASIO, SIEMPRE  ·  25/11/2026
     De este campo sale la comision del gimnasio. Normalmente lo completa la
     automatizacion de Odoo leyendo la linea del cupon, pero cuando la
     recompensa no se aplica --todo el pedido en promocion-- esa linea no
     existe y el gimnasio se quedaria sin su venta registrada. Asi que se
     escribe desde aca, que es donde se sabe.

     Si falla, se anota y el pedido sigue: una comision sin registrar se
     arregla despues; un pedido perdido, no. */
  if (gym && pedidoId) {
    try {
      /* LAS DOS COLUMNAS DEL CUPON, TAMBIEN  ·  26/11/2026
         --------------------------------------------------------------
         'Cupón' y 'Código de cupón' son las columnas con las que se filtra
         en Odoo. Las llena una automatizacion a partir de la LINEA de
         recompensa del cupon, y durante el Black Friday esa linea no
         existe: el cupon no descuenta. Sin esto, los pedidos del fin de
         semana saldrian sin codigo de cupon y no habria forma comoda de
         saber quien uso el suyo.

         Los dos campos son x_ de Studio, ALMACENADOS y escribibles --el
         'solo lectura' que se ve en el formulario es de la vista, no del
         modelo: comprobado en Ajustes > Tecnico > Campos el 26/11/2026--
         asi que se pueden escribir por aca.

         'manual' es el valor que usa la propia automatizacion de Black
         Friday de Odoo cuando deja el cupon sin descuento, asi que se usa
         el mismo y no uno nuevo. Cuando SI se aplica la recompensa no se
         toca el estado: lo pone Odoo en 'con_cupon' y es correcto. */
      var marcas = { x_studio_gimnasio_del_socio: gym.programa };
      if (ped.cupon) marcas.x_cupon_codigo = String(ped.cupon).toUpperCase();
      if (puenteCuponSinDescuentoExtra_(ped)) marcas.x_cupon_estado = 'manual';

      odooCall_('sale.order', 'write', [[pedidoId], marcas], ctx);
    } catch (e) {
      puenteAnotar_('AVISO', 'sale.order',
        'No se pudo marcar el gimnasio del socio en el pedido ' + pedidoId +
        ' (' + gym.nombre + '): ' + String(e.message || e), 0);
    }
  }

  if (gym && pedidoId && puenteCuponSinDescuentoExtra_(ped)) {
    /* TODO EL PEDIDO ESTA EN PROMOCION: EL CUPON NO SE APLICA  ·  25/11/2026
       La web ya cobro el precio de promocion sin el 10% encima. Si acá se
       aplicara la recompensa, Odoo facturaria menos de lo que Bancard
       cobro, y con el dinero ya debitado eso no se arregla con un correo.

       El cupon no se pierde: quedo en la nota y el gimnasio quedo escrito
       arriba, que es lo que hace falta para la comision. */
    Logger.log('  cupon ' + ped.cupon + ' (' + gym.nombre + ') -> Black Friday, sin descuento extra');

  } else if (gym && pedidoId) {
    try {
      var aplicado = puenteAplicarCuponGym_(pedidoId, ped.cupon, gym.programa);
      Logger.log('  cupon ' + ped.cupon + ' (' + gym.nombre + ') -> descuento ' + aplicado);
    } catch (e) {
      puenteAnotar_('ERROR', 'sale.order',
        'No se pudo aplicar el cupon ' + ped.cupon + ' en el pedido ' + pedidoId +
        ': ' + String(e.message || e), 0);
    }
  }

  return pedidoId;
}

/**
 * El término de pago de Odoo que corresponde al medio elegido en la web.
 *
 * La web no cobra: el cliente elige CÓMO va a pagar y después cierra con un
 * asesor. Los tres medios que ofrece el sitio son todos pago inmediato, así
 * que mapean a los "Contado" que Vitalica ya tiene cargados.
 *
 * Se busca por nombre exacto. Si ese término no existe —alguien lo renombró,
 * o es un medio nuevo que todavía no se mapeó— devuelve 0 y el presupuesto
 * entra sin término, que es como entraba hasta hoy. Un pedido no se pierde
 * por no poder completar un campo.
 */
/* --------------------------------------------------------------------------
   EL ID DE UNA TARIFA, POR SU NOMBRE
   --------------------------------------------------------------------------
   Solo lectura: product.pricelist esta en la lista blanca como search_read y
   tiene que seguir asi. Crear o cambiar una tarifa es una decision comercial,
   no algo que haga un pedido web.

   Se guarda en memoria por nombre porque en una pasada de diez pedidos la
   respuesta es casi siempre la misma --Publico-- y serian diez consultas
   identicas.

   Si no la encuentra devuelve 0, y quien llama no escribe nada. Perder la
   tarifa es un renglon mal en la cabecera; tirar el pedido por eso seria
   cambiar una venta por un detalle.
   -------------------------------------------------------------------------- */
function puenteTarifaPorNombre_(nombre) {
  var n = String(nombre || '').trim();
  if (!n) return 0;

  var cache = puenteTarifaPorNombre_.cache || (puenteTarifaPorNombre_.cache = {});
  if (Object.prototype.hasOwnProperty.call(cache, n)) return cache[n];

  var r = [];
  try {
    r = odooCall_('product.pricelist', 'search_read', [[['name', '=', n]]],
                  puenteContextoVitalica_({ fields: ['id', 'name'], limit: 2 }));
  } catch (e) {
    /* Sin tarifa el pedido sigue. No se cachea el fallo: puede ser pasajero. */
    puenteAnotar_('AVISO', 'tarifa',
      'No se pudo buscar la tarifa "' + n + '": ' + String(e.message || e), 0);
    return 0;
  }

  if (r.length > 1) {
    puenteAnotar_('AVISO', 'tarifa',
      'Hay mas de una tarifa llamada "' + n + '" en Odoo. Se usa la primera ' +
      '(id ' + r[0].id + '), pero conviene revisarlo.', 0);
  }

  cache[n] = r.length ? r[0].id : 0;
  return cache[n];
}

/**
 * De solo lectura: dice a que id resuelve cada tarifa que la web puede pedir.
 * No crea ni modifica nada. Correla desde el editor cuando quieras comprobar
 * que los nombres que manda la web existen en Odoo.
 */
function puentePruebaTarifa() {
  var nombres = ['Público', 'Retail', 'Embajadores'];
  for (var i = 0; i < nombres.length; i++) {
    var id = puenteTarifaPorNombre_(nombres[i]);
    Logger.log(nombres[i] + ' -> ' + (id ? 'id ' + id : 'NO EXISTE con ese nombre'));
  }
  Logger.log('Las tarifas de mayorista salen de la ficha del cliente ' +
             '(lista_odoo), asi que sus nombres los pone Odoo y existen.');
}

/**
 * DE SOLO LECTURA: que cobros con tarjeta quedaron sin denominacion.
 * ---------------------------------------------------------------------------
 * Sin tipo_tarjeta, el modulo paraguayo no arma el XML y el cron "Enviar
 * Facturas No Enviadas" saltea esa factura PARA SIEMPRE: no reintenta ni
 * avisa. O sea que una factura cobrada puede quedarse fuera de SIFEN sin que
 * nadie se entere.
 *
 * Esto no corrige nada: solo lista. Correla desde el editor.
 */
function puentePruebaTarjetasSinMarca() {
  var DIARIOS = [99, 100, 145, 146];

  var base = ['name', 'date', 'ref', 'journal_id', 'amount', 'tipo_tarjeta'];
  var extra = ['descripcion_tipo_tarjeta', 'x_studio_codigo_autorizacion_tarjeta'];

  function leer(dominio, campos, limite, orden) {
    return odooCall_('account.payment', 'search_read', [dominio],
      puenteContextoVitalica_({ fields: campos, limit: limite, order: orden }));
  }

  /* Los campos de Studio pueden no existir con ese nombre exacto. Si fallan,
     se sigue con los basicos en vez de quedarse sin diagnostico. */
  var campos = base.concat(extra);
  try {
    leer([['id', '=', 0]], campos, 1, 'id desc');
  } catch (e) {
    Logger.log('AVISO: algun campo de Studio no existe. Sigo con los basicos.');
    Logger.log('  ' + String(e.message || e));
    campos = base;
  }

  var vacios = leer([['journal_id', 'in', DIARIOS],
                     ['company_id', '=', PUENTE_EMPRESA],
                     '|', ['tipo_tarjeta', '=', false], ['tipo_tarjeta', '=', '']],
                    campos, 200, 'date desc');

  Logger.log('=== COBROS CON TARJETA SIN DENOMINACION: ' + vacios.length + ' ===');
  for (var i = 0; i < vacios.length; i++) {
    var p = vacios[i];
    Logger.log('  ' + p.date + '  ' + p.name + '  ' + (p.journal_id ? p.journal_id[1] : '?') +
               '  ' + p.amount + '  ref=' + (p.ref || '(sin ref)'));
  }

  /* LA DESCRIPCION TAMBIEN ES OBLIGATORIA, y la dejan vacia los cobros que
     el equipo registra a mano en el mostrador. Se separan por la referencia:
     los de la web llevan "factura/ticket/autorizacion" --dos barras-- y los
     del mostrador no. */
  var sinDesc = leer([['journal_id', 'in', DIARIOS],
                      ['company_id', '=', PUENTE_EMPRESA],
                      '|', ['descripcion_tipo_tarjeta', '=', false],
                           ['descripcion_tipo_tarjeta', '=', '']],
                     campos, 200, 'date desc');

  var deLaWeb = 0;
  for (var d = 0; d < sinDesc.length; d++) {
    if (String(sinDesc[d].ref || '').split('/').length >= 3) deLaWeb++;
  }
  Logger.log('');
  Logger.log('=== COBROS SIN DESCRIPCION DE TARJETA: ' + sinDesc.length +
             '  (de la web: ' + deLaWeb + ', del mostrador: ' +
             (sinDesc.length - deLaWeb) + ') ===');
  for (var e = 0; e < Math.min(sinDesc.length, 15); e++) {
    var x = sinDesc[e];
    Logger.log('  ' + x.date + '  ' + x.name + '  tipo=' + (x.tipo_tarjeta || 'VACIO') +
               '  ref=' + (x.ref || '-'));
  }

  var ultimos = leer([['journal_id', 'in', DIARIOS],
                      ['company_id', '=', PUENTE_EMPRESA]],
                     campos, 12, 'date desc, id desc');

  Logger.log('');
  Logger.log('=== LOS 12 ULTIMOS COBROS CON TARJETA ===');
  for (var j = 0; j < ultimos.length; j++) {
    var q = ultimos[j];
    Logger.log('  ' + q.date + '  ' + q.name +
               '  tipo=' + (q.tipo_tarjeta || 'VACIO') +
               '  desc=' + (q.descripcion_tipo_tarjeta || 'VACIO') +
               '  aut=' + (q.x_studio_codigo_autorizacion_tarjeta || 'VACIO') +
               '  ref=' + (q.ref || '-'));
  }

  /* LA PRUEBA DE QUE ESTA COMBINACION SIRVE: si la factura tiene CDC, el
     modulo paraguayo le genero el XML. Es la misma comprobacion que haria el
     boton "Descargar xml", pero sobre facturas reales y sin tocar nada. */
  /* LA MEDIDA DE VERDAD: una factura validada sin CDC es una factura que no
     genero su XML y que el cron no va a reintentar. Contarlas sobre las
     facturas --y no sobre los cobros-- es mirar el problema donde duele. */
  var sinCdc = odooCall_('account.move', 'search_read',
    [[['move_type', '=', 'out_invoice'], ['state', '=', 'posted'],
      ['company_id', '=', PUENTE_EMPRESA],
      '|', ['cdc', '=', false], ['cdc', '=', '']]],
    puenteContextoVitalica_({ fields: ['name', 'invoice_date', 'amount_total', 'partner_id'],
                              limit: 400, order: 'invoice_date desc' }));

  Logger.log('');
  Logger.log('=== FACTURAS VALIDADAS SIN CDC (no generaron XML): ' + sinCdc.length + ' ===');
  for (var c = 0; c < Math.min(sinCdc.length, 20); c++) {
    var fc = sinCdc[c];
    Logger.log('  ' + fc.invoice_date + '  ' + fc.name + '  ' + fc.amount_total +
               '  ' + (fc.partner_id ? fc.partner_id[1] : '?'));
  }
  if (sinCdc.length > 20) Logger.log('  ... y ' + (sinCdc.length - 20) + ' mas');

  var MIRAR = ['001-001-0000802', '001-001-0000803', '001-001-0000838'];
  var fact = odooCall_('account.move', 'search_read',
    [[['name', 'in', MIRAR], ['company_id', '=', PUENTE_EMPRESA]]],
    puenteContextoVitalica_({ fields: ['name', 'cdc', 'payment_state', 'state',
                                       'invoice_date', 'amount_total', 'partner_id'],
                              limit: 20 }));

  Logger.log('');
  Logger.log('=== ESAS FACTURAS, GENERARON EL XML? ===');
  for (var g = 0; g < fact.length; g++) {
    var ff = fact[g];
    Logger.log('  id=' + ff.id + '  ' + ff.name + '  ' + ff.invoice_date +
               '  ' + ff.amount_total + '  ' + (ff.partner_id ? ff.partner_id[1] : '?') +
               '  pago=' + ff.payment_state +
               '  CDC=' + (ff.cdc ? 'SI' : 'NO'));
  }
}

function puenteTerminoDePago_(pagoId) {
  var NOMBRES = {
    'efectivo-local': 'Contado',
    'tarjeta-local':  'Contado',
    'transferencia':  'Contado Transferencia',
    /* La tarjeta online es contado igual que la del mostrador: la plata entro
       antes de que el pedido llegara a Odoo. La unica diferencia con
       'tarjeta-local' es donde se paso la tarjeta. */
    'tarjeta':        'Contado'
  };

  var nombre = NOMBRES[String(pagoId || '')];
  if (!nombre) return 0;

  var t = odooCall_('account.payment.term', 'search_read',
    [[['name', '=', nombre]]],
    puenteContextoVitalica_({ fields: ['id'], limit: 1 }));

  return (t && t.length) ? t[0].id : 0;
}

/**
 * Si el contacto está atado a una empresa, se lo pasa a compartido.
 *
 * Odoo no deja crear un pedido de Vitalica a nombre de un contacto de Camping
 * 44: "Empresas incompatibles con los registros". Y la ficha no se puede mover
 * a Vitalica, porque entonces Camping 44 deja de verla y se rompen sus propios
 * pedidos viejos.
 *
 * Vaciar la empresa es lo contrario de mover: la ficha pasa a ser visible para
 * las dos. No se le quita nada a nadie, y es lo que una libreta de contactos
 * compartida debería haber tenido desde el principio.
 *
 * Solo toca el campo company_id. Nombre, RUC, dirección y el historial quedan
 * intactos. Y se anota, porque es una escritura sobre datos que también usa
 * Camping 44 y tiene que poder verse.
 */
function puenteContactoCompartido_(partner) {
  /* company_id viene como [id, "nombre"] si está atado, o false si ya es
     compartido. false es lo que queremos: no hay nada que hacer. */
  if (!partner.company_id) return;

  var de = Array.isArray(partner.company_id) ? partner.company_id[1] : partner.company_id;
  odooCall_('res.partner', 'write', [[partner.id], { company_id: false }],
            puenteContextoVitalica_({}));
  puenteAnotar_('CONTACTO', 'res.partner ' + partner.id,
                'pasado de "' + de + '" a compartido', 0);
  Logger.log('  contacto ' + partner.id + ': de "' + de + '" a compartido');
}

/* COMPLETAR UN CONTACTO QUE YA EXISTE PERO LE FALTAN CAMPOS  ·  30/10/2026
   ---------------------------------------------------------------------------
   Llenar los campos al CREAR arregla a los clientes nuevos, no a los que ya
   estan cargados. "Bancard Pruebas" es justamente uno de esos: lo creo el
   puente viejo con 'vat' y nada mas, asi que la proxima compra de esa persona
   lo encuentra --y vuelve a fallar al facturar, igual que el 29/10--.

   SOLO LLENA LO QUE ESTA VACIO. Nunca pisa un valor que ya tiene, aunque no
   coincida con lo que calculamos. Si una persona cargo un contacto a mano,
   tuvo la constancia a la vista y sabe mas que esta cuenta; y un contacto de
   contabilidad no es lugar para que un proceso automatico corrija a nadie por
   su cuenta. Lo que se escribe queda anotado en la hoja, como el cambio de
   empresa, para que se pueda revisar despues. */
function puenteContactoFiscalCompleto_(partner, fiscal) {
  if (!fiscal) return;

  var faltan = {};
  var campos = ['vat', 'ruc', 'dv', 'rucdv', 'tipo_identificacion',
                'situacion', 'naturaleza_receptor', 'tipo_documento_receptor',
                'nro_documento'];
  for (var i = 0; i < campos.length; i++) {
    var c = partner[campos[i]];
    /* many2one vacio llega como false; texto vacio como '' o false. */
    var vacio = (c === false || c === null || c === undefined || c === '');
    if (vacio && fiscal[campos[i]]) faltan[campos[i]] = fiscal[campos[i]];
  }

  var lista = Object.keys(faltan);
  if (!lista.length) return;

  odooCall_('res.partner', 'write', [[partner.id], faltan],
            puenteContextoVitalica_({}));
  puenteAnotar_('CONTACTO', 'res.partner ' + partner.id,
                'completado ' + lista.join(', ') + ' (estaban vacios)', 0);
  Logger.log('  contacto ' + partner.id + ' (' + (partner.name || '') +
             '): completado ' + lista.join(', '));
}

/** POST con JSON a la web, y la respuesta ya parseada. */
function puenteWebPost_(url, cuerpo) {
  var resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify(cuerpo)
  });
  try {
    return JSON.parse(resp.getContentText());
  } catch (e) {
    return { ok: false, error: 'La web respondió algo que no es JSON: '
                              + resp.getContentText().slice(0, 200) };
  }
}

/** Instala el disparador de pedidos. Correr UNA sola vez. */
function puenteCrearDisparadorPedidos() {
  /* Si ya hay uno, se BORRA y se crea de nuevo. Antes salía sin hacer nada y
     eso dejaba el disparador viejo —el de cinco minutos— corriendo para
     siempre: cambiar el número acá no servía de nada hasta que alguien lo
     borrara a mano desde el panel de disparadores. */
  var ya = ScriptApp.getProjectTriggers();
  for (var i = 0; i < ya.length; i++) {
    if (ya[i].getHandlerFunction() === 'puenteEmpujarPedidos') {
      ScriptApp.deleteTrigger(ya[i]);
      Logger.log('Saqué el disparador anterior.');
    }
  }
  /* CADA MINUTO, NO CADA CINCO  ·  19/10/2026
     ------------------------------------------------------------------------
     Empezó en cinco y la primera prueba con Diego fue "llega pero tarda
     muchísimo". Tenía razón: cinco minutos mirando Odoo sin que aparezca nada
     se sienten eternos, sobre todo cuando estás mostrando que funciona.

     Uno es el mínimo que permite Apps Script. Son 1.440 corridas por día, y
     las que no encuentran nada salen en uno o dos segundos sin escribir en la
     planilla: unos 40 minutos de ejecución diarios contra las 6 horas que da
     Workspace. Entra holgado.

     Más rápido que esto no se puede por disparador. Si algún día hace falta
     que sea instantáneo, habría que avisarle a Apps Script desde la web al
     guardar el pedido — y eso choca con que el puente tarda entre 4 y 14
     segundos en responder, que es justo lo que llevó a hacer una cola. */
  ScriptApp.newTrigger('puenteEmpujarPedidos').timeBased().everyMinutes(1).create();
  Logger.log('Listo: los pedidos se mandan a Odoo cada minuto.');
}


/* ==========================================================================
   EL SYNC DIARIO  ·  19/10/2026
   --------------------------------------------------------------------------
   Esto reemplaza las tres herramientas que Facundo corría a mano en su
   máquina y después subía por cPanel:

       sync-clientes.php   → las fichas de clientes y sus listas de precio
       sync-mayorista.php  → los precios de Retail 1/2/3 y Embajadores
       sync-precios.php    → los precios públicos y el stock

   Apps Script llega a los dos lados, así que puede hacer el viaje completo.
   Corre una vez por día de madrugada y nadie toca nada.

   LO QUE SE MANDA SON DATOS, NO ARCHIVOS
   --------------------------------------
   De acá sale una lista de valores. El texto de los archivos lo escribe
   api/datos.php del lado del servidor, validando número por número. Mandar
   el archivo ya armado convertiría este script en una forma de escribir
   código en el servidor, y el secreto que lo protege vive en un config.php
   de un hosting compartido.

   Se instala con puenteCrearDisparadorDiario(), una sola vez.
   ========================================================================== */

/** POST a api/datos.php con el tipo y la lista. */
function puenteMandarDatos_(tipo, datos) {
  var p = PropertiesService.getScriptProperties();
  var base = p.getProperty('WEB_COLA_URL');      // .../api/cola.php
  var sec  = p.getProperty('PUENTE_SECRETO');
  if (!base || !sec) throw new Error('Faltan WEB_COLA_URL o PUENTE_SECRETO.');

  var url = base.replace(/cola\.php$/, 'datos.php');
  var r = puenteWebPost_(url, { secreto: sec, tipo: tipo, datos: datos });
  if (!r || !r.ok) throw new Error('La web rechazó los datos: ' + JSON.stringify(r));
  return r;
}

/* --------------------------------------------------------------------------
   1 · Las fichas de clientes
   -------------------------------------------------------------------------- */
function puenteSyncClientes() {
  var t0 = Date.now();
  var contactos = [];
  var pagina = 0, tanda;

  /* De a 500. Una sola llamada con 7.000 registros arma una respuesta de
     varios megas que a veces corta, y cuando corta no se sabe si quedó a la
     mitad. NO se filtra por empresa: en este Odoo la libreta de contactos es
     una sola para Camping 44 y Vitalica. */
  do {
    tanda = odooCall_('res.partner', 'search_read',
      [[['vat', '!=', false], ['customer_rank', '>', 0]]],
      puenteContextoVitalica_({
        fields: ['name', 'vat', 'city', 'street', 'street2', 'email',
                 'property_product_pricelist'],
        limit: 500, offset: pagina * 500, order: 'id asc'
      }));
    contactos = contactos.concat(tanda);
    pagina++;
  } while (tanda.length === 500 && pagina < 40);

  Logger.log('Contactos leídos de Odoo: ' + contactos.length);

  var filas = [];
  for (var i = 0; i < contactos.length; i++) {
    var c = contactos[i];

    var ruc = String(c.vat || '').toUpperCase().replace(/[^0-9\-]/g, '');
    if (!/^\d{5,10}-\d$/.test(ruc)) continue;        // cédulas sueltas afuera

    /* La lista asignada. 'Público' y las de dólares no cuentan como precio
       especial: la primera es el precio de góndola y las segundas no se
       pueden mostrar en un sitio que cobra en guaraníes. */
    var lista = Array.isArray(c.property_product_pricelist)
              ? String(c.property_product_pricelist[1] || '') : '';
    lista = lista.replace(/\s*\(PYG\)\s*$/, '');
    if (lista === 'Público' || /USD/i.test(lista)) lista = '';

    /* El correo va HASHEADO y solo si hay lista. Sirve para comprobar que
       quien dice ser ese RUC es el dueño de ese correo; guardarlo en claro
       convertiría el archivo en una lista para spam. */
    var correo = String(c.email || '').toLowerCase().trim();
    var hash = (lista && correo) ? puenteSha256_(correo) : '';

    var calle = String(c.street || '').trim();
    var calle2 = String(c.street2 || '').trim();
    if (calle2) calle = (calle + ' ' + calle2).trim();

    filas.push({
      ruc: ruc,
      n: String(c.name || '').trim(),
      c: puenteCiudad_(String(c.city || '')),
      d: calle,
      l: lista,
      e: hash
    });
  }

  var r = puenteMandarDatos_('clientes', filas);
  puenteAnotar_('SYNC', 'clientes', r.guardados + ' fichas', Date.now() - t0);
  Logger.log('Guardadas en la web: ' + r.guardados);
}

/* "ASUNCION (DISTRITO)" → "Asuncion". Odoo las guarda en mayúsculas y con el
   distrito entre paréntesis; al formulario va como la escribiría una persona. */
function puenteCiudad_(c) {
  c = String(c || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (!c) return '';
  return c.toLowerCase().replace(/(^|\s)(\S)/g, function (m, a, b) {
    return a + b.toUpperCase();
  });
}

/* SHA-256 en hexadecimal, igual que hash('sha256', ...) de PHP, para que los
   dos lados comparen lo mismo. */
function puenteSha256_(texto) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto,
                                      Utilities.Charset.UTF_8);
  var s = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] + 256) % 256;
    s += (b < 16 ? '0' : '') + b.toString(16);
  }
  return s;
}

/* --------------------------------------------------------------------------
   2 · Los precios mayoristas
   -------------------------------------------------------------------------- */
function puenteSyncMayorista() {
  var t0 = Date.now();
  var ctx = puenteContextoVitalica_({});

  var nombres = ['Retail 1', 'Retail 2', 'Retail 3', 'Embajadores'];
  var listas = odooCall_('product.pricelist', 'search_read',
    [[['name', 'in', nombres]]],
    puenteContextoVitalica_({ fields: ['id', 'name', 'currency_id'] }));

  var porId = {};
  for (var i = 0; i < listas.length; i++) {
    /* Una lista en otra moneda no se trae: mezclar monedas sin conversión es
       la forma más cara de equivocarse. */
    var mon = Array.isArray(listas[i].currency_id) ? String(listas[i].currency_id[1]) : '';
    if (mon && mon.indexOf('PYG') === -1) continue;
    porId[listas[i].id] = listas[i].name;
  }

  var ids = Object.keys(porId).map(Number);
  if (!ids.length) throw new Error('No se encontró ninguna lista en guaraníes.');

  var items = odooCall_('product.pricelist.item', 'search_read',
    [[['pricelist_id', 'in', ids]]],
    puenteContextoVitalica_({
      /* product_tmpl_id va en la lista porque las reglas de Vitalica apuntan
         al producto, no a la variante. Faltaba, y por eso la primera
         corrección seguía dando cero: el campo llegaba vacío. */
      fields: ['pricelist_id', 'applied_on', 'product_id', 'product_tmpl_id',
               'min_quantity', 'compute_price', 'fixed_price',
               'date_start', 'date_end'] }));

  /* Solo reglas de PRECIO FIJO. Un porcentaje sobre otra lista, o una regla
     por categoría, habría que recalcularla acá y el número podría no
     coincidir con el que factura Odoo.

     LAS DOS FORMAS DE APUNTAR A UN PRODUCTO  ·  19/10/2026
     ------------------------------------------------------------------
     La primera versión solo aceptaba '0_product_variant' y trajo CERO
     precios. Las 200 reglas de Vitalica son '1_product': apuntan al
     producto (product_tmpl_id) y no a la variante, y en esas el campo
     product_id viene vacío.

     Se aceptan las dos. Una regla sobre el producto vale para todas sus
     variantes, así que se emite una fila por cada código de barras. */
  var hoy = new Date();
  var crudas = [];
  var idsVariante = [], idsPlantilla = [];

  for (var j = 0; j < items.length; j++) {
    var it = items[j];
    if (it.compute_price !== 'fixed') continue;
    if (!(Number(it.fixed_price) > 0)) continue;
    if (it.date_start && new Date(it.date_start) > hoy) continue;
    if (it.date_end && new Date(it.date_end) < hoy) continue;

    if (it.applied_on === '0_product_variant' && Array.isArray(it.product_id)) {
      crudas.push(it); idsVariante.push(it.product_id[0]);
    } else if (it.applied_on === '1_product' && Array.isArray(it.product_tmpl_id)) {
      crudas.push(it); idsPlantilla.push(it.product_tmpl_id[0]);
    }
  }

  /* Los códigos de barras, en una sola llamada para las dos formas. La web
     identifica cada variante por el código impreso en el producto, no por el
     id de Odoo. */
  var prods = odooCall_('product.product', 'search_read',
    [['|', ['id', 'in', idsVariante], ['product_tmpl_id', 'in', idsPlantilla]]],
    puenteContextoVitalica_({ fields: ['id', 'barcode', 'name', 'product_tmpl_id'],
                              limit: 2000 }));

  var porVariante = {};     // id de variante → producto
  var porPlantilla = {};    // id de plantilla → [productos]
  for (var k = 0; k < prods.length; k++) {
    if (!prods[k].barcode) continue;        // sin código no se puede aplicar
    porVariante[prods[k].id] = prods[k];
    var t = Array.isArray(prods[k].product_tmpl_id) ? prods[k].product_tmpl_id[0] : null;
    if (t !== null) {
      if (!porPlantilla[t]) porPlantilla[t] = [];
      porPlantilla[t].push(prods[k]);
    }
  }

  var filas = [];
  for (var m = 0; m < crudas.length; m++) {
    var c = crudas[m];
    var nombreLista = porId[Array.isArray(c.pricelist_id) ? c.pricelist_id[0] : c.pricelist_id];
    if (!nombreLista) continue;

    var destino = (c.applied_on === '0_product_variant')
                ? [porVariante[c.product_id[0]]].filter(Boolean)
                : (porPlantilla[c.product_tmpl_id[0]] || []);

    for (var n = 0; n < destino.length; n++) {
      filas.push({
        lista: nombreLista,
        codigo: String(destino[n].barcode),
        nombre: String(destino[n].name || ''),
        desde: Math.max(1, Number(c.min_quantity) || 1),
        precio: Math.round(Number(c.fixed_price))
      });
    }
  }

  var r = puenteMandarDatos_('mayorista', filas);
  puenteAnotar_('SYNC', 'mayorista', r.guardados + ' precios', Date.now() - t0);
  Logger.log('Precios mayoristas guardados: ' + r.guardados);
}

/* --------------------------------------------------------------------------
   3 · Los precios públicos y el stock
   -------------------------------------------------------------------------- */
function puenteSyncPrecios() {
  var t0 = Date.now();
  var p = PropertiesService.getScriptProperties();

  /* EL MAPEO: QUÉ CÓDIGOS DE BARRAS SON DE QUÉ PRODUCTO
     ----------------------------------------------------------------------
     Es el mismo odoo-mapeo.json que usaba la herramienta vieja. Sin él, el
     sync no sabe que esos cinco códigos del Pure Whey son el mismo producto
     del sitio en distintos sabores.

     Se busca en dos lugares, en este orden:

       1. Un archivo del proyecto que declare  var ODOO_MAPEO = { ... }
       2. La propiedad del script ODOO_MAPEO, con el JSON como texto

     Dos caminos porque el primero es más cómodo —se edita como código, con
     resaltado y validación— y el segundo no obliga a tocar el código para
     cambiar un dato. Cualquiera sirve; si están los dos, manda el archivo. */
  var mapa = null;

  if (typeof ODOO_MAPEO !== 'undefined' && ODOO_MAPEO) {
    mapa = ODOO_MAPEO;
  } else {
    try { mapa = JSON.parse(p.getProperty('ODOO_MAPEO') || '{}'); }
    catch (e) { throw new Error('ODOO_MAPEO no es JSON válido.'); }
  }

  var codigos = [];
  for (var id in mapa) {
    for (var i = 0; i < mapa[id].length; i++) codigos.push(String(mapa[id][i]));
  }
  if (!codigos.length) {
    throw new Error('Falta la propiedad ODOO_MAPEO con los códigos de cada producto.');
  }

  var prods = odooCall_('product.product', 'search_read',
    [[['barcode', 'in', codigos]]],
    puenteContextoVitalica_({
      fields: ['barcode', 'list_price', 'qty_available', 'product_tmpl_id'], limit: 2000 }));

  /* EL PRECIO SALE DE LA TARIFA, NO DE list_price  ·  25/11/2026
     ----------------------------------------------------------------------
     Esto publicaba list_price, el precio de venta base del producto. Hoy da
     el mismo numero que la tarifa Publico --se comparo producto por producto
     y coincidian los 16-- y por eso nunca se noto.

     Deja de coincidir en cuanto hay una promocion con fecha: las reglas del
     Black Friday viven en la tarifa y list_price no se entera. Publicando
     list_price, el viernes a las 08:00 la web seguiria mostrando el precio
     de siempre por mas que Odoo tenga la promocion cargada.

     Se lee con el orden propio de Odoo --primero la regla mas especifica--
     y comparando fecha Y hora en UTC, que es como Odoo guarda date_start y
     date_end. Comparar solo el dia prenderia la promocion a las 20:00 del
     jueves y la dejaria viva todo el martes.

     SI ALGO FALLA ACA, SE SIGUE CON list_price. Un precio viejo es malo; no
     publicar ningun precio es peor. */
  var tarifa = {};
  var promoHasta = '';
  try {
    var listas = odooCall_('product.pricelist', 'search_read',
      [[['name', '=', 'P\u00fablico']]],
      puenteContextoVitalica_({ fields: ['id'], limit: 5 }));

    if (listas && listas.length) {
      var items = odooCall_('product.pricelist.item', 'search_read',
        [[['pricelist_id', '=', listas[0].id]]],
        puenteContextoVitalica_({
          fields: ['product_tmpl_id', 'fixed_price', 'compute_price',
                   'min_quantity', 'date_start', 'date_end'],
          limit: 2000,
          order: 'applied_on, min_quantity desc, categ_id desc, id desc' }));

      var ahora = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd HH:mm:ss');
      var porTmpl = {};

      for (var x = 0; x < items.length; x++) {
        var it = items[x];
        if (it.compute_price !== 'fixed') continue;
        if ((Number(it.min_quantity) || 0) > 1) continue;   // mayorista

        var tm = (it.product_tmpl_id && it.product_tmpl_id.length) ? it.product_tmpl_id[0] : 0;
        if (!tm) continue;

        var val = Number(it.fixed_price) || 0;
        var ini = it.date_start ? String(it.date_start) : '';
        var fin = it.date_end   ? String(it.date_end)   : '';

        if (!porTmpl[tm]) porTmpl[tm] = { precio: null, antes: null };

        /* La regla SIN fechas es el precio de siempre: el que va tachado. */
        if (!ini && !fin && porTmpl[tm].antes === null) porTmpl[tm].antes = val;

        if (ini && ini > ahora) continue;   // todavia no rige
        if (fin && fin < ahora) continue;   // vencida

        if (fin && fin > promoHasta) promoHasta = fin;
        /* La primera que llega manda: por eso el 'order' de arriba. */
        if (porTmpl[tm].precio === null) porTmpl[tm].precio = val;
      }

      for (var y = 0; y < prods.length; y++) {
        var pp = prods[y];
        var tid = (pp.product_tmpl_id && pp.product_tmpl_id.length) ? pp.product_tmpl_id[0] : 0;
        if (tid && porTmpl[tid]) tarifa[String(pp.barcode)] = porTmpl[tid];
      }
    }
  } catch (e) {
    tarifa = {};
    promoHasta = '';
    puenteAnotar_('AVISO', 'precios',
      'No se pudo leer la tarifa publica: se publican los precios base y sin ' +
      'promocion. ' + String(e.message || e), 0);
  }

  var porCodigo = {};
  for (var j = 0; j < prods.length; j++) porCodigo[String(prods[j].barcode)] = prods[j];

  var precios = {}, desde = {}, stock = {}, precioVar = {}, stockVar = {};
  /* Las tablas de la promocion. Vacias cuando no hay ninguna vigente. */
  var preciosAntes = {}, precioVarAntes = {}, promoProductos = {};

  for (var pid in mapa) {
    var min = null, max = null, suma = 0, hubo = false;

    for (var k = 0; k < mapa[pid].length; k++) {
      var c = String(mapa[pid][k]);
      var o = porCodigo[c];
      if (!o) continue;

      var regla  = tarifa[c] || null;
      var base   = (regla && regla.precio !== null && regla.precio !== undefined)
                     ? regla.precio : o.list_price;
      var precio = Math.round(Number(base) || 0);
      /* El precio de antes, solo si es MAS ALTO que el que rige: si son
         iguales no hay nada que tachar. */
      var antes  = (regla && regla.antes) ? Math.round(Number(regla.antes) || 0) : 0;
      if (antes && antes > precio) {
        precioVarAntes[c] = antes;
        promoProductos[pid] = Math.round((1 - (precio / antes)) * 100);
      }
      var qty = Math.max(0, Math.round(Number(o.qty_available) || 0));

      /* Un precio en 0 o en 1 Gs no es un precio: es una carga a medias en
         Odoo. Se saltea para que no arrastre el "desde" del producto. */
      if (precio > 1) {
        precioVar[c] = precio;
        if (min === null || precio < min) min = precio;
        if (max === null || precio > max) max = precio;
        hubo = true;
      }
      stockVar[c] = qty;
      suma += qty;
    }

    if (hubo) {
      precios[pid] = min;
      desde[pid] = (max !== min);     // precios distintos → "Desde Gs. X"
      stock[pid] = suma;
    }
  }

  var r = puenteMandarDatos_('precios', {
    precios: precios, desde: desde, stock: stock,
    precioVar: precioVar, stockVar: stockVar,
    preciosAntes: preciosAntes, precioVarAntes: precioVarAntes,
    promoProductos: promoProductos,
    promoHasta: promoHasta ? (promoHasta.replace(' ', 'T') + 'Z') : ''
  });

  puenteAnotar_('SYNC', 'precios', Object.keys(precios).length + ' productos', Date.now() - t0);
  Logger.log('Productos con precio: ' + Object.keys(precios).length);
  Logger.log('Variantes con precio: ' + Object.keys(precioVar).length);
}

/* --------------------------------------------------------------------------
   4 · Los cupones de convenio con gimnasios
   --------------------------------------------------------------------------
   Los 14 codigos (GTCMAR, BIGGCEN, RMLAM...) con el nombre del gimnasio y el
   id de su programa en Odoo.

   PARA QUE: para que la web pueda contestar "ese codigo vale, es de GTC
   Mariscal" sin salir a Odoo. Salir a Odoo desde la web no se puede --SATI
   bloquea la salida-- y aunque se pudiera, el puente tarda entre 4 y 14
   segundos: nadie escribe un cupon y espera catorce segundos.

   QUE ES UN CUPON DE GIMNASIO, exactamente: un loyalty.program de Vitalica,
   activo, con una regla de codigo manual y con "Sucursal de entrega" cargada.
   Ese ultimo campo es el que lo distingue de los otros programas --el de
   nutricionistas, el Bono Embajador-- y es el mismo criterio que usa la
   regla 57 de Odoo para decidir si actua. Si se copiara otro programa, la web
   aceptaria un codigo que despues Odoo trata distinto.
   -------------------------------------------------------------------------- */
function puenteSyncCupones() {
  var t0 = Date.now();

  var reglas = odooCall_('loyalty.rule', 'search_read',
    [[['mode', '=', 'with_code'],
      ['program_id.company_id', '=', PUENTE_EMPRESA],
      ['program_id.active', '=', true],
      ['program_id.x_studio_sucursal_de_entrega', '!=', false]]],
    puenteContextoVitalica_({ fields: ['code', 'program_id'], limit: 200 }));

  if (!reglas.length) throw new Error('Odoo no devolvio ningun cupon de gimnasio.');

  var ids = [];
  for (var i = 0; i < reglas.length; i++) {
    if (Array.isArray(reglas[i].program_id)) ids.push(reglas[i].program_id[0]);
  }

  var prog = odooCall_('loyalty.program', 'search_read',
    [[['id', 'in', ids]]],
    puenteContextoVitalica_({ fields: ['id', 'name', 'reward_ids'], limit: 200 }));

  var nombre = {}, esStaff = {}, premios = [];
  for (var j = 0; j < prog.length; j++) {
    var nom = String(prog[j].name || '').trim();
    /* "GTC Luque · Miembros" se muestra como "GTC Luque": el sufijo es para
       el vendedor en Odoo, al cliente no le dice nada. Lo mismo con "Staff",
       que ademas es lo que marca que el cupon es del personal. */
    esStaff[prog[j].id] = /·\s*Staff\s*$/i.test(nom);
    nombre[prog[j].id] = nom.replace(/\s*·\s*(Miembros|Staff)\s*$/i, '').trim();
    premios = premios.concat(prog[j].reward_ids || []);
  }

  /* EL PORCENTAJE SALE DE ODOO, NO DE LA WEB  ·  05/11/2026
     Los catorce de convenio son 10% y los de staff 15%. Hasta hoy el 10%
     estaba escrito a mano en api/cupon.php; con dos valores distintos eso
     obliga a tocar codigo cada vez que cambie uno, y a que alguien se
     acuerde. Lo que manda es el premio del programa. */
  var pct = {};
  if (premios.length) {
    var rew = odooCall_('loyalty.reward', 'read',
      [premios, ['program_id', 'discount', 'discount_mode']],
      puenteContextoVitalica_({}));
    for (var q = 0; q < rew.length; q++) {
      var rp = Array.isArray(rew[q].program_id) ? rew[q].program_id[0] : 0;
      if (rp && rew[q].discount_mode === 'percent' && !pct[rp]) {
        pct[rp] = Math.round(Number(rew[q].discount) || 0);
      }
    }
  }

  /* QUIENES PUEDEN USAR UN CODIGO DE STAFF
     --------------------------------------------------------------------
     Los contactos con la etiqueta "Staff gimnasio". La lista es UNA SOLA y
     vale para todos los codigos de staff, no una por gimnasio.

     POR QUE NO SE ATA CADA UNO A SU GIMNASIO: el contacto tiene el campo
     "Gimnasio:" (x_studio_gimnasio) y el programa tiene su nombre, pero no
     coinciden. Medido el 5/11: de los 14 gimnasios con convenio, 6 no
     existen en la lista x_gimnasios --Villa Elisa, Asuncion Centro,
     Fernando Norte, Fernando Sur, RM Lambare-- y Mariscal figura como
     "GTC - Mariscal Lopez". Atar el control a ese campo dejaria afuera al
     staff de seis gimnasios sin motivo visible.

     Cual codigo use decide a que gimnasio se le atribuye la venta, y de eso
     se encarga Odoo con el programa. Cuando x_gimnasios este completo se
     puede ajustar: acá y en api/cupones.php, un lugar cada uno. */
  var documentos = [];
  var etiquetas = odooCall_('res.partner.category', 'search_read',
    [[['name', '=ilike', 'Staff gimnasio']]],
    puenteContextoVitalica_({ fields: ['id'], limit: 5 }));

  if (etiquetas.length) {
    var gente = odooCall_('res.partner', 'search_read',
      [[['category_id', 'in', etiquetas.map(function (e) { return e.id; })]]],
      puenteContextoVitalica_({ fields: ['vat'], limit: 500 }));
    for (var g = 0; g < gente.length; g++) {
      var vat = String(gente[g].vat || '').replace(/\D/g, '');
      if (vat.length >= 5) documentos.push(vat);
    }
  }

  var filas = [];
  for (var k = 0; k < reglas.length; k++) {
    var r = reglas[k];
    var pid = Array.isArray(r.program_id) ? r.program_id[0] : 0;
    var cod = String(r.code || '').toUpperCase().trim();
    if (!cod || !pid || !nombre[pid]) continue;

    var fila = { codigo: cod, gimnasio: nombre[pid], programa: pid };
    if (pct[pid]) fila.porcentaje = pct[pid];
    /* QUIEN PUEDE USAR UN CUPON DE STAFF LO DECIDE EL DATO  ·  25/11/2026
       --------------------------------------------------------------------
       El puente desplegado tenia un  var PUENTE_STAFF_LIBRE = true  puesto a
       mano --nunca estuvo en este archivo-- para que el personal pudiera
       comprar mientras se cargaban las etiquetas "Staff gimnasio" en Odoo.
       Quedo prendido, y con el prendido la fila se publicaba SIN la marca de
       staff: los quince codigos *STA daban 15% a cualquiera que los supiera.

       Ahora la condicion es el dato mismo. Si sabemos quienes son --hay
       documentos con la etiqueta-- el cupon se marca y la web exige
       documento. Si no sabemos, no se marca, que es lo que hacia la bandera,
       pero se arregla SOLO el dia que alguien cargue las etiquetas y mientras
       tanto queda avisado en la planilla en vez de en silencio.

       Una bandera a mano hay que acordarse de apagarla; un dato no. */
    if (esStaff[pid] && documentos.length) {
      fila.staff = true;
      fila.documentos = documentos;
    } else if (pct[pid] && pct[pid] !== 10) {
      /* Un programa que descuenta distinto del 10% y no dice "Staff" en el
         nombre es, casi seguro, un cupon de staff mal nombrado. Y ese error
         es caro: sin la marca, la web lo trata como cupon de convenio y lo
         acepta de cualquiera. Se avisa en vez de dejarlo pasar callado. */
      puenteAnotar_('AVISO', 'cupones',
        'El cupon ' + cod + ' (' + nombre[pid] + ') descuenta ' + pct[pid] +
        '% y no esta marcado como Staff. Si es del personal, al nombre del ' +
        'programa en Odoo le falta terminar en " · Staff".', 0);
    }
    filas.push(fila);
  }

  /* SI NO SABEMOS QUIENES SON, QUE SE SEPA  ·  25/11/2026
     Sin contactos con la etiqueta "Staff gimnasio" los cupones *STA se
     publican sin marca y los puede usar cualquiera. Es lo que pasaba en
     silencio. Ahora queda escrito en la planilla en cada sync. */
  if (!documentos.length) {
    puenteAnotar_('AVISO', 'cupones',
      'Ningun contacto tiene la etiqueta "Staff gimnasio". Los cupones de ' +
      'staff se publican SIN control: los puede usar cualquiera que sepa el ' +
      'codigo. Cargar las etiquetas en Odoo y volver a correr este sync.', 0);
  }

  var res = puenteMandarDatos_('cupones', filas);
  puenteAnotar_('SYNC', 'cupones', res.guardados + ' cupones', Date.now() - t0);
  Logger.log('Cupones de gimnasio guardados: ' + res.guardados);
  for (var m = 0; m < filas.length; m++) {
    Logger.log('  ' + filas[m].codigo + '  ->  ' + filas[m].gimnasio);
  }
}

/* --------------------------------------------------------------------------
   5 · El stock de cada almacen, para los stands de gimnasio
   --------------------------------------------------------------------------
   El cliente escanea el QR del stand y tiene que ver SOLO lo que hay en ese
   gimnasio. El sync de precios no alcanza: trae qty_available, que es el
   total de Vitalica, y ofreceria en Luque algo que esta en Lambare. Vender
   lo que no esta en el estante es peor que no ofrecerlo.

   SE TRAEN LOS 18 ALMACENES, NO LOS 14 DE GIMNASIO.
   --------------------------------------------------------------------------
   Podria filtrar por nombre --los de gimnasio empiezan con "Gimnasio"-- o
   llevar una lista de ids en una propiedad del script. Las dos envejecen: la
   primera se rompe el dia que alguien cargue "GTC Luque" sin el prefijo, la
   segunda el dia que abran un gimnasio y nadie se acuerde de esta lista.

   Son dieciocho almacenes. Traerlos todos cuesta lo mismo y no hay nada que
   mantener: QUIEN ES UN STAND LO DECIDE LA TABLA stands DE LA WEB, por su
   almacen_id. Si manana hay un gimnasio nuevo, su stock ya esta sincronizado
   antes de que exista el stand.

   UNA LLAMADA POR ALMACEN, a proposito. stock.quant tiene warehouse_id, pero
   es un campo calculado y filtrar por el no es confiable en todas las
   versiones. Preguntar "que hay debajo de la ubicacion raiz de este almacen"
   es inequivoco, y dieciocho llamadas cada quince minutos no le pesan a nadie.

   El disponible es cantidad MENOS reservado: lo reservado ya tiene duenho,
   esta esperando que alguien lo venga a buscar.
   -------------------------------------------------------------------------- */
/* --------------------------------------------------------------------------
   EL STOCK LIBRE DE UN ALMACEN, EN UNA SOLA LLAMADA
   --------------------------------------------------------------------------
   free_qty es el campo que Odoo calcula como "a mano menos reservado", que es
   exactamente lo que importa: las dos unidades de Flex Xplode que habia en CG
   Performance el 27/11 estaban a mano Y reservadas para el pedido anterior.
   Quien mire qty_available ve dos y vende lo que ya tiene duenho.

   El almacen se elige por contexto. En Odoo 17 la llave es 'warehouse'; en 18
   paso a llamarse 'warehouse_id'. Si algun dia se actualiza la base y este
   control empieza a devolver el stock de toda Vitalica, es esta linea.
   -------------------------------------------------------------------------- */
function puenteStockLibreEnAlmacen_(almacenId, ids) {
  if (!almacenId || !ids || !ids.length) return null;

  var r = odooCall_('product.product', 'read', [ids, ['free_qty']],
    puenteContextoVitalica_({ context: { warehouse: Number(almacenId) } }));

  var libre = {};
  for (var i = 0; i < r.length; i++) libre[r[i].id] = Number(r[i].free_qty) || 0;
  return libre;
}

/* Devuelve el texto de la nota, o '' si no falta nada. Nunca tira: un pedido
   no se pierde porque no se haya podido mirar el stock. Si Odoo no contesta,
   la nota lo dice, que es lo pedido: que se revise, no que se frene. */
function puenteAvisoStockGimnasio_(gymStand, items, ped) {
  if (!gymStand || !gymStand.almacen || !items || !items.length) return '';

  /* El nombre del programa puede venir con el sufijo " . Miembros"; en una
     nota que lee el que prepara el pedido, ese sufijo es ruido. */
  var gimnasio = String(gymStand.nombre || '')
    .replace(/\s*·\s*(Miembros|Staff)\s*$/i, '').trim() || 'el gimnasio';

  /* El mismo producto puede venir en dos renglones. Si se preguntara por cada
     renglon suelto, dos pedidos de 1 unidad contra 1 disponible darian los dos
     por buenos. */
  var pedido = {}, orden = [], nombre = {};
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it.id) continue;
    if (!pedido[it.id]) { pedido[it.id] = 0; orden.push(it.id); nombre[it.id] = it.nombre; }
    pedido[it.id] += Number(it.cantidad) || 0;
  }
  if (!orden.length) return '';

  var libre;
  try {
    libre = puenteStockLibreEnAlmacen_(gymStand.almacen, orden);
  } catch (e) {
    puenteAnotar_('AVISO', 'stock gimnasio',
      'No se pudo leer el stock de ' + gimnasio + ' para el pedido ' +
      (ped && ped.numero ? ped.numero : '') + ': ' + String(e.message || e), 0);
    return 'STOCK NO VERIFICADO — no se pudo consultar el stock de ' + gimnasio +
           ' al crear el pedido. Revisar antes de preparar la entrega.';
  }
  if (!libre) return '';

  var faltan = [];
  for (var j = 0; j < orden.length; j++) {
    var pid = orden[j];
    var hay = libre[pid];
    if (hay === undefined) continue;        // el producto no existe: no es tema de stock
    if (hay < pedido[pid]) {
      faltan.push('· ' + (nombre[pid] || pid) + ': pedidas ' + pedido[pid] +
                  ', libres ' + Math.max(0, Math.floor(hay)));
    }
  }
  if (!faltan.length) return '';

  return 'A RETIRAR CON PRÓXIMA REPOSICIÓN – sin stock en ' + gimnasio +
         ' al momento del pedido\n' + faltan.join('\n');
}

/* --------------------------------------------------------------------------
   QUE GIMNASIO DESPACHA DE CADA ALMACEN
   --------------------------------------------------------------------------
   La web conoce el gimnasio por su NOMBRE: es lo que resuelve api/pedido.php
   y lo que queda escrito en el pedido. El stock, en cambio, viaja por
   almacen_id. Sin este puente entre los dos, el archivo de stock no se puede
   leer desde un pedido y el checkout no tiene con que avisar.

   NO HAY NADA QUE CARGAR A MANO. La relacion ya existe en Odoo: es
   x_studio_almacen_del_gimnasio del programa de lealtad, el mismo campo con
   el que se elige el deposito de la venta. Un gimnasio nuevo queda
   relacionado solo, el dia que marketing cargue su programa.

   El nombre se recorta igual que en puenteSyncCupones --sin el sufijo de
   Miembros ni el de Staff-- porque asi es como llega al pedido. Si no
   coincidieran, el control no encontraria el almacen y dejaria pasar todo
   en silencio.

   Es una lista y no un nombre porque dos programas del mismo gimnasio
   --Miembros y Staff-- apuntan al mismo almacen.
   -------------------------------------------------------------------------- */
function puenteGimnasiosPorAlmacen_() {
  var reglas = odooCall_('loyalty.rule', 'search_read',
    [[['mode', '=', 'with_code'],
      ['program_id.company_id', '=', PUENTE_EMPRESA],
      ['program_id.active', '=', true],
      ['program_id.x_studio_sucursal_de_entrega', '!=', false]]],
    puenteContextoVitalica_({ fields: ['program_id'], limit: 200 }));

  var ids = [];
  for (var i = 0; i < reglas.length; i++) {
    var pid = Array.isArray(reglas[i].program_id) ? reglas[i].program_id[0] : 0;
    if (pid && ids.indexOf(pid) === -1) ids.push(pid);
  }
  if (!ids.length) return {};

  var prog = odooCall_('loyalty.program', 'read',
    [ids, ['id', 'name', 'x_studio_almacen_del_gimnasio']],
    puenteContextoVitalica_({}));

  var porAlmacen = {};
  for (var j = 0; j < prog.length; j++) {
    var alm = Array.isArray(prog[j].x_studio_almacen_del_gimnasio)
      ? prog[j].x_studio_almacen_del_gimnasio[0] : 0;
    if (!alm) continue;
    var nom = String(prog[j].name || '')
      .replace(/\s*·\s*(Miembros|Staff)\s*$/i, '').trim();
    if (!nom) continue;
    if (!porAlmacen[alm]) porAlmacen[alm] = [];
    if (porAlmacen[alm].indexOf(nom) === -1) porAlmacen[alm].push(nom);
  }
  return porAlmacen;
}

function puenteSyncStockStands() {
  var t0 = Date.now();

  var almacenes = odooCall_('stock.warehouse', 'search_read',
    [[['company_id', '=', PUENTE_EMPRESA]]],
    puenteContextoVitalica_({ fields: ['id', 'name', 'code', 'view_location_id'], limit: 100 }));

  if (!almacenes.length) throw new Error('Odoo no devolvio ningun almacen de Vitalica.');

  var porAlmacen = {};   // almacen_id -> { producto_id: disponible }
  var idsProducto = {};
  var nombreAlmacen = {};

  /* De que gimnasio es cada almacen. Viaja junto al stock porque es la unica
     llave que la web tiene cuando valida un pedido de retiro en el stand.

     Si falla, el sync sigue: la pagina del QR funciona sin esto --ahi el
     stand ya se identifica por almacen_id-- y el control del checkout se
     queda sin saber que almacen mirar, que es el caso "no se nada" y deja
     comprar. Perder el aviso es malo; perder el sync entero es peor. */
  var gimPorAlmacen = {};
  try {
    gimPorAlmacen = puenteGimnasiosPorAlmacen_();
  } catch (e) {
    puenteAnotar_('AVISO', 'stock stands',
      'No se pudo leer que gimnasio despacha de cada almacen: ' +
      String(e.message || e), 0);
  }

  for (var i = 0; i < almacenes.length; i++) {
    var a = almacenes[i];
    var raiz = Array.isArray(a.view_location_id) ? a.view_location_id[0] : 0;
    if (!raiz) continue;
    nombreAlmacen[a.id] = String(a.name || '');

    /* usage = internal deja afuera las ubicaciones de transito, de cliente y
       de perdida, que tambien cuelgan del arbol y no son mercaderia en el
       estante. */
    var quants = odooCall_('stock.quant', 'search_read',
      [[['location_id', 'child_of', raiz],
        ['location_id.usage', '=', 'internal']]],
      puenteContextoVitalica_({
        fields: ['product_id', 'quantity', 'reserved_quantity'], limit: 5000 }));

    var acum = {};
    for (var j = 0; j < quants.length; j++) {
      var q = quants[j];
      var pid = Array.isArray(q.product_id) ? q.product_id[0] : 0;
      if (!pid) continue;
      var disp = (Number(q.quantity) || 0) - (Number(q.reserved_quantity) || 0);
      acum[pid] = (acum[pid] || 0) + disp;
      idsProducto[pid] = true;
    }

    /* El almacen entra en la lista AUNQUE NO TENGA NADA, y eso no es un
       descuido. Del otro lado, stand.php distingue "este almacen esta
       sincronizado y no tiene stock" de "de este almacen no se nada": lo
       primero se le muestra al cliente como "sin stock", lo segundo es un
       error y no se muestra un catalogo vacio. Si los almacenes vacios no
       viajaran, los dos casos serian el mismo. */
    porAlmacen[a.id] = acum;
  }

  /* Los datos del producto, en UNA sola llamada para todos los almacenes.
     El codigo de barras es la llave con la que la web cruza el producto de
     Odoo contra su propio catalogo --el mismo odoo-mapeo.json que usa el
     sync de precios-- y asi el stand muestra la foto y el nombre lindo en
     vez de un renglon pelado. */
  var ids = Object.keys(idsProducto).map(Number);
  var datosProd = {};
  if (ids.length) {
    var prods = odooCall_('product.product', 'search_read',
      [[['id', 'in', ids]]],
      puenteContextoVitalica_({
        fields: ['id', 'name', 'barcode', 'list_price'], limit: 5000 }));
    for (var k = 0; k < prods.length; k++) {
      datosProd[prods[k].id] = {
        nombre:  String(prods[k].name || ''),
        barcode: String(prods[k].barcode || ''),
        precio:  Math.round(Number(prods[k].list_price) || 0)
      };
    }
  }

  /* Se arma la lista final. Solo disponible > 0: lo que no hay no se manda,
     y asi el archivo que viaja es la decima parte. */
  var almacenesSalida = [];
  var conStock = 0;
  for (var aid in porAlmacen) {
    var filas = [];
    for (var p in porAlmacen[aid]) {
      var d = Math.floor(porAlmacen[aid][p] + 1e-9);
      if (d <= 0) continue;
      var info = datosProd[p];
      if (!info || !info.nombre) continue;
      filas.push({
        producto_id: Number(p),
        producto:    info.nombre,
        barcode:     info.barcode,
        precio:      info.precio,
        disponible:  d
      });
      conStock++;
    }
    almacenesSalida.push({
      almacen_id: Number(aid),
      almacen:    nombreAlmacen[aid] || '',
      gimnasios:  gimPorAlmacen[aid] || [],
      productos:  filas
    });
  }

  var res = puenteMandarDatos_('stock-stands', almacenesSalida);

  puenteAnotar_('SYNC', 'stock stands',
                almacenesSalida.length + ' almacenes, ' + conStock + ' con stock',
                Date.now() - t0);
  Logger.log('Almacenes sincronizados: ' + almacenesSalida.length);
  for (var m = 0; m < almacenesSalida.length; m++) {
    Logger.log('  ' + almacenesSalida[m].almacen + ': ' +
               almacenesSalida[m].productos.length + ' productos con stock');
  }
}

/**
 * Instala el disparador del stock de stands. Correr UNA sola vez.
 *
 * Cada 15 minutos, y aparte del sync diario de las 4 AM. Son dos ritmos
 * distintos porque miden cosas distintas: un precio cambia cuando alguien lo
 * cambia, el stock de un stand cambia cada vez que alguien compra. Quince
 * minutos es el atraso maximo con el que un cliente puede ver algo que ya no
 * esta; el pedido vuelve a verificar antes de cobrar, asi que no se vende.
 */
function puenteCrearDisparadorStock() {
  var ya = ScriptApp.getProjectTriggers();
  for (var i = 0; i < ya.length; i++) {
    if (ya[i].getHandlerFunction() === 'puenteSyncStockStands') ScriptApp.deleteTrigger(ya[i]);
  }
  ScriptApp.newTrigger('puenteSyncStockStands').timeBased().everyMinutes(15).create();
  Logger.log('Listo: el stock de los stands se sincroniza cada 15 minutos.');
}

/* --------------------------------------------------------------------------
   Los tres juntos, que es lo que corre el disparador.
   Si uno falla, los otros siguen: que no haya precios mayoristas no es motivo
   para quedarse sin stock actualizado.
   -------------------------------------------------------------------------- */
function puenteSyncDiario() {
  var tareas = [
    ['clientes',  puenteSyncClientes],
    ['mayorista', puenteSyncMayorista],
    ['precios',   puenteSyncPrecios],
    /* Los cupones de gimnasio. Van ultimos porque son los mas chicos y los que
       menos duele perder: si este falla, los precios y los clientes ya se
       actualizaron. Cada tarea va en su propio try, asi que uno roto no frena
       a los otros. */
    ['cupones',   puenteSyncCupones]
  ];
  for (var i = 0; i < tareas.length; i++) {
    try {
      Logger.log('— ' + tareas[i][0] + ' —');
      tareas[i][1]();
    } catch (err) {
      var msg = String(err.message || err);
      puenteAnotar_('ERROR', 'sync ' + tareas[i][0], msg, 0);
      Logger.log('  FALLÓ: ' + msg);
    }
  }
  Logger.log('Sync diario terminado.');
}

/** Instala el disparador diario. Correr UNA sola vez. */
function puenteCrearDisparadorDiario() {
  var ya = ScriptApp.getProjectTriggers();
  for (var i = 0; i < ya.length; i++) {
    if (ya[i].getHandlerFunction() === 'puenteSyncDiario') ScriptApp.deleteTrigger(ya[i]);
  }
  /* A las 4 de la mañana: Odoo está quieto, nadie está comprando, y si algo
     falla hay toda la mañana para arreglarlo antes de que importe. */
  ScriptApp.newTrigger('puenteSyncDiario').timeBased().atHour(4).everyDays(1).create();
  Logger.log('Listo: el sync corre todos los días entre las 4 y las 5 de la mañana.');
}


/**
 * UN PEDIDO DE PRUEBA SIN GASTAR UN PEDIDO DE VERDAD.
 *
 * Correla con el boton Ejecutar. Arma un pedido falso y se lo pasa a
 * puenteCrearPedidoEnOdoo_, que es EXACTAMENTE la misma funcion que usan los
 * pedidos reales: si esto entra bien, entran bien.
 *
 * Lo que NO hace, y por eso sirve:
 *   - no toca la web ni la cola de pedidos
 *   - no manda ningun correo, ni al equipo ni al cliente
 *   - no crea ningun contacto: usa el RUC de Facundo, que ya existe en Odoo
 *
 * Lo que SI hace: deja un presupuesto en borrador en Odoo, con referencia
 * PRUEBA-BORRAR para encontrarlo facil. Hay que borrarlo despues. El numero
 * queda en el registro de ejecucion.
 */
/**
 * Lo mismo, pero CON UN CUPON DE GIMNASIO.
 *
 * Corre las tres entregas una atras de otra --gimnasio, salon y domicilio--,
 * deja los tres presupuestos en borrador y escribe en el registro como quedo
 * cada uno. Hay que borrarlos despues; los numeros quedan abajo.
 *
 * POR QUE EXISTE: probar esto con un pedido de verdad cuesta un pedido de
 * verdad, y ya pasamos por eso. Esta funcion usa EXACTAMENTE el mismo camino
 * --puenteCrearPedidoEnOdoo_ y puenteAplicarCuponGym_-- asi que si esto sale
 * bien, un pedido real sale bien.
 *
 * No manda correos, no toca la web y no crea contactos: usa el RUC de Facundo,
 * que ya existe en Odoo.
 */
function puentePruebaCupon() {
  var CODIGO = 'GTCMAR';
  var creados = [];

  ['gimnasio', 'salon', 'domicilio'].forEach(function (donde) {
    var ped = {
      numero: 'PRUEBA-CUPON-' + donde,
      cliente: {
        nombre:    'Facundo Gabriel Colman Vera',
        email:     '',
        telefono:  '',
        docTipo:   'ruc',
        documento: '4696950-0',
        ciudad:    'Asunción',
        direccion: 'Avenida General Santos',
        local:     ''
      },
      items: [{
        codigo:      '5901330063985',
        nombre:      'Whey Protein Complex 100%',
        cantidad:    1,
        precio_unit: 330000
      }],
      entrega:      'Prueba del cupón',
      entregaTipo:  (donde === 'domicilio') ? 'gran-asuncion' : 'retiro',
      pago:         'Transferencia bancaria',
      pagoId:       'transferencia',
      cupon:        CODIGO,
      /* El descuento NO se manda: con cupon de gimnasio lo pone Odoo. Se deja
         en 0 a proposito para comprobar que el puente no lo usa. */
      descuento:    0,
      entregaCupon: donde,
      gimnasioCupon: ''
    };

    Logger.log('');
    Logger.log('=== ENTREGAR EN: ' + donde + ' ===');

    try {
      var id = puenteCrearPedidoEnOdoo_(ped);
      creados.push(id);

      var o = odooCall_('sale.order', 'read',
        [[id], ['name', 'state', 'x_studio_modalidad_de_entrega',
                'x_studio_entrega_cupon', 'warehouse_id', 'partner_shipping_id',
                'amount_total']],
        puenteContextoVitalica_({}))[0];

      Logger.log('  Presupuesto: ' + o.name + ' (' + o.state + ')  id ' + id);
      Logger.log('  Modalidad:   ' + (o.x_studio_modalidad_de_entrega || 'VACIO'));
      Logger.log('  Entregar en: ' + (o.x_studio_entrega_cupon || 'VACIO'));
      Logger.log('  Almacen:     ' + (o.warehouse_id ? o.warehouse_id[1] : '-'));
      Logger.log('  Entregar a:  ' + (o.partner_shipping_id ? o.partner_shipping_id[1] : '-'));
      Logger.log('  TOTAL:       ' + o.amount_total);

      var ls = odooCall_('sale.order.line', 'search_read',
        [[['order_id', '=', id]]],
        puenteContextoVitalica_({ fields: ['name', 'price_unit', 'is_reward_line', 'reward_id'],
                                  order: 'sequence,id' }));
      for (var i = 0; i < ls.length; i++) {
        Logger.log('    ' + (ls[i].is_reward_line ? '[RECOMPENSA] ' : '[linea]      ')
          + 'unit=' + ls[i].price_unit + '  '
          + String(ls[i].name || '').split('\n')[0].substring(0, 55));
      }
    } catch (err) {
      Logger.log('  FALLO: ' + String(err.message || err));
    }
  });

  Logger.log('');
  Logger.log('=== HAY QUE BORRAR ESTOS PRESUPUESTOS: ' + creados.join(', ') + ' ===');
}


/**
 * Lo mismo, pero CON ENVIO A DOMICILIO.
 *
 * puentePruebaPedido() usa retiro, asi que nunca toca la linea de envio: hay
 * que probarla aparte. Esta crea un pedido a Gran Asuncion con 30.000 de
 * flete y escribe en el registro como quedaron las lineas y el total.
 *
 * QUE TIENE QUE DAR: dos lineas --el producto y el envio-- y un total de
 * 210.000, que es 180.000 + 30.000. Si el total da 180.000 la linea no se
 * agrego; si el registro dice "No existe el producto DELIVERY VITALICA",
 * alguien renombro el producto en Odoo.
 *
 * Deja el presupuesto en borrador y dice cual hay que borrar.
 */
/**
 * PROBAR LA FACTURACION SIN PASAR POR BANCARD
 *
 * Hace el camino entero de un pedido pagado con tarjeta: crea la venta, la
 * confirma, emite la factura, la valida y le asocia el cobro en el diario de
 * tarjetas de credito.
 *
 * OJO, ESTO EMITE UNA FACTURA DE VERDAD. Consume un numero del timbrado
 * 001-001 y a las 4 horas SIFEN se la manda al cliente. El cliente aca es
 * Facundo, asi que la recibe el. Para anularla hay que hacerlo desde Odoo
 * ANTES de que SIFEN la mande; despues es nota de credito.
 *
 * Si lo que se quiere es solo ver que el mecanismo anda sin emitir nada,
 * cambiar SOLO_HASTA_BORRADOR a true: llega hasta la factura en borrador,
 * que se borra sin consecuencias.
 */
function puentePruebaFactura() {
  var SOLO_HASTA_BORRADOR = false;

  var ped = {
    numero: 'PRUEBA-FACTURA',
    cliente: {
      nombre:    'Facundo Gabriel Colman Vera',
      email:     '',
      telefono:  '',
      docTipo:   'ruc',
      documento: '4696950-0',
      ciudad:    'Asunci\u00f3n',
      direccion: 'Avenida General Santos',
      local:     'Vitalica \u2014 Avda. Artigas 2061, San Estanislao, Asunci\u00f3n'
    },
    items: [{
      codigo:      '5901330026430',
      nombre:      'L-Glutamine Powder',
      cantidad:    1,
      precio_unit: 180000
    }],
    entrega:     'Retiro en nuestro local',
    entregaTipo: 'retiro',
    pago:        'Tarjeta de cr\u00e9dito o d\u00e9bito',
    pagoId:      'tarjeta',
    cupon:       '',
    descuento:   0,
    envio:       0,
    total:       180000,
    /* Lo que mandaria Bancard despues de cobrar */
    pagoTipo:    'credit',
    pagoAut:     '929801',
    pagoTicket:  '2119277978',
    pagoMarca:   'VISA',
    pagoTarjeta: '490786******0016'
  };

  var id = puenteCrearPedidoEnOdoo_(ped);
  var o = odooCall_('sale.order', 'read', [[id], ['name', 'state', 'payment_term_id']],
                    puenteContextoVitalica_({}))[0];

  Logger.log('--- LA VENTA ---');
  Logger.log('  ' + o.name + '  (' + o.state + ')   id ' + id);
  Logger.log('  Termino de pago: ' +
             (o.payment_term_id ? o.payment_term_id[1] : 'VACIO \u2014 revisar'));

  if (SOLO_HASTA_BORRADOR) {
    Logger.log('');
    Logger.log('Freno antes de facturar. Borrar la venta ' + o.name + ' a mano.');
    return;
  }

  Logger.log('');
  Logger.log('--- FACTURANDO ---');
  var resultado = puenteCobrarYFacturar_(id, ped);
  Logger.log('  ' + resultado);

  Logger.log('');
  Logger.log('=== HAY QUE ANULAR ESTO ANTES DE QUE SIFEN LO MANDE (4 horas) ===');
  Logger.log('    venta ' + o.name + '   id ' + id);
}


function puentePruebaEnvio() {
  var ENVIO = 30000;
  var ped = {
    numero: 'PRUEBA-BORRAR',
    cliente: {
      nombre:    'Facundo Gabriel Colman Vera',
      email:     '',
      telefono:  '',
      docTipo:   'ruc',
      documento: '4696950-0',
      ciudad:    'Asunción',
      direccion: 'Avenida General Santos 1234',
      local:     ''
    },
    items: [{
      codigo:      '5901330026430',
      nombre:      'L-Glutamine Powder',
      cantidad:    1,
      precio_unit: 180000
    }],
    entrega:     'Envío a Gran Asunción',
    entregaTipo: 'gran-asuncion',
    pago:        'Transferencia bancaria',
    pagoId:      'transferencia',
    cupon:       '',
    descuento:   0,
    /* LO QUE SE ESTA PROBANDO. Sin esto el pedido es igual al de siempre. */
    envio:       ENVIO
  };

  var id = puenteCrearPedidoEnOdoo_(ped);

  var o = odooCall_('sale.order', 'read',
    [[id], ['name', 'state', 'amount_untaxed', 'amount_tax', 'amount_total']],
    puenteContextoVitalica_({}))[0];

  var ls = odooCall_('sale.order.line', 'search_read',
    [[['order_id', '=', id]]],
    puenteContextoVitalica_({ fields: ['name', 'price_unit', 'display_type'],
                              order: 'sequence,id' }));

  Logger.log('--- LAS LINEAS ---');
  for (var i = 0; i < ls.length; i++) {
    Logger.log('  ' + (ls[i].display_type ? '[' + ls[i].display_type + '] ' : '')
      + (ls[i].price_unit || 0) + '   '
      /* String.fromCharCode(10) es el salto de linea. Va asi, y no escrito
         como texto, porque al generar este archivo la barra invertida se
         pierde y queda un salto de linea de VERDAD adentro de las comillas:
         eso no compila y el editor de Apps Script marca "Invalid or
         unexpected token". Asi no hay nada que se pueda perder. */
      + String(ls[i].name || '').split(String.fromCharCode(10))[0].substring(0, 52));
  }

  var esperado = 180000 + ENVIO;
  Logger.log('');
  Logger.log('Presupuesto: ' + o.name + '  (' + o.state + ')');
  Logger.log('TOTAL:       ' + o.amount_total + '   (tendria que dar ' + esperado + ')');
  Logger.log(Math.round(o.amount_total) === esperado
    ? '>>> BIEN: el envio entro como linea y el total coincide.'
    : '>>> MAL: revisar el registro de arriba.');
  Logger.log('');
  Logger.log('Presupuesto ' + o.name + ' (id ' + id + ') HAY QUE BORRARLO.');
}


function puentePruebaPedido() {
  var ped = {
    numero: 'PRUEBA-BORRAR',
    cliente: {
      nombre:    'Facundo Gabriel Colman Vera',
      email:     '',
      telefono:  '',
      docTipo:   'ruc',
      documento: '4696950-0',
      ciudad:    'Asunción',
      direccion: 'Avenida General Santos',
      /* El local de retiro: el dato que antes se quedaba en el sitio. */
      local:     'Vitalica — Avda. Artigas 2061, San Estanislao, Asunción'
    },
    items: [{
      codigo:      '5901330026430',
      nombre:      'L-Glutamine Powder',
      cantidad:    1,
      precio_unit: 180000
    }],
    entrega:     'Retiro en nuestro local',
    entregaTipo: 'retiro',
    pago:        'Efectivo al retirar',
    pagoId:      'efectivo-local',
    cupon:       '',
    descuento:   0
  };

  var id = puenteCrearPedidoEnOdoo_(ped);

  var o = odooCall_('sale.order', 'read',
    [[id], ['name', 'state', 'payment_term_id',
            'x_studio_modalidad_de_entrega', 'amount_total']],
    puenteContextoVitalica_({}))[0];

  Logger.log('--- LO QUE LLEGO A ODOO ---');
  Logger.log('Presupuesto:          ' + o.name + '  (' + o.state + ')');
  Logger.log('Modalidad de Entrega: ' + (o.x_studio_modalidad_de_entrega || 'VACIO'));
  Logger.log('Terminos de pago:     ' +
             (o.payment_term_id ? o.payment_term_id[1] : 'VACIO'));
  Logger.log('Total:                ' + o.amount_total);

  var ls = odooCall_('sale.order.line', 'search_read',
    [[['order_id', '=', id]]],
    puenteContextoVitalica_({ fields: ['display_type', 'name'],
                              order: 'sequence,id' }));
  Logger.log('');
  Logger.log('--- EL RENGLON ---');
  for (var i = 0; i < ls.length; i++) {
    if (ls[i].display_type === 'line_note') Logger.log(ls[i].name);
  }

  Logger.log('');
  Logger.log('Presupuesto ' + o.name + ' (id ' + id + ') HAY QUE BORRARLO.');
}


/* ==========================================================================
   PARA PROBAR DESDE EL EDITOR
   --------------------------------------------------------------------------
   Corré puentePrueba() con el botón de Ejecutar. No necesita que la web app
   esté publicada: prueba la mitad de abajo, que es la que habla con Odoo.
   ========================================================================== */

function puentePrueba() {
  var ctx = puenteContextoVitalica_({ fields: ['id', 'name'] });

  var emp = odooCall_('res.company', 'search_read', [[]], ctx);
  Logger.log('Empresas visibles para el puente: ' + JSON.stringify(emp));

  var n = odooCall_('product.product', 'search_count', [[['sale_ok', '=', true]]],
                    puenteContextoVitalica_({}));
  Logger.log('Productos vendibles que ve el puente: ' + n);

  /* Comprobación del candado: sin forzar la empresa se ven los de Camping 44
     también. Si los dos números dan igual, el filtro NO está haciendo nada. */
  var todos = odooCall_('product.product', 'search_count', [[['sale_ok', '=', true]]], {});
  Logger.log('Productos vendibles SIN el filtro (las dos empresas): ' + todos);
  Logger.log(n < todos
    ? 'OK: el puente ve menos. El candado de empresa funciona.'
    : 'OJO: ve lo mismo con y sin filtro. Revisar PUENTE_EMPRESA.');

  puenteAnotar_('PRUEBA', 'res.company', 'desde el editor', 0);
  Logger.log('Listo. Mirá la planilla del puente.');
}


/**
 * QUE CAMPOS FISCALES TIENE UN CONTACTO QUE SI SE FACTURA  ·  30/10/2026
 * ---------------------------------------------------------------------------
 * SOLO LEE. No crea, no escribe, no toca nada.
 *
 * Existe porque el 29/10 un pedido cobrado con tarjeta no se pudo facturar:
 *
 *     ValidationError: El contacto Bancard Pruebas o su contacto padre
 *     no tienen RUC y DV validos.
 *
 * El puente crea el contacto con 'vat' y nada mas --y si la persona pago con
 * cedula, ni siquiera eso-- asi que nace sin identificacion fiscal y Odoo se
 * niega a publicar la factura.
 *
 * Para arreglarlo hay que llenar los campos de la localizacion paraguaya. En
 * la pantalla de Odoo se ven las etiquetas (RUC, RUC/CI, DV, Tipo de
 * Identificacion, Situacion) pero NO el nombre tecnico ni el tipo de dato, y
 * escribir un campo con el tipo equivocado rompe la creacion del pedido para
 * todos.
 *
 * Entonces no se adivina: se leen dos contactos que hoy se facturan bien y se
 * copia exactamente lo que tienen.
 *
 *   20783  Facundo Gabriel Colman Vera - 4696950-0   (tipo RUC)
 *   24411  ADOLFO ESTELA - 5151625-0                 (tipo CI)
 *    1914  SIN NOMBRE - 44444401                     (el innominado)
 *
 * Correla con el boton Ejecutar y mandame lo que salga en el registro.
 */
function puentePruebaContacto() {
  var ids = [20783, 24411, 1914];
  var campos = ['id', 'name', 'vat', 'ruc', 'dv', 'rucdv',
                'tipo_identificacion', 'situacion',
                'naturaleza_receptor', 'tipo_operacion', 'country_id'];

  /* De a un campo por vez: si alguno no existe con ese nombre, Odoo rechaza
     la lectura ENTERA y no nos enteramos de cuales si existen. Asi, el que
     no exista se anota y los demas se leen igual. */
  var existen = [];
  for (var c = 0; c < campos.length; c++) {
    try {
      odooCall_('res.partner', 'search_read', [[['id', '=', ids[0]]]],
                puenteContextoVitalica_({ fields: [campos[c]], limit: 1 }));
      existen.push(campos[c]);
    } catch (e) {
      Logger.log('NO EXISTE el campo: ' + campos[c]);
    }
  }
  Logger.log('Campos que existen: ' + existen.join(', '));
  Logger.log('');

  var filas = odooCall_('res.partner', 'search_read', [[['id', 'in', ids]]],
                        puenteContextoVitalica_({ fields: existen, limit: 10 }));

  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    Logger.log('--- ' + f.name + ' (id ' + f.id + ')');
    for (var k = 0; k < existen.length; k++) {
      var nombre = existen[k];
      var v = f[nombre];
      /* Se muestra el TIPO ademas del valor: saber si '1' es texto o numero
         es justamente lo que vinimos a averiguar. */
      Logger.log('    ' + nombre + ' = ' + JSON.stringify(v) + '   (' + (Array.isArray(v) ? 'many2one' : typeof v) + ')');
    }
    Logger.log('');
  }
  Logger.log('Listo. Esto no modifico nada.');
}

/**
 * EL ARREGLO DE LOS CAMPOS FISCALES, PROBADO CONTRA EL ODOO DE VERDAD
 * ---------------------------------------------------------------------------
 * SOLO LEE. No crea contactos, no escribe, no factura nada.
 *
 * Prueba las dos cosas que se arreglaron el 30/10/2026:
 *
 *   1. Que los campos que vamos a escribir sean IGUALES a los de los
 *      contactos que hoy se facturan bien. Si algo no coincide, Odoo se va a
 *      negar a publicar la factura, que es lo que paso el 29/10.
 *
 *   2. Que la busqueda encuentre a una persona que paga con cedula. Antes
 *      buscaba vat = "5151625" y el vat guardado es "5151625-0": no
 *      encontraba nada y creaba un contacto nuevo en CADA compra.
 *
 * Correla con Ejecutar y mandame lo que salga en el registro.
 */
function puentePruebaFiscal() {
  /* --- 1) Los campos, contra lo que hay cargado --------------------------- */
  var refs = [
    { id: 20783, tipo: 'ruc', escribe: '4696950-0' },
    { id: 20783, tipo: 'ruc', escribe: '4696950'   },  // sin el digito
    { id: 24411, tipo: 'ci',  escribe: '5151625'   },
    { id: 24411, tipo: 'ci',  escribe: '5151625-0' }
  ];
  var campos = ['vat', 'ruc', 'dv', 'rucdv', 'tipo_identificacion',
                'situacion', 'naturaleza_receptor', 'tipo_operacion'];

  var problemas = 0;
  for (var i = 0; i < refs.length; i++) {
    var r = refs[i];
    var enOdoo = odooCall_('res.partner', 'search_read', [[['id', '=', r.id]]],
                   puenteContextoVitalica_({ fields: campos, limit: 1 }))[0];
    var calc = puenteDatosFiscales_(r.tipo, r.escribe);

    Logger.log('--- ' + r.tipo + ' escrito "' + r.escribe + '"  (contacto ' + r.id + ')');
    for (var k = 0; k < campos.length; k++) {
      var c = campos[k];
      var vO = enOdoo[c];
      /* tipo_identificacion llega como [id, "texto"]: se compara el id. */
      if (Array.isArray(vO)) vO = vO[0];
      var igual = String(vO) === String(calc[c]);
      if (!igual) problemas++;
      Logger.log('    ' + (igual ? 'OK  ' : 'MAL ') + c +
                 ':  nosotros ' + JSON.stringify(calc[c]) +
                 '   Odoo ' + JSON.stringify(vO));
    }
    Logger.log('');
  }

  /* --- 2) La busqueda, con la cedula escrita como la escribe la gente ----- */
  var fiscal = puenteDatosFiscales_('ci', '5151625');

  var viejo = odooCall_('res.partner', 'search_read', [[['vat', '=', '5151625']]],
                puenteContextoVitalica_({ fields: ['id', 'name'], limit: 5 }));
  var nuevo = odooCall_('res.partner', 'search_read',
                [['|', ['ruc', '=', fiscal.ruc], ['vat', '=', fiscal.vat]]],
                puenteContextoVitalica_({ fields: ['id', 'name'], limit: 5 }));

  Logger.log('--- La busqueda, con la cedula escrita "5151625"');
  Logger.log('    como buscaba ANTES (vat = "5151625"):  ' +
             (viejo.length ? viejo.length + ' contacto(s)' : 'NADA -> creaba un contacto nuevo'));
  Logger.log('    como busca AHORA (ruc o vat):          ' +
             (nuevo.length ? nuevo.length + ' contacto(s): ' + nuevo[0].id + ' ' + nuevo[0].name
                           : 'NADA  <<< el arreglo no sirvio'));
  if (!nuevo.length) problemas++;

  Logger.log('');
  Logger.log(problemas === 0
    ? 'TODO BIEN. Los campos coinciden con Odoo y la cedula encuentra su contacto.'
    : 'HAY ' + problemas + ' PROBLEMA(S) ARRIBA: no subir esto todavia.');
  Logger.log('Esto no modifico nada.');
}

/* ==========================================================================
   LOS DISPARADORES DEL BLACK FRIDAY  ·  25/11/2026
   --------------------------------------------------------------------------
   El sync de precios corre una vez por dia, de madrugada. La promocion
   arranca el viernes 27/11 a las 08:00 de Paraguay y termina el lunes 30/11
   a las 23:59. Sin estos disparadores, los precios de promocion recien
   apareceran a las 04:00 del sabado --veinte horas tarde-- y seguirian
   puestos hasta las 04:00 del martes, cuatro horas de mas.

   POR QUE TRES AL ARRANCAR Y DOS AL CERRAR. Un disparador 'una sola vez' de
   Apps Script no cae al segundo: puede demorarse hasta un cuarto de hora.
   Con uno solo, la promocion podria tardar quince minutos en verse. Con
   tres repartidos, el primero que caiga ya deja los precios publicados y los
   otros dos no hacen dano: vuelven a publicar lo mismo.

   LAS HORAS VAN EN UTC a proposito. Date.UTC no depende de la zona horaria
   que tenga configurado el proyecto, que es justo el dato que uno no mira y
   despues explica un error de un dia entero. Paraguay esta en UTC-3.

   Se corre UNA VEZ, a mano, desde el editor. Es idempotente: antes de crear
   nada borra los disparadores de puenteSyncPrecios que ya existan.
   ========================================================================== */
function puenteProgramarBlackFriday() {
  var FN = 'puenteSyncPrecios';

  var viejos = ScriptApp.getProjectTriggers();
  var borrados = 0;
  for (var i = 0; i < viejos.length; i++) {
    if (viejos[i].getHandlerFunction() === FN) {
      ScriptApp.deleteTrigger(viejos[i]);
      borrados++;
    }
  }

  var cuando = [
    Date.UTC(2026, 10, 27, 11,  1, 0),   // arranca: 08:01 de Paraguay
    Date.UTC(2026, 10, 27, 11,  8, 0),
    Date.UTC(2026, 10, 27, 11, 15, 0),
    Date.UTC(2026, 11,  1,  3,  1, 0),   // cierra: 00:01 del martes
    Date.UTC(2026, 11,  1,  3,  8, 0)
  ];

  var creados = [];
  for (var j = 0; j < cuando.length; j++) {
    var d = new Date(cuando[j]);
    if (d.getTime() <= Date.now()) continue;   // una fecha pasada no se programa
    ScriptApp.newTrigger(FN).timeBased().at(d).create();
    creados.push(d.toISOString());
  }

  var msg = 'Black Friday: ' + borrados + ' disparadores viejos borrados, ' +
            creados.length + ' creados -> ' + creados.join(' | ');
  Logger.log(msg);
  try { puenteAnotar_('SYNC', 'precios', msg, 0); } catch (e) {}
  return msg;
}
