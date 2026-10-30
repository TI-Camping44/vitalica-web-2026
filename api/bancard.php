<?php
/* ============================================================================
   VITALICA — api/bancard.php  ·  HABLAR CON EL vPOS DE BANCARD
   ----------------------------------------------------------------------------
   Este archivo NO atiende pedidos del navegador: son funciones que usan los
   endpoints de al lado (bancard-pagar.php, bancard-confirmar.php). Incluirlo
   no imprime nada.

   QUE ES EL vPOS, EN UNA LINEA: el cliente carga la tarjeta en un formulario
   de Bancard --un iframe-- embebido en nuestro checkout, y Bancard nos avisa
   despues, por su cuenta, si el pago salio o no.

   LO MAS IMPORTANTE DE TODO: el numero de tarjeta, el vencimiento y el codigo
   de seguridad NUNCA pasan por nuestro servidor. Los recibe el iframe, que es
   de Bancard y corre en el dominio de Bancard. Nosotros no los vemos, no los
   guardamos y no los podemos guardar aunque quisieramos. Esa es toda la gracia
   de integrar asi y no con un formulario propio: es lo que nos mantiene fuera
   del alcance de PCI.

   LAS CUATRO OPERACIONES (manual 1.25.1, "Pago ocasional"):

     single_buy ................ la pedimos nosotros. Devuelve un process_id
                                 con el que se levanta el iframe.
     confirmacion .............. la pide BANCARD a nosotros, a la URL que
                                 cargamos en el portal. Vive en
                                 bancard-confirmar.php, no aca.
     single_buy/rollback ....... la pedimos nosotros para anular un pago.
     single_buy/confirmations .. la pedimos nosotros para preguntar como quedo
                                 una transaccion.

   Las ultimas dos no son opcionales: estan en la lista de test que hay que
   completar para pedir la certificacion.

   EL TOKEN NO ES UNA SESION. Es un md5 que se arma concatenando la clave
   privada con los datos de la operacion, distinto para cada operacion. Es la
   firma del pedido: prueba que lo armo alguien que tiene la clave privada,
   sin mandar la clave privada. Por eso el orden de las partes importa y un
   solo caracter de diferencia invalida todo.
   ============================================================================ */

declare(strict_types=1);

/* --- Rutas de la API -------------------------------------------------------
   El puerto 8888 de staging no es un capricho del manual: es un puerto no
   estandar, y los hosting compartidos suelen dejar salir solo por 80 y 443.
   Si esta cerrado no podemos certificar desde este servidor. Lo comprueba
   bancard-diagnostico.php antes de que escribamos nada mas. */
const BANCARD_PRODUCCION = 'https://vpos.infonet.com.py';
const BANCARD_STAGING    = 'https://vpos.infonet.com.py:8888';

const BANCARD_RUTA_COMPRA     = '/vpos/api/0.3/single_buy';
const BANCARD_RUTA_ROLLBACK   = '/vpos/api/0.3/single_buy/rollback';
const BANCARD_RUTA_CONSULTA   = '/vpos/api/0.3/single_buy/confirmations';


/* --- La configuracion, con los valores por omision -------------------------
   Devuelve siempre un arreglo completo, asi el resto del codigo no tiene que
   andar preguntando si cada clave existe. */
function bancard_cfg(array $cfg): array {
    $b = $cfg['bancard'] ?? [];
    return [
        'activo'      => (bool)($b['activo'] ?? false),
        'entorno'     => ($b['entorno'] ?? 'staging') === 'produccion' ? 'produccion' : 'staging',
        'clave_publica' => trim((string)($b['clave_publica'] ?? '')),
        'clave_privada' => trim((string)($b['clave_privada'] ?? '')),
        'diagnostico_clave' => trim((string)($b['diagnostico_clave'] ?? '')),
    ];
}

function bancard_base(array $b): string {
    return $b['entorno'] === 'produccion' ? BANCARD_PRODUCCION : BANCARD_STAGING;
}

/* Esta configurado como para intentar hablarle. No dice que el pago este
   habilitado para los clientes: eso lo decide 'activo'. */
function bancard_configurado(array $b): bool {
    return $b['clave_publica'] !== '' && $b['clave_privada'] !== '';
}


/* --- El importe, como lo quiere Bancard ------------------------------------
   Decimal (15,2) con punto como separador: 330000 se manda "330000.00".

   El guarani no tiene centavos, asi que los dos decimales son siempre ".00".
   Igual hay que ponerlos: el token se arma con el importe YA FORMATEADO, asi
   que si aca sale "330000" y Bancard espera "330000.00", el md5 no coincide y
   la respuesta es InvalidTokenError sin mas explicacion. Es el error mas
   tipico de esta integracion y el mas dificil de ver. */
function bancard_monto($n): string {
    return number_format((float)$n, 2, '.', '');
}


/* --- El token de cada operacion --------------------------------------------
   El orden de las partes sale del manual (pagina 8) y no se puede cambiar:

     single_buy ...... privada + shop_process_id + amount + currency
     confirmacion .... privada + shop_process_id + "confirm" + amount + currency
     rollback ........ privada + shop_process_id + "rollback" + "0.00"
     consulta ........ privada + shop_process_id + "get_confirmation"

   El "0.00" del rollback es literal: se firma con cero, no con el importe
   del pago. */
function bancard_token(string $privada, array $partes): string {
    return md5($privada . implode('', $partes));
}


/* --- La llamada HTTP -------------------------------------------------------
   Todas las operaciones son un POST con el mismo sobre: la clave publica
   afuera y la operacion adentro.

   Devuelve SIEMPRE un arreglo con la misma forma, pase lo que pase:
     ok      -> bool, si Bancard contesto status "success"
     http    -> codigo HTTP (0 si no se pudo ni conectar)
     datos   -> el JSON decodificado, o []
     error   -> texto para el log, vacio si salio bien
   El que llama no tiene que mirar curl ni json_decode. */
/* $extraArriba son parametros que van AL LADO de 'operation' y no adentro.
   Parece un detalle y no lo es: 'extra_response_attributes' va DENTRO de
   operation en el pedido de pago (manual 1.25.1, pagina 12) y AL LADO en la
   consulta de confirmacion (pagina 57). Puesto en el lugar equivocado,
   Bancard no se queja: simplemente devuelve la respuesta sin los extras, que
   es el peor de los dos resultados posibles. */
function bancard_llamar(array $b, string $ruta, array $operacion, int $timeout = 25, array $extraArriba = []): array {
    $url = bancard_base($b) . $ruta;
    $cuerpo = json_encode(array_merge([
        'public_key' => $b['clave_publica'],
        'operation'  => $operacion,
    ], $extraArriba), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => $cuerpo,
        CURLOPT_HTTPHEADER     => ['Content-Type: application/json', 'Expect:'],
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_CONNECTTIMEOUT => 10,
        /* El manual pide TLS 1.2 como minimo para ser cliente de sus servicios
           (pagina 7). Se fija explicito y no se confia en el default del
           servidor, que puede ser mas viejo. */
        CURLOPT_SSLVERSION     => CURL_SSLVERSION_TLSv1_2,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);

    $respuesta = curl_exec($ch);
    $http      = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $errCurl   = curl_error($ch);
    curl_close($ch);

    if ($respuesta === false) {
        return ['ok' => false, 'http' => 0, 'datos' => [], 'error' => 'conexion: ' . $errCurl];
    }

    $datos = json_decode((string)$respuesta, true);
    if (!is_array($datos)) {
        return ['ok' => false, 'http' => $http, 'datos' => [],
                'error' => 'respuesta ilegible (http ' . $http . '): ' . substr((string)$respuesta, 0, 200)];
    }

    $ok = (($datos['status'] ?? '') === 'success');
    $error = '';
    if (!$ok) {
        /* Bancard devuelve los motivos en messages[].key / .dsc */
        $partes = [];
        foreach (($datos['messages'] ?? []) as $m) {
            $partes[] = trim(($m['key'] ?? '') . ' ' . ($m['dsc'] ?? ''));
        }
        $error = $partes ? implode(' | ', $partes) : ('status ' . ($datos['status'] ?? '?'));
    }

    return ['ok' => $ok, 'http' => $http, 'datos' => $datos, 'error' => $error];
}


/* --- 1) Arrancar un pago ---------------------------------------------------
   Devuelve el process_id con el que el navegador levanta el iframe.

   $procesoId tiene que ser un ENTERO de hasta 15 digitos y unico por compra.
   Nuestro numero lindo --VIT-261021-9898-- no sirve: es texto. Se usa el id
   de la fila en la tabla de pedidos, que ya es numerico, unico y lo genera la
   base. El cliente sigue viendo el numero lindo; Bancard ve el id.

   $volverA es a donde manda Bancard al cliente cuando termina. OJO con esto:
   el manual avisa que si la tarjeta es RECHAZADA tambien lo manda ahi. Asi
   que esa pagina no puede dar por hecho que el pago salio bien; tiene que
   preguntar primero. */
function bancard_single_buy(array $b, int $procesoId, $monto, string $descripcion,
                            string $volverA, string $cancelarA = ''): array {
    $amount   = bancard_monto($monto);
    $currency = 'PYG';

    $operacion = [
        'token'           => bancard_token($b['clave_privada'], [(string)$procesoId, $amount, $currency]),
        'shop_process_id' => $procesoId,
        'amount'          => $amount,
        'currency'        => $currency,
        /* String (20) y lo ve el cliente en el resumen de su tarjeta. Se corta
           aca para que Bancard no rechace el pedido entero por un campo largo. */
        'description'     => mb_substr($descripcion, 0, 20),
        'return_url'      => $volverA,
        'cancel_url'      => $cancelarA !== '' ? $cancelarA : $volverA,
        /* DATOS EXTRA QUE HAY QUE PEDIR, SI NO NO VIENEN  ·  23/10/2026
           --------------------------------------------------------------
           Bancard no los manda por omision: si no se los pide aca, la
           confirmacion llega sin ellos y despues no hay de donde sacarlos.

           Los pidio administracion. En Odoo, la pantalla de registrar un
           pago con tarjeta tiene campos propios para la marca, la entidad,
           el codigo de autorizacion y el numero de boleta; hasta ahora los
           llenaba una persona mirando el voucher. Con esto se llenan solos.

             payment_card_type   credito o debito -> decide el diario
             payment_card_brand  Visa, Mastercard... -> "Tipo Tarjeta"
             payment_masked_card_number  los ultimos digitos, para cotejar */
        /* LO QUE LE PEDIMOS A BANCARD QUE NOS DEVUELVA  ·  payment_origin agregado el 30/10/2026
           ----------------------------------------------------------------------
           Estos campos NO vienen solos: hay que pedirlos. Bancard devuelve
           unicamente los que estan en esta lista.

           payment_origin --"Flujo de donde procede la transaccion", manual
           1.25.1 pagina 12-- es el unico candidato para distinguir un cobro
           por QR de uno con tarjeta, y hasta hoy no lo pediamos.

           POR QUE HACE FALTA: Guillermo creo en Odoo cuatro diarios, QR y
           tarjeta por separado, cada uno en credito y debito. Para elegir
           bien hay que saber si la plata entro por QR, y payment_card_type no
           alcanza: el manual dice que 'account_debit' lo devuelven PIX y
           "algunas tx con QR (dependiente de la entidad)". Algunas.

           EL MANUAL NO DICE QUE VALORES DEVUELVE. Por eso se pide ahora y se
           anota entero en bancard.log: el primer cobro por QR que entre nos
           va a decir el valor, y recien ahi se mapea. Pedirlo no cuesta nada
           y no cambia nada si no lo usamos. */
        'extra_response_attributes' => [
            'payment_card_type',
            'payment_card_brand',
            'payment_masked_card_number',
            'payment_origin',
        ],
    ];

    $r = bancard_llamar($b, BANCARD_RUTA_COMPRA, $operacion);
    $r['process_id'] = (string)($r['datos']['process_id'] ?? '');
    return $r;
}


/* --- 2) Anular un pago -----------------------------------------------------
   Se manda cuando el cliente abandona el pago, cuando lo cancela, o cuando
   hay que devolverlo.

   Solo funciona el MISMO DIA de la operacion, antes de que impacte en el
   extracto del cliente. Despues de eso hay que pedir la anulacion a mano por
   el portal de Bancard: no hay API que lo haga. */
function bancard_rollback(array $b, int $procesoId): array {
    $operacion = [
        'token'           => bancard_token($b['clave_privada'], [(string)$procesoId, 'rollback', '0.00']),
        'shop_process_id' => (string)$procesoId,
    ];
    return bancard_llamar($b, BANCARD_RUTA_ROLLBACK, $operacion);
}


/* --- 3) Preguntar como quedo una transaccion -------------------------------
   La red de seguridad de todo esto.

   Si arrancamos un pago y la confirmacion de Bancard no llega --se cayo la
   conexion, nuestro servidor contesto tarde, lo que sea--, el pedido queda en
   el limbo: el cliente pago y nosotros no sabemos. Esta operacion lo saca del
   limbo. El manual recomienda esperar 10 minutos antes de preguntar. */
function bancard_consultar(array $b, int $procesoId, int $timeout = 25): array {
    $operacion = [
        'token'           => bancard_token($b['clave_privada'], [(string)$procesoId, 'get_confirmation']),
        'shop_process_id' => (string)$procesoId,
    ];

    /* LOS EXTRAS HAY QUE PEDIRLOS TAMBIEN ACA  ·  30/10/2026
       ------------------------------------------------------------------------
       Descubierto con el cobro de prueba de Gs. 1.000: el aviso que Bancard
       manda a la URL de confirmacion llega SIN los extras. Quedo escrito en
       bancard.log:

           APROBADA · pedido 9793386536 · 1.000 · cod 00 · aut 196326
           · ticket 5825444188 · Transaccion aprobada  [sin extras]

       Y tiene sentido: el manual, en la lista de elementos del aviso (paginas
       45 a 48), no menciona extra_response_attributes en ningun lado. Los
       extras se piden en el pedido de pago y se reciben en LA CONSULTA.

       POR QUE IMPORTA: sin payment_card_type, 'pago_tipo' queda vacio, y el
       puente elige el diario de Odoo con

           pagoTipo === 'debit' ? Diario de Debito : Diario de Credito

       o sea que TODO cobro con tarjeta de debito terminaria registrado en el
       Diario de Tarjetas de Credito. No se pierde plata, pero la conciliacion
       no cuadra y se descubre tarde.

       OJO CON EL NOMBRE: aca el parametro NO es 'payment_card_type' como en el
       pedido de pago, sino 'confirmation.extra_attributes' (pagina 57), y va
       al lado de 'operation', no adentro. */
    return bancard_llamar($b, BANCARD_RUTA_CONSULTA, $operacion, $timeout, [
        'extra_response_attributes' => ['confirmation.extra_attributes'],
    ]);
}


/* --- El token que tiene que traer la confirmacion de Bancard ---------------
   Cuando Bancard nos avisa el resultado, firma el aviso con el mismo metodo.
   Recalculamos el md5 y comparamos: si no coincide, el aviso no lo mando
   Bancard y hay que ignorarlo.

   SIN ESTA COMPROBACION CUALQUIERA PODRIA DARSE UN PEDIDO POR PAGADO
   mandandole un POST a nuestra URL de confirmacion, que es publica y esta
   cargada en el portal. Es la unica cosa que separa "Bancard nos aviso" de
   "alguien dice ser Bancard".

   Se compara con hash_equals y no con == : comparar cadenas con == filtra,
   por el tiempo que tarda, cuantos caracteres del principio acertaste. */
function bancard_confirmacion_valida(array $b, array $op): bool {
    $procesoId = (string)($op['shop_process_id'] ?? '');
    $amount    = (string)($op['amount'] ?? '');
    $currency  = (string)($op['currency'] ?? '');
    $recibido  = (string)($op['token'] ?? '');
    if ($procesoId === '' || $recibido === '') return false;

    $esperado = bancard_token($b['clave_privada'], [$procesoId, 'confirm', $amount, $currency]);
    return hash_equals($esperado, $recibido);
}


/* --- Leer el resultado de una confirmacion ---------------------------------
   Bancard manda dos campos que dicen lo mismo de dos formas: 'response' (S o
   N) y 'response_code' ("00" es aprobada). Se exigen los dos de acuerdo para
   dar un pago por bueno. */
function bancard_aprobada(array $op): bool {
    return strtoupper((string)($op['response'] ?? '')) === 'S'
        && (string)($op['response_code'] ?? '') === '00';
}
