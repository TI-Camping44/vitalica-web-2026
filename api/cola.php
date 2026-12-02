<?php
/* ============================================================================
   VITALICA — api/cola.php  ·  LOS PEDIDOS QUE ESPERAN IR A ODOO
   ----------------------------------------------------------------------------
   Lo llama el Apps Script cada cinco minutos. Cuatro acciones:

       GET  ?accion=pendientes&secreto=...   → los pedidos sin mandar
       POST  accion=hecho   numero, odoo_id  → quedó creado en Odoo
       POST  accion=error   numero, nota     → falló, y por qué
       POST  accion=sin_factura  numero, nota, odoo_nombre
                                             → entró a Odoo pero no se facturó

   POR QUÉ LA FLECHA VA AL REVÉS
   -----------------------------
   Lo natural sería que la web le avise a Odoo cuando entra un pedido. No se
   puede: este servidor no sale a Odoo, y el puente por Apps Script tarda entre
   4 y 14 segundos sin forma de predecir cuál toca. Medido:

       4,0 s   14,4 s   11,5 s   13,1 s   4,4 s

   Un cliente apretando "comprar" no puede quedar esperando eso, y el hosting
   además corta las conexiones salientes largas. Así que el pedido se guarda y
   listo —eso tarda milisegundos y nunca falla— y es Apps Script el que viene a
   buscar lo pendiente.

   Lo que se gana: nadie espera, la lentitud de Google deja de importar, y si
   Odoo está caído el pedido no se pierde: queda en la cola y entra en la
   pasada siguiente.
   Lo que se paga: el pedido aparece en Odoo hasta cinco minutos después. Para
   un pedido que igual se confirma por WhatsApp, eso no es nada.

   SEGURIDAD
   ---------
   Mismo secreto que el puente. Sin él esto no contesta nada, porque lo que
   devuelve son pedidos con nombre, teléfono y dirección de clientes reales.
   El secreto viaja en el cuerpo del POST, nunca en la URL: las URLs quedan
   escritas en los registros del servidor.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

require_once __DIR__ . '/db.php';

function cola_responder(array $d, int $codigo = 200): void
{
    http_response_code($codigo);
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}

$cfgArchivo = __DIR__ . '/config.php';
$cfg = is_readable($cfgArchivo) ? (require $cfgArchivo) : [];
$esperado = (string)($cfg['odoo']['puente_secreto'] ?? '');
$carpeta  = ($cfg['carpeta_pedidos'] ?? '') ?: (__DIR__ . '/almacen');

/* El cuerpo viene como JSON. Si no hay cuerpo —un GET suelto— queda vacío y
   la comprobación del secreto lo rechaza igual. */
$entra = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($entra)) $entra = [];

$secreto = (string)($entra['secreto'] ?? '');
$accion  = (string)($entra['accion'] ?? '');

if ($esperado === '' || !hash_equals($esperado, $secreto)) {
    cola_responder(['ok' => false, 'error' => 'No autorizado'], 403);
}

/* ---------------------------------------------------------------------------
   Los pedidos completos viven en los .jsonl de la carpeta de pedidos; la base
   solo tiene el resumen y el estado. Para armar un pedido en Odoo hacen falta
   las líneas, así que se lee el archivo.
   --------------------------------------------------------------------------- */
function cola_leer_archivo(string $carpeta): array
{
    $p = [];
    foreach (glob($carpeta . '/pedidos-*.jsonl') ?: [] as $a) {
        foreach (file($a, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $l) {
            $x = json_decode($l, true);
            if (is_array($x) && !empty($x['numero'])) $p[(string)$x['numero']] = $x;
        }
    }
    return $p;
}

/* EL AVISO DE QUE UN COBRO QUEDO SIN FACTURA  ·  30/10/2026
   ---------------------------------------------------------------------------
   Lo llaman los dos caminos por los que un pedido pagado puede quedarse sin
   comprobante: el que entro a Odoo y no se facturo, y el que no llego a
   entrar. Esta una sola vez para que los dos manden exactamente lo mismo.

   SOLO PARA LOS QUE PAGARON CON TARJETA. A los demas los cobra administracion
   cuando el pedido se concreta, asi que un pedido que no entro a Odoo es una
   molestia, no un problema de plata. Con tarjeta la plata YA salio de la
   cuenta del cliente: ahi la falta de factura es deuda nuestra con el, y con
   la DNIT.

   Y SOLO SI TODAVIA NO TIENE FACTURA. Si alguien ya la termino a mano entre
   el fallo y esta llamada, no hay nada que avisar.

   Devuelve true si mando algo. Nunca interrumpe: el puente tiene que poder
   seguir con los otros pedidos aunque el correo falle. */
function cola_avisar_sin_factura(array $cfg, string $numero, string $motivo, string $odoo = ''): bool
{
    if (!($cfg['bancard']['emails_tarjeta'] ?? [])) return false;

    $p = db_fila(
        "SELECT p.numero, p.total, p.email, p.resumen, p.creado,
                p.pago_aut, p.pago_ticket, p.pago_marca, p.pago_tarjeta,
                c.nombre AS cliente_nombre
           FROM pedidos p
           LEFT JOIN clientes c ON c.id = p.cliente_id
          WHERE p.numero = ? AND p.pago_aut <> '' AND p.factura = ''",
        [$numero]);
    if (!$p) return false;

    require_once __DIR__ . '/aviso-cobro.php';
    try {
        return avisoCobroSinFactura($cfg, $p, $motivo, $odoo);
    } catch (Throwable $e) {
        return false;
    }
}

switch ($accion) {

    case 'pendientes': {
        /* De a diez por pasada. Apps Script tiene seis minutos de ejecución y
           cada pedido son dos o tres llamadas a Odoo; con diez va holgado y
           si hay más, entran en la pasada siguiente, cinco minutos después. */
        $filas = db_filas(
            "SELECT numero, id, pago_tipo, pago_aut, pago_ticket,
                     pago_marca, pago_tarjeta FROM pedidos
              WHERE odoo_estado IN ('pendiente', 'error')
              ORDER BY creado ASC
              LIMIT 10");

        if (!$filas) cola_responder(['ok' => true, 'pedidos' => []]);

        $archivo = cola_leer_archivo($carpeta);
        $salida  = [];

        foreach ($filas as $f) {
            $n = (string)$f['numero'];
            $p = $archivo[$n] ?? null;
            if (!$p) {
                /* Está en la base pero no en el archivo. No se puede armar sin
                   las líneas, y reintentarlo para siempre llenaría el registro
                   de ruido: se marca y se sigue. */
                db_consulta("UPDATE pedidos SET odoo_estado = 'error', odoo_nota = ? WHERE numero = ?",
                            ['No está el detalle en la carpeta de pedidos.', $n]);
                continue;
            }

            /* Se manda lo que hace falta para armar la venta, y nada más. El
               pedido guardado tiene más campos —referencia de entrega, notas,
               la IP— que no van a Odoo y no tienen por qué salir de acá. */
            $c = (array)($p['cliente'] ?? []);
            $salida[] = [
                'numero'   => $n,
                'fecha'    => (string)($p['fecha'] ?? ''),
                'cliente'  => [
                    'nombre'    => trim((string)($c['nombre'] ?? '') . ' ' . (string)($c['apellido'] ?? '')),
                    'email'     => (string)($c['email'] ?? ''),
                    'telefono'  => (string)($c['telefono'] ?? ''),
                    'docTipo'   => (string)($c['docTipo'] ?? ''),
                    'documento' => (string)($c['documento'] ?? ''),
                    'ciudad'    => (string)($c['ciudad'] ?? ''),
                    'direccion' => (string)($c['direccion'] ?? ''),
                    /* EL LOCAL DE RETIRO  ·  20/10/2026
                       Faltaba, y Diego lo noto en su propio pedido: pidio
                       retirar y a Mario le llego "Retiro en nuestro local"
                       sin decir cual. El dato estaba guardado desde el
                       principio; lo que no hacia era salir de aca. */
                    'local'     => (string)($c['local'] ?? ''),
                ],
                /* 'variante' es el código de barras, que es la llave con la que
                   Odoo encuentra el producto: el id interno del sitio no
                   significa nada allá. El precio unitario se calcula acá y no
                   en Apps Script, para que el redondeo ocurra una sola vez y
                   en el mismo lugar que el resto de las cuentas. */
                'items'    => array_map(function ($it) {
                    $cant = max(1, (int)($it['cantidad'] ?? 1));
                    $sub  = (float)($it['subtotal'] ?? 0);
                    return [
                        'codigo'      => (string)($it['variante'] ?? ''),
                        'nombre'      => (string)($it['nombre'] ?? ''),
                        'detalle'     => (string)($it['varianteTexto'] ?? ''),
                        'cantidad'    => $cant,
                        'subtotal'    => $sub,
                        'precio_unit' => $sub > 0 ? round($sub / $cant, 2) : 0,
                    ];
                }, (array)($p['items'] ?? [])),
                /* La tarifa que corresponde, por nombre. La decide
                   api/pedido.php con la ficha del cliente; el puente solo la
                   busca en Odoo y la escribe. Un pedido viejo no la trae y
                   entra como antes. */
                'lista'    => (string)($p['listaPrecios'] ?? ''),
                'entrega'  => (string)($p['entregaLabel'] ?? ''),
                /* 'entregaTipo' es 'retiro' / 'gran-asuncion' / 'interior'.
                   Va junto con la etiqueta porque el puente necesita decidir
                   con un valor fijo, no con un texto que marketing puede
                   reescribir desde el panel. */
                'entregaTipo' => (string)($p['entrega'] ?? ''),
                /* CUPON DE CONVENIO CON GIMNASIO  ·  21/10/2026
                   'entregaCupon' es 'gimnasio' | 'salon' | 'domicilio' y el
                   puente lo escribe tal cual en x_studio_entrega_cupon. De ese
                   campo dependen en Odoo la direccion de entrega, la modalidad,
                   el almacen y la linea de delivery: la regla 57 los pone a
                   partir de el.

                   'gimnasioCupon' viaja solo para que quede escrito en el
                   renglon de la cotizacion. El puente no lo necesita para
                   trabajar: el gimnasio y su programa los vuelve a buscar en
                   Odoo por el codigo, que es la fuente de verdad. */
                'entregaCupon'  => (string)($p['entregaCupon'] ?? ''),
                'gimnasioCupon' => (string)($p['gimnasioCupon'] ?? ($p['cuponGimnasio'] ?? '')),
                /* EL GIMNASIO, HAYA CUPON O NO  ·  25/11/2026
                   'gimnasioCupon' solo existe cuando el pedido trae cupon de
                   convenio. Pero desde la v218 un socio puede pedir entrega en
                   su gimnasio SIN cupon --el gimnasio sale de su cuenta-- y en
                   ese caso el puente no tenia forma de saber a que stand va.

                   Eso fue el pedido VIT-261124-8329: la entrega se armo desde
                   Casa Central porque nadie le dijo al puente el gimnasio.

                   Este campo lo escribe api/pedido.php YA VALIDADO contra la
                   lista de convenio, asi que el puente puede confiar en el
                   para buscar el programa y el almacen. */
                'gimnasio' => (string)($p['gimnasio'] ?? ''),
                'pago'     => (string)($p['pagoLabel'] ?? ''),
                /* Igual que arriba: el id del medio de pago, no la etiqueta.
                   Con esto el puente elige el termino de pago de Odoo. */
                'pagoId'   => (string)($p['pago'] ?? ''),
                /* EL COBRO CON TARJETA, PARA QUE ODOO LO REGISTRE  ·  23/10/2026
                   Estos cuatro NO salen del pedido guardado sino de la fila de
                   la base, porque los escribe la confirmacion de Bancard
                   despues de que el pedido entro. El archivo .jsonl es una
                   foto del momento de la compra y no sabe nada de lo que paso
                   depues.

                   'pedidoId' va porque es el numero de operacion con el que
                   Bancard conoce esta compra: sirve para rastrearla de punta a
                   punta si alguna vez hay que discutir un cobro. */
                'pedidoId'   => (int)($f['id'] ?? 0),
                'pagoTipo'   => (string)($f['pago_tipo'] ?? ''),
                'pagoAut'    => (string)($f['pago_aut'] ?? ''),
                'pagoTicket' => (string)($f['pago_ticket'] ?? ''),
                /* La marca y la tarjeta enmascarada van a los campos propios
                   que Odoo tiene para los cobros con tarjeta. Los pidio
                   administracion: hasta ahora los llenaba una persona leyendo
                   el voucher. */
                'pagoMarca'   => (string)($f['pago_marca'] ?? ''),
                'pagoTarjeta' => (string)($f['pago_tarjeta'] ?? ''),
                'cupon'    => (string)($p['cupon'] ?? ''),
                'descuento'=> (int)($p['descuento'] ?? 0),
                /* SOBRE QUE SE CALCULO EL CUPON  ·  25/11/2026
                   Durante una promocion el descuento del cupon corre solo
                   sobre los productos que NO estan en promo. Este es ese
                   numero, y el puente lo compara con el subtotal para saber
                   si hubo promocion de por medio: si es menor, la hubo.

                   Sin cupon no viaja --queda en 0-- y el puente se comporta
                   como siempre. Lo escribe api/pedido.php ya calculado con
                   los items reales. */
                'baseCupon'=> (int)($p['baseCupon'] ?? 0),
                'subtotal' => (float)($p['subtotal'] ?? 0),
                'envio'    => (float)($p['envio'] ?? 0),
                'total'    => (float)($p['total'] ?? 0),
            ];
        }

        cola_responder(['ok' => true, 'pedidos' => $salida]);
    }

    case 'hecho': {
        $numero = preg_replace('/[^A-Za-z0-9\-]/', '', (string)($entra['numero'] ?? ''));
        $odooId = (int)($entra['odoo_id'] ?? 0);
        if ($numero === '') cola_responder(['ok' => false, 'error' => 'Falta el número'], 400);

        /* Se guarda también el NOMBRE del presupuesto —S01073— y no solo el id
           interno. El id es lo que devuelve Odoo al crear, pero nadie busca por
           ese número: en Odoo se busca por S01073. La primera vez el panel
           habría mostrado "22993" y el vendedor no lo habría encontrado. */
        $nombre = mb_substr(trim((string)($entra['odoo_nombre'] ?? '')), 0, 255);

        db_consulta("UPDATE pedidos SET odoo_estado = 'hecho', odoo_id = ?, odoo_nota = ?
                      WHERE numero = ?", [$odooId, ($nombre !== '' ? $nombre : null), $numero]);

        /* EL APARTADO DEL GIMNASIO YA NO HACE FALTA MUCHO MÁS  ·  28/11/2026
           ------------------------------------------------------------------
           Mientras el pedido viajaba, sus unidades estaban apartadas acá para
           que el pedido siguiente no las ofreciera otra vez. Ahora la reserva
           existe en Odoo: en cuanto el puente publique un stock generado
           después de este momento, ese descuento va a venir de Odoo y seguir
           restándolo de este lado sería contarlo dos veces.

           No se borra acá mismo por eso justamente: entre este instante y la
           próxima publicación hay unos segundos en los que Odoo ya reservó
           pero el archivo todavía no lo dice. Se anota la hora y el apartado
           se suelta solo. Ver api/stock-stands.php. */
        require_once __DIR__ . '/stock-stands.php';
        stock_gim_confirmado($numero);

        cola_responder(['ok' => true]);
    }

    /* LA VUELTA: QUÉ PEDIDOS HAY QUE MIRAR EN ODOO  ·  19/10/2026
       ------------------------------------------------------------------------
       Hasta hoy la información iba en un solo sentido. La web empujaba el
       pedido y ahí se terminaba: Ilana confirmaba la cotización en Odoo, el
       pedido pasaba a "Orden de venta", y el panel de la web —y el cliente en
       "Tus pedidos"— seguían diciendo "Nuevo". Dos pantallas mostrando el
       estado del mismo pedido y contradiciéndose.

       Se devuelven los que ya están en Odoo y todavía no terminaron. Los
       entregados y los cancelados no se vuelven a preguntar: no van a cambiar
       más y preguntarlos sería gastar llamadas para siempre. */
    case 'seguimiento': {
        /* Se incluye 'factura' para que Apps Script no vuelva a pedirle a Odoo
           la factura de un pedido que ya la tiene guardada. */
        $filas = db_filas(
            "SELECT numero, odoo_id, estado, factura FROM pedidos
              WHERE odoo_estado = 'hecho' AND odoo_id > 0
                AND (estado NOT IN ('entregado', 'cancelado') OR factura = '')
              ORDER BY creado DESC
              LIMIT 40");
        cola_responder(['ok' => true, 'pedidos' => $filas]);
    }

    /* Y acá vuelve lo que Odoo contestó. */
    case 'estado': {
        $numero = preg_replace('/[^A-Za-z0-9\-]/', '', (string)($entra['numero'] ?? ''));
        $nuevo  = (string)($entra['estado'] ?? '');
        if ($numero === '') cola_responder(['ok' => false, 'error' => 'Falta el número'], 400);

        /* LA FACTURA VIENE EN LA MISMA LLAMADA  ·  19/10/2026
           --------------------------------------------------------------------
           Número y CDC, cuando Odoo ya facturó. Se guardan aunque el estado no
           cambie: un pedido puede quedarse en "entregado" y facturarse después,
           y esa factura tiene que llegar igual.

           El CDC son 44 dígitos. Es lo que el cliente usa para consultar y
           descargar su comprobante en el portal de la DNIT, así que se valida
           que sean solo números antes de guardarlo. */
        $fNum = mb_substr(trim((string)($entra['factura'] ?? '')), 0, 40);
        $fCdc = preg_replace('/\D/', '', (string)($entra['factura_cdc'] ?? ''));
        if ($fNum !== '') {
            db_consulta('UPDATE pedidos SET factura = ?, factura_cdc = ? WHERE numero = ?',
                        [$fNum, mb_substr($fCdc, 0, 60), $numero]);

            /* EL AVISO DE COBRO CON TARJETA SALE ACÁ, Y NO EN EL PAGO  ·  23/10/2026
               ----------------------------------------------------------------
               Este es el final del bucle: el cliente pagó, el puente cargó el
               pedido en Odoo, cobró y facturó, y recién ahora vuelve con el
               número de factura. Un aviso mandado en el momento del cobro no
               podría traerlo --todavía no existía-- y la factura es justo el
               dato que ata el cobro a la venta cuando alguien concilia.

               Solo para los que pagaron con tarjeta: a los demás los cobra
               administración y ya los tiene anotados. El que los distingue es
               pago_aut, el número de autorización: la tabla no guarda el medio
               de pago, y de todas formas ese campo lo llena únicamente
               api/bancard-confirmar.php cuando Bancard aprobó el cobro, así
               que tenerlo ES haber cobrado con tarjeta.

               aviso_cobro se marca antes de mandar. Si el correo falla, el
               pedido entra igual en el corte del día, que es la red; marcar
               después abriría la puerta a mandar el mismo aviso en cada
               llamada del puente. */
            $cob = !($cfg['bancard']['emails_tarjeta'] ?? []) ? null : db_fila(
                "SELECT p.numero, p.total, p.email, p.resumen, p.creado,
                        p.factura, p.factura_cdc,
                        p.pago_tipo, p.pago_aut, p.pago_ticket, p.pago_marca, p.pago_tarjeta,
                        c.nombre AS cliente_nombre
                   FROM pedidos p
                   LEFT JOIN clientes c ON c.id = p.cliente_id
                  WHERE p.numero = ? AND p.pago_aut <> '' AND p.aviso_cobro = ''",
                [$numero]);
            if ($cob) {
                /* gmdate y no date: la base guarda todo en UTC (ver db_ahora).
                   Mezclar las dos cosas en la misma columna es como se arman
                   los datos que despues nadie puede interpretar. */
                db_consulta("UPDATE pedidos SET aviso_cobro = ? WHERE numero = ?",
                            [gmdate('Y-m-d H:i:s'), $numero]);
                require_once __DIR__ . '/aviso-cobro.php';
                avisoCobroIndividual($cfg, $cob);
            }
        }

        $validos = ['nuevo','contactado','confirmado','preparando','enviado','entregado','cancelado'];
        if (!in_array($nuevo, $validos, true)) {
            /* Sin estado válido pero con factura: ya se guardó arriba y se
               contesta bien. No es un error. */
            cola_responder(['ok' => true, 'cambio' => false, 'factura' => $fNum !== '']);
        }

        /* Un pedido cancelado no se lleva nada: si tenía unidades apartadas en
           el stand de un gimnasio, vuelven a estar a la venta ahora y no
           dentro de dos horas. */
        if ($nuevo === 'cancelado') {
            require_once __DIR__ . '/stock-stands.php';
            stock_gim_soltar($numero);
        }

        /* NUNCA PARA ATRÁS.
           Si el vendedor ya marcó "Enviado" a mano y Odoo todavía dice
           "confirmado", mandarlo para atrás le borraría trabajo hecho y le
           haría desconfiar del panel. Odoo adelanta el estado, no lo
           retrocede. La única excepción es cancelado, que es una decisión y
           no un avance. */
        $orden = array_flip($validos);
        $actual = (string)db_valor('SELECT estado FROM pedidos WHERE numero = ?', [$numero]);
        if ($actual === '') cola_responder(['ok' => false, 'error' => 'No existe ese pedido'], 404);

        $avanza = $nuevo === 'cancelado'
               || (isset($orden[$actual]) && $orden[$nuevo] > $orden[$actual]);

        if (!$avanza) cola_responder(['ok' => true, 'cambio' => false, 'estado' => $actual]);

        db_consulta('UPDATE pedidos SET estado = ? WHERE numero = ?', [$nuevo, $numero]);

        /* El panel lee el estado de su propio archivo, no de la base, así que
           hay que escribirlo también ahí o el vendedor no lo ve. Son las dos
           mitades del mismo dato; ver api/panel.php. */
        $arch = $carpeta . '/estados.json';
        $es = [];
        if (is_file($arch)) {
            $j = json_decode((string)@file_get_contents($arch), true);
            if (is_array($j)) $es = $j;
        }
        $previo = $es[$numero] ?? [];
        $es[$numero] = [
            'estado'      => $nuevo,
            'responsable' => (string)($previo['responsable'] ?? ''),
            'nota'        => trim((string)($previo['nota'] ?? '')
                           . ($previo['nota'] ?? '' ? ' · ' : '') . 'Actualizado desde Odoo'),
            'actualizado' => date('c'),
        ];
        @file_put_contents($arch,
            json_encode($es, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX);

        cola_responder(['ok' => true, 'cambio' => true, 'estado' => $nuevo]);
    }

    case 'error': {
        $numero = preg_replace('/[^A-Za-z0-9\-]/', '', (string)($entra['numero'] ?? ''));
        $nota   = mb_substr(trim((string)($entra['nota'] ?? '')), 0, 255);
        if ($numero === '') cola_responder(['ok' => false, 'error' => 'Falta el número'], 400);

        /* SE AVISA LA PRIMERA VEZ Y NO EN CADA REINTENTO  ·  30/10/2026
           --------------------------------------------------------------------
           Este pedido vuelve a intentarse cada cinco minutos, para siempre, y
           cada intento fallido pasa por acá. Avisar en todos sería mandar doce
           correos por hora del mismo problema, y un aviso que llega doce veces
           por hora deja de leerse: la próxima vez que pase algo de verdad, ya
           nadie mira esa casilla.

           Por eso se mira el estado ANTERIOR. Si ya estaba en 'error', esto es
           un reintento y no una noticia. Si vuelve a fallar después de haber
           andado, eso sí es noticia y vuelve a avisar. */
        $estabaEnError = db_valor('SELECT odoo_estado FROM pedidos WHERE numero = ?',
                                  [$numero]) === 'error';

        /* Queda en 'error' pero se vuelve a intentar: la mayoría de los fallos
           son pasajeros. Lo que cambia es que la nota queda a la vista. */
        db_consulta("UPDATE pedidos SET odoo_estado = 'error', odoo_nota = ? WHERE numero = ?",
                    [$nota, $numero]);

        if (!$estabaEnError) cola_avisar_sin_factura($cfg, $numero, $nota);

        cola_responder(['ok' => true]);
    }

    /* EL PEDIDO ENTRO A ODOO PERO NO SE PUDO FACTURAR  ·  30/10/2026
       ------------------------------------------------------------------------
       Este es el caso del 29/10: se cobró, la venta se creó, y publicar la
       factura falló. No es 'error' --la venta existe y el pedido NO tiene que
       volver a la cola, porque volvería a crearse duplicada-- pero tampoco es
       un final feliz.

       Se guarda el motivo en odoo_nota, donde el panel ya lo muestra, y se
       avisa. El estado queda en 'hecho': lo que falta es la factura, no el
       pedido. */
    case 'sin_factura': {
        $numero = preg_replace('/[^A-Za-z0-9\-]/', '', (string)($entra['numero'] ?? ''));
        $nota   = mb_substr(trim((string)($entra['nota'] ?? '')), 0, 255);
        $odoo   = mb_substr(trim((string)($entra['odoo_nombre'] ?? '')), 0, 40);
        if ($numero === '') cola_responder(['ok' => false, 'error' => 'Falta el número'], 400);

        db_consulta('UPDATE pedidos SET odoo_nota = ? WHERE numero = ?',
                    ['Sin facturar: ' . $nota, $numero]);

        $mandado = cola_avisar_sin_factura($cfg, $numero, $nota, $odoo);
        cola_responder(['ok' => true, 'avisado' => $mandado]);
    }
}

cola_responder(['ok' => false, 'error' => 'Acción desconocida'], 400);
