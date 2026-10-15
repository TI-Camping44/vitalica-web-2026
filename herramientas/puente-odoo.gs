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
  'sale.order':             ['create', 'search_read', 'write'],
  'sale.order.line':        ['create', 'search_read'],
  'product.product':        ['search_read', 'search_count'],
  'product.template':       ['search_read'],
  'product.pricelist':      ['search_read'],
  'product.pricelist.item': ['search_read'],
  'res.company':            ['search_read'],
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
    Logger.log('No hay nada que mandar. Todo en orden.');
    return;   // sin ruido en la planilla: esto pasa cada cinco minutos
  }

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
      puenteAnotar_('PEDIDO', ped.numero, 'creado en Odoo como ' + nombre, Date.now() - t0);
      Logger.log('  ' + ped.numero + ' → ' + nombre + ' en Odoo');
    } catch (err) {
      var msg = String(err.message || err);
      puenteWebPost_(url, { secreto: sec, accion: 'error', numero: ped.numero, nota: msg });
      puenteAnotar_('ERROR', ped.numero, msg, Date.now() - t0);
      Logger.log('  ' + ped.numero + ' FALLÓ: ' + msg);
    }
  }
  Logger.log('Listo.');
}

/** Arma el presupuesto en Odoo y devuelve su id. */
function puenteCrearPedidoEnOdoo_(ped) {
  var ctx = puenteContextoVitalica_({});

  /* 1) El cliente. Se busca por documento y si no está, se crea.
        El documento es la llave y no el correo: una persona cambia de correo,
        no de cédula. Si no mandó documento, se busca por correo. */
  var dominio = ped.cliente.documento
    ? [['vat', '=', ped.cliente.documento]]
    : (ped.cliente.email ? [['email', '=', ped.cliente.email]] : null);

  var partnerId = 0;
  if (dominio) {
    var hay = odooCall_('res.partner', 'search_read', [dominio],
                        puenteContextoVitalica_({ fields: ['id', 'company_id'], limit: 1 }));
    if (hay && hay.length) {
      partnerId = hay[0].id;
      puenteContactoCompartido_(hay[0]);
    }
  }

  if (!partnerId) {
    var nuevo = {
      name:  ped.cliente.nombre || ('Cliente web ' + ped.numero),
      email: ped.cliente.email || false,
      phone: ped.cliente.telefono || false,
      city:  ped.cliente.ciudad || false,
      street: ped.cliente.direccion || false,
      /* El RUC va a 'vat', que es el campo fiscal. La cédula va al comentario:
         no es un identificador tributario y meterla en vat ensucia la
         facturación. Mismo criterio que api/odoo.php. */
      vat:     ped.cliente.docTipo === 'ruc' ? ped.cliente.documento : false,
      comment: ped.cliente.docTipo === 'ci'
               ? ('Cédula: ' + ped.cliente.documento) : false,
      /* Vacía = compartida entre las dos empresas, que es lo que corresponde
         a un contacto. Ver puenteSoloVitalica_. */
      company_id: false
    };
    partnerId = odooCall_('res.partner', 'create', [nuevo], ctx);
  }

  /* 2) Las líneas, por código de barras. Un producto que no aparece corta el
        pedido entero: mejor que quede en la cola con el motivo escrito a que
        entre a Odoo a la mitad y alguien facture de menos. */
  var lineas = [];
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
      price_unit:   it.precio_unit
    }]);
  }

  /* 3) El presupuesto. La nota lleva lo que Odoo no tiene campo para guardar:
        el número del pedido web, la forma de entrega y el cupón. Sin eso, el
        vendedor no puede cruzar lo que ve en Odoo con lo que ve en el panel. */
  var nota = 'Pedido web ' + ped.numero
           + (ped.entrega ? ' · ' + ped.entrega : '')
           + (ped.pago ? ' · ' + ped.pago : '')
           + (ped.cupon ? ' · Cupón ' + ped.cupon + ' (-' + ped.descuento + ')' : '');

  return odooCall_('sale.order', 'create', [{
    partner_id: partnerId,
    client_order_ref: ped.numero,
    note: nota,
    order_line: lineas,
    company_id: PUENTE_EMPRESA
  }], ctx);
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
  var ya = ScriptApp.getProjectTriggers();
  for (var i = 0; i < ya.length; i++) {
    if (ya[i].getHandlerFunction() === 'puenteEmpujarPedidos') {
      Logger.log('El disparador de pedidos ya estaba instalado.');
      return;
    }
  }
  ScriptApp.newTrigger('puenteEmpujarPedidos').timeBased().everyMinutes(5).create();
  Logger.log('Listo: los pedidos se mandan a Odoo cada 5 minutos.');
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
