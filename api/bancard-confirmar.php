<?php
/* ============================================================================
   VITALICA — api/bancard-confirmar.php  ·  BANCARD NOS AVISA COMO SALIO EL PAGO
   ----------------------------------------------------------------------------
   Esta es la unica pieza de toda la integracion que NO llamamos nosotros: la
   llama Bancard. Cuando el cliente termina de cargar la tarjeta, el vPOS hace
   un POST a esta direccion contando si el pago salio o no. Es, en palabras del
   manual, "el unico medio por el cual el comercio tendra la certeza de que el
   usuario completo satisfactoriamente una transaccion".

   La direccion esta cargada en el portal de Bancard, en Perfil de aplicacion.

   LO MAS IMPORTANTE QUE HACE ESTE ARCHIVO ES DESCONFIAR
   ----------------------------------------------------------------------------
   Esta URL es publica: cualquiera puede mandarle un POST diciendo "el pedido
   1234 esta pagado". Lo unico que separa un aviso de Bancard de uno falso es
   la firma: Bancard arma un md5 con la clave privada --que solo tenemos
   nosotros y ellos-- y los datos de la operacion. Si el md5 no coincide, el
   aviso no lo mando Bancard y se descarta.

   Sin esa comprobacion, regalar mercaderia seria cuestion de escribir un POST.

   Y LA SEGUNDA: NO ALCANZA CON QUE LA FIRMA SEA VALIDA
   ----------------------------------------------------------------------------
   Tambien se compara el importe contra lo que el pedido decia costar. Un aviso
   legitimo por Gs. 1.000 no puede dar por pagado un pedido de Gs. 360.000.

   QUE TIENE QUE CONTESTAR
   ----------------------------------------------------------------------------
   HTTP 200 con {"status":"success"} y nada mas. Si no contestamos 200 en 30
   segundos, Bancard corta y marca la confirmacion como invalida en su traza.
   Por eso aca adentro no se hace NADA lento: no se manda correo, no se habla
   con Odoo, no se espera a nadie. Se anota el resultado y se contesta. Lo
   demas lo hace despues la cola, que para eso existe.

   OJO: que no contestemos 200 NO significa que la transaccion quedo denegada.
   La plata se movio igual. Por eso existe la consulta --bancard_consultar()--
   y por eso un pedido que quedo en el limbo se resuelve preguntando, nunca
   suponiendo.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow');

$rutaConfig = __DIR__ . '/config.php';
if (!file_exists($rutaConfig)) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'messages' => [['key' => 'NotConfigured']]]);
    exit;
}
$cfg = require $rutaConfig;

require_once __DIR__ . '/bancard.php';
/* Solo define funciones: incluirlo no imprime nada y deja disponibles
   avisoGs() y avisoIncidenteCobro() en todo el archivo, incluso en los
   caminos que cortan antes de tocar la base. */
require_once __DIR__ . '/aviso-cobro.php';
$b = bancard_cfg($cfg);

/* --- El registro ------------------------------------------------------------
   Archivo aparte del de pedidos: esto es dinero y conviene poder leerlo sin
   que se mezcle con lo demas. Se anota TODO, salga bien o mal; el dia que una
   venta no cierre, la respuesta esta aca. */
$carpeta = $cfg['carpeta_pedidos'] ?: (__DIR__ . '/almacen');
if (!is_dir($carpeta)) @mkdir($carpeta, 0750, true);

function anotar(string $carpeta, string $texto): void {
    /* HORA DE ASUNCION Y NO UTC  ·  30/10/2026
       Esto decia date(), y el servidor corre en UTC: cada linea quedaba tres
       horas adelantada. Es el mismo error que hizo que un corte de cobros
       dijera que un pago de las 18:52 habia entrado a las 21:52.

       Aca importa mas que en otros lados: este archivo es el papel con el que
       se reconstruye un cobro cuando algo no cierra, y se cruza contra la
       liquidacion de Bancard, que viene en hora de aca. */
    try {
        $t = (new DateTimeImmutable('now', new DateTimeZone('America/Asuncion')))->format('Y-m-d H:i:s');
    } catch (Throwable $e) {
        $t = date('Y-m-d H:i:s');
    }
    @file_put_contents(
        $carpeta . '/bancard.log',
        '[' . $t . '] ' . $texto . "\n",
        FILE_APPEND | LOCK_EX
    );
}

/* CUANTAS VECES PASO ESTO EN EL ULTIMO RATO  ·  30/10/2026
   ---------------------------------------------------------------------------
   Hay dos avisos que NO pueden salir de a uno. Una firma invalida suelta es
   ruido de internet --cualquiera que escanee el sitio puede provocar una-- y
   un cobro rechazado suelto es de lo mas normal: saldo, limite, un numero mal
   tipeado. Mandar un correo por cada uno garantiza que en una semana nadie
   mire mas esa casilla, y entonces el dia que pase algo de verdad tampoco lo
   van a ver.

   Lo que si dice algo es la RACHA. Cinco firmas invalidas en una hora es
   alguien golpeando; tres rechazos en media hora es algo roto.

   Devuelve cuantas van en la ventana, contando la de ahora. Quien llama avisa
   solo cuando el numero cae justo en el umbral, asi sale UN correo por racha
   y no uno por cada evento que sigue. */
function racha(string $carpeta, string $clave, int $ventana): int
{
    $archivo = $carpeta . '/racha-' . preg_replace('/[^a-z]/', '', $clave) . '.txt';
    $ahora   = time();

    $marcas = [];
    if (is_file($archivo)) {
        $marcas = array_values(array_filter(
            explode(',', (string)@file_get_contents($archivo)),
            fn($t) => is_numeric($t) && ($ahora - (int)$t) < $ventana
        ));
    }
    $marcas[] = (string)$ahora;
    @file_put_contents($archivo, implode(',', $marcas), LOCK_EX);

    return count($marcas);
}

/* El correo del incidente. Envuelto porque un correo que falla no puede
   impedir que le contestemos 200 a Bancard: la plata ya se movio. */
function avisarIncidente(array $cfg, string $carpeta, string $tipo, array $detalle): void
{
    try {
        require_once __DIR__ . '/aviso-cobro.php';
        $ok = avisoIncidenteCobro($cfg, $tipo, $detalle);
        anotar($carpeta, 'AVISO ' . strtoupper($tipo) . ' · ' . ($ok ? 'enviado' : 'NO se pudo enviar'));
    } catch (Throwable $e) {
        anotar($carpeta, 'AVISO ' . strtoupper($tipo) . ' · fallo: ' . $e->getMessage());
    }
}

/* --- Los correos que quedaron escritos esperando el pago --------------------
   api/pedido.php los arma cuando entra el pedido y, si se paga con tarjeta, en
   vez de mandarlos los deja en almacen/por-avisar/<numero>.json. Aca se
   despachan tal cual quedaron.

   POR QUE ASI Y NO RECONSTRUYENDOLOS: cuando entra el pedido, toda la
   informacion esta viva --los items con sus variantes, el cupon ya evaluado,
   el total definitivo--. Armar el correo despues seria volver a juntar esos
   datos desde otro lado y volver a equivocarse en los mismos lugares.

   EL ARCHIVO SE BORRA APENAS SE MANDA. Eso es lo que impide que un aviso
   repetido de Bancard le mande el correo dos veces al cliente.

   Si algo falla, se anota y se sigue: un correo que no salio no puede impedir
   que le contestemos 200 a Bancard. El pedido ya esta pagado y marcado. */
function avisarPorCorreo(array $cfg, string $carpeta, string $numero): void {
    $nombre = preg_replace('/[^A-Za-z0-9\-]/', '', $numero);
    if ($nombre === '') return;
    $ruta = $carpeta . '/por-avisar/' . $nombre . '.json';
    if (!is_file($ruta)) return;

    $avisos = json_decode((string)@file_get_contents($ruta), true);
    /* Primero se borra y despues se manda. Al reves, si el envio tarda y
       Bancard reintenta, dos procesos leerian el mismo archivo y el cliente
       recibiria el correo dos veces. */
    @unlink($ruta);
    if (!is_array($avisos)) return;

    try {
        require_once __DIR__ . '/correo.php';

        $c = $avisos['cliente'] ?? null;
        if (is_array($c) && !empty($c['para'])) {
            enviarMail($cfg, $c['para'], (string)$c['asunto'], (string)$c['texto'],
                       '', (string)($c['html'] ?? ''));
        }

        $e = $avisos['equipo'] ?? null;
        if (is_array($e)) {
            foreach ((array)($e['para'] ?? []) as $dest) {
                enviarMail($cfg, $dest, (string)$e['asunto'], (string)$e['texto'],
                           (string)($e['responder'] ?? ''));
            }
        }
        anotar($carpeta, 'AVISOS ENVIADOS · pedido ' . $numero);
    } catch (Throwable $ex) {
        anotar($carpeta, 'NO SE PUDO AVISAR · pedido ' . $numero . ' · ' . $ex->getMessage()
             . ' · EL PEDIDO ESTA PAGADO IGUAL');
    }
}

/* --- Los avisos de cobro viven en api/aviso-cobro.php ----------------------
   Estaban aca y se fueron, cuando quedo claro que el aviso tenia que llevar el
   numero de factura y en este punto del codigo la factura todavia no existe.
   Ahora los arma api/aviso-cobro.php y los disparan dos lugares distintos:
   el individual sale de api/cola.php al volver la factura, y el corte del dia
   lo manda api/resumen-cobros.php desde el cron. */

/* --- Si alguien la abre con el navegador ------------------------------------
   Contesta 200 y explica que espera un POST, en vez de tirar un 404.

   No es cosmetica: cuando Facundo abrio esta direccion en el navegador le dio
   "Esta pagina no existe", y una URL de confirmacion que devuelve 404 es algo
   que Bancard bien podria tomar como no configurada. Que exista y conteste
   cuesta tres lineas. */
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    echo json_encode([
        'status'  => 'ready',
        'mensaje' => 'Este endpoint recibe las confirmaciones de pago de Bancard por POST.',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

/* --- El aviso ---------------------------------------------------------------
   Viene como JSON en el cuerpo, no como campos de formulario. */
$crudo  = (string)file_get_contents('php://input');
$datos  = json_decode($crudo, true);
$op     = is_array($datos) ? ($datos['operation'] ?? []) : [];

if (!is_array($op) || !$op) {
    anotar($carpeta, 'AVISO ILEGIBLE desde ' . ($_SERVER['REMOTE_ADDR'] ?? '?')
         . ' · ' . substr($crudo, 0, 300));
    http_response_code(400);
    echo json_encode(['status' => 'error', 'messages' => [['key' => 'InvalidJsonError']]]);
    exit;
}

$procesoId = (int)($op['shop_process_id'] ?? 0);
$monto     = (float)($op['amount'] ?? 0);

/* --- LA FIRMA ---------------------------------------------------------------
   Antes de mirar nada mas. Si esto no da, no seguimos. */
if (!bancard_configurado($b) || !bancard_confirmacion_valida($b, $op)) {
    anotar($carpeta, 'FIRMA INVALIDA · pedido ' . $procesoId
         . ' · monto ' . $monto
         . ' · desde ' . ($_SERVER['REMOTE_ADDR'] ?? '?')
         . ' · NO SE TOCO NADA');

    /* A la quinta en una hora, y una sola vez por racha. Ver racha(). */
    $van = racha($carpeta, 'firma', 3600);
    if ($van === 5) {
        avisarIncidente($cfg, $carpeta, 'firma_invalida', [
            'Cuántos'          => '5 en la última hora',
            'Último pedido'    => (string)$procesoId,
            'Último importe'   => avisoGs($monto),
            'Desde'            => (string)($_SERVER['REMOTE_ADDR'] ?? 'desconocido'),
            'Qué se tocó'      => 'nada: la web los rechazó a todos',
        ]);
    }

    http_response_code(401);
    echo json_encode(['status' => 'error', 'messages' => [['key' => 'InvalidTokenError']]]);
    exit;
}

$aprobada  = bancard_aprobada($op);
$autoriz   = (string)($op['authorization_number'] ?? '');
$ticket    = (string)($op['ticket_number'] ?? '');
$codigo    = (string)($op['response_code'] ?? '');
$detalle   = (string)($op['response_description'] ?? '');

/* LOS EXTRAS, ANOTADOS ENTEROS  ·  30/10/2026
   ---------------------------------------------------------------------------
   Se escriben tal como vinieron y sin interpretarlos. El motivo es concreto:
   el manual 1.25.1 define 'payment_origin' como "Flujo de donde procede la
   transaccion" pero NO dice que valores devuelve, y ese es el unico campo que
   puede distinguir un cobro por QR de uno con tarjeta. Sin saber el valor no
   se puede elegir entre los cuatro diarios que creo Guillermo.

   Entonces se anota todo. El primer cobro por QR que entre deja el valor
   escrito aca y recien ahi se mapea, sin adivinar. Son unos pocos campos por
   linea: no ensucia el archivo y evita tener que reproducir el caso. */
$extras = (array)($op['extra_response_attributes'] ?? []);
$comoVino = '';
foreach ($extras as $k => $v) {
    if (is_scalar($v)) $comoVino .= ' · ' . $k . '=' . (string)$v;
}

anotar($carpeta, ($aprobada ? 'APROBADA' : 'RECHAZADA')
     . ' · pedido ' . $procesoId
     . ' · ' . number_format($monto, 0, ',', '.')
     . ' · cod ' . $codigo
     . ' · aut ' . ($autoriz !== '' ? $autoriz : '-')
     . ' · ticket ' . ($ticket !== '' ? $ticket : '-')
     . ' · ' . $detalle
     . ($comoVino !== '' ? '  [extras' . $comoVino . ']' : '  [sin extras]'));

/* --- Anotarlo en el pedido --------------------------------------------------
   TODO ESTO VA ENVUELTO EN UN try QUE SE TRAGA LOS ERRORES, a proposito.

   Si la base esta caida no podemos hacer nada util, pero tampoco podemos
   dejar de contestarle 200 a Bancard: la plata ya se movio y no contestar
   solo agrega un problema al que ya tenemos. El aviso quedo escrito arriba en
   bancard.log, que es papel suficiente para reconstruirlo a mano.

   La referencia del pago sigue el formato que ya usa el equipo en Odoo
   --factura/ticket/autorizacion, ver PDTC/2026/00103-- para que administracion
   lea lo mismo que esta acostumbrada a leer. */
try {
    require_once __DIR__ . '/db.php';

    $pedido = db_fila(
        'SELECT id, numero, total, estado, email FROM pedidos WHERE id = ?',
        [$procesoId]);

    if (!$pedido) {
        /* Firma valida pero no conocemos el pedido. No es un error de
           protocolo --se contesta 200 igual-- pero si algo que hay que mirar:
           o el pago entro por otro lado, o se borro la fila. */
        anotar($carpeta, 'SIN PEDIDO · llego una confirmacion valida para el id '
             . $procesoId . ' y no existe esa fila. REVISAR A MANO.');

        /* UN COBRO DE PRUEBA NO TIENE PEDIDO, Y ESO ES NORMAL.
           api/bancard-pagar.php arma el numero de operacion de las pruebas
           con un '9' adelante del reloj, asi que son de diez digitos. Los
           pedidos de verdad son ids autoincrementales: numeros chicos.

           Sin esta distincion, cada prueba de Gs. 1.000 manda un correo
           diciendo "cobro sin pedido, revisar", que es justo la clase de
           falsa alarma que hace que despues nadie mire los avisos de verdad. */
        $esPrueba = $procesoId >= 9000000000;

        avisarIncidente($cfg, $carpeta, 'sin_pedido', [
            'N° de operación' => (string)$procesoId
                               . ($esPrueba ? '  (parece un cobro DE PRUEBA)' : ''),
            'Importe'         => avisoGs($monto),
            'Resultado'       => $aprobada ? 'APROBADA' : 'rechazada',
            'Autorización'    => $autoriz !== '' ? $autoriz : '—',
            'Boleta'          => $ticket !== '' ? $ticket : '—',
            'Lo que dijo'     => $detalle,
        ]);

    } elseif ($pedido['estado'] === 'pagado') {
        /* Bancard puede reintentar el aviso. Que llegue dos veces no puede
           cobrar dos veces ni pisar lo que ya quedo escrito. */
        anotar($carpeta, 'REPETIDA · el pedido ' . $pedido['numero']
             . ' ya estaba pagado, no se toco nada');

    } else {
        /* EL IMPORTE TIENE QUE COINCIDIR.
           Una firma valida prueba que el aviso es de Bancard, no que sea por
           el pedido que creemos. Se compara contra lo que el pedido decia
           costar, con un guarani de tolerancia por el redondeo de los
           decimales que exige la API. */
        $esperado = (float)$pedido['total'];
        $coincide = abs($esperado - $monto) < 1.0;

        if ($aprobada && !$coincide) {
            anotar($carpeta, 'MONTO DISTINTO · pedido ' . $pedido['numero']
                 . ' · esperabamos ' . $esperado . ' y pagaron ' . $monto
                 . ' · NO se marca como pagado');
            db_consulta('UPDATE pedidos SET estado = ? WHERE id = ?',
                        ['revisar-pago', $procesoId]);

            avisarIncidente($cfg, $carpeta, 'monto_distinto', [
                'Pedido'       => (string)$pedido['numero'],
                'Debía costar' => avisoGs($esperado),
                'Se pagó'      => avisoGs($monto),
                'Diferencia'   => avisoGs(abs($esperado - $monto)),
                'Autorización' => $autoriz !== '' ? $autoriz : '—',
                'Boleta'       => $ticket !== '' ? $ticket : '—',
                'Estado'       => 'quedó en "revisar-pago", NO se dio por pagado',
            ]);

        } elseif ($aprobada) {
            /* Recien aca el pedido entra en la cola hacia Odoo. Un pago que no
               se concreto no tiene por que ensuciar el ERP: hasta este momento
               el pedido existe en la web y en ningun lado mas. */
            /* Se guardan los datos del cobro junto con el estado. Odoo los
               necesita despues para elegir el diario --credito o debito-- y
               para escribir la referencia del pago con el mismo formato que
               usa el equipo en el mostrador. Si no quedan guardados ahora, no
               hay de donde sacarlos: este aviso llega una sola vez. */
            /* Los extras pueden venir sueltos o adentro de un sobre, segun la
               operacion. Se busca en los dos lados en vez de suponer. */
            $extra = (array)($op['extra_response_attributes'] ?? []);

            /* SI EL AVISO NO LOS TRAE, SE LOS PREGUNTAMOS  ·  30/10/2026
               ------------------------------------------------------------
               El cobro de prueba de Gs. 1.000 mostro que el aviso llega SIN
               extras, y el manual lo confirma: la lista de elementos del aviso
               (paginas 45-48) no los incluye. Se reciben en la consulta.

               Sin esto, pago_tipo queda vacio y el puente manda TODOS los
               cobros al Diario de Tarjetas de Credito, incluidos los de
               debito. Ver bancard_consultar().

               VA DENTRO DE SU PROPIO try Y CON POCO TIEMPO DE ESPERA. Bancard
               espera nuestro 200 en 30 segundos y no responder significa que
               la transaccion queda marcada como no confirmada de su lado. Esta
               consulta es para mejorar el dato, no para decidir nada: si tarda
               o falla, se sigue sin ella y el pedido se marca pagado igual. */
            if (!$extra) {
                try {
                    $c = bancard_consultar($b, (int)$procesoId, 8);
                    $conf = (array)($c['datos']['confirmation'] ?? []);
                    $ea   = $conf['extra_attributes'] ?? ($conf['extra_response_attributes'] ?? null);
                    if (is_array($ea) && $ea) {
                        $extra = $ea;
                        $comoVino2 = '';
                        foreach ($ea as $k => $v) {
                            if (is_scalar($v)) $comoVino2 .= ' · ' . $k . '=' . (string)$v;
                        }
                        anotar($carpeta, 'EXTRAS POR CONSULTA · pedido ' . $procesoId . $comoVino2);
                    } else {
                        anotar($carpeta, 'EXTRAS POR CONSULTA · pedido ' . $procesoId
                             . ' · la consulta tampoco los trajo');
                    }
                } catch (Throwable $e) {
                    anotar($carpeta, 'EXTRAS POR CONSULTA · pedido ' . $procesoId
                         . ' · fallo: ' . $e->getMessage());
                }
            }
            $sacar = function (array $nombres) use ($op, $extra): string {
                foreach ($nombres as $n) {
                    if (!empty($op[$n]))    return (string)$op[$n];
                    if (!empty($extra[$n])) return (string)$extra[$n];
                }
                return '';
            };

            db_consulta(
                'UPDATE pedidos SET estado = ?, odoo_estado = ?,
                        pago_tipo = ?, pago_aut = ?, pago_ticket = ?,
                        pago_marca = ?, pago_tarjeta = ?
                 WHERE id = ?',
                ['pagado', 'pendiente',
                 mb_substr($sacar(['payment_card_type', 'card_type']), 0, 16),
                 mb_substr($autoriz, 0, 16),
                 mb_substr($ticket, 0, 24),
                 mb_substr($sacar(['payment_card_brand', 'card_brand']), 0, 24),
                 mb_substr($sacar(['payment_masked_card_number', 'card_masked_number']), 0, 28),
                 $procesoId]);
            anotar($carpeta, 'OK · pedido ' . $pedido['numero']
                 . ' marcado pagado y encolado para Odoo');

            avisarPorCorreo($cfg, $carpeta, (string)$pedido['numero']);

            /* El aviso de cobro para la conciliacion NO sale de aca. Sale en
               api/cola.php, cuando el puente vuelve con el numero de factura
               --un minuto despues-- porque ese numero es el que ata el cobro a
               la venta y en este instante todavia no existe. Ver el comentario
               en api/aviso-cobro.php. */

        } else {
            /* Rechazada: se anota y no se encola. El cliente puede reintentar
               con otra tarjeta; ese reintento nace como un pago nuevo, con su
               propio numero de operacion. */
            db_consulta('UPDATE pedidos SET estado = ? WHERE id = ?',
                        ['rechazado', $procesoId]);
            anotar($carpeta, 'RECHAZADO · pedido ' . $pedido['numero']
                 . ' · cod ' . $codigo . ' · ' . $detalle);

            /* UNO NO, TRES SI. Un rechazo es parte del dia: saldo, limite, un
               numero mal tipeado. Tres en media hora ya no, y ademas son tres
               ventas que todavia se pueden rescatar con un WhatsApp. */
            $van = racha($carpeta, 'rechazo', 1800);
            if ($van === 3) {
                avisarIncidente($cfg, $carpeta, 'rechazos', [
                    'Cuántos'       => '3 en la última media hora',
                    'Último pedido' => (string)$pedido['numero'],
                    'Importe'       => avisoGs($monto),
                    'Motivo'        => ($detalle !== '' ? $detalle : 'sin detalle')
                                     . ($codigo !== '' ? ' (cód. ' . $codigo . ')' : ''),
                    'Dónde verlos'  => 'en el panel, con estado "rechazado"',
                ]);
            }
        }
    }
} catch (Throwable $e) {
    anotar($carpeta, 'ERROR AL GUARDAR · pedido ' . $procesoId
         . ' · ' . $e->getMessage()
         . ' · el aviso quedo anotado arriba, hay que aplicarlo a mano');

    /* LA PEOR DE LAS CINCO, Y POR ESO NO TIENE UMBRAL NI CONDICION.
       Llego una confirmacion valida, la plata se movio, y del lado nuestro no
       quedo registrada. Hasta hoy esto terminaba en una linea de bancard.log
       que decia "hay que aplicarlo a mano" sin decirselo a nadie.

       Va dentro de su propio try --y avisarIncidente tiene otro adentro--
       porque lo unico que no puede pasar es que fallar al avisar nos impida
       contestarle 200 a Bancard. */
    try {
        avisarIncidente($cfg, $carpeta, 'error_guardar', [
            'N° de operación' => (string)$procesoId,
            'Importe'         => avisoGs($monto),
            'Resultado'       => $aprobada ? 'APROBADA' : 'rechazada',
            'Autorización'    => $autoriz !== '' ? $autoriz : '—',
            'Boleta'          => $ticket !== '' ? $ticket : '—',
            'Qué falló'       => $e->getMessage(),
            'Dónde buscarlo'  => 'bancard.log, en la carpeta de datos',
        ]);
    } catch (Throwable $e2) { /* ya esta anotado arriba */ }
}

/* --- La respuesta que espera Bancard ---------------------------------------
   Exactamente esto, con 200. Ver manual 1.25.1, pagina 51. */
echo json_encode(['status' => 'success']);
