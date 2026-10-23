<?php
/* ============================================================================
   VITALICA — api/bancard-estado.php  ·  ¿COMO QUEDO MI PAGO?
   ----------------------------------------------------------------------------
   Lo llama el navegador cuando Bancard le devuelve el cliente, para saber que
   mostrarle.

   POR QUE NO ALCANZA CON LA VUELTA DEL NAVEGADOR
   ----------------------------------------------------------------------------
   Bancard manda al cliente a nuestra return_url TANTO SI PAGO COMO SI LE
   RECHAZARON LA TARJETA. Lo dice el manual y es facil de pasar por alto:
   "Tener en cuenta que, si la tarjeta es rechazada, tambien se le redirigira
   a esta URL". Dar por bueno un pago porque el cliente volvio seria regalar
   mercaderia a quien no pudo pagar.

   La verdad la dice la confirmacion que Bancard le manda a NUESTRO servidor,
   firmada. Este endpoint solo lee lo que esa confirmacion ya dejo escrito.

   POR QUE PIDE EL NUMERO ADEMAS DEL ID
   ----------------------------------------------------------------------------
   El id de pedido es un autoincremental: 848, 849, 850. Si bastara con el id,
   cualquiera podria contar de uno en uno y averiguar el estado de los pedidos
   ajenos. El numero --VIT-261023-9898-- lleva cuatro digitos al azar, y hay
   que acertar los dos juntos. No es un secreto fuerte, pero esto tampoco
   devuelve nada sensible: una palabra que dice como quedo el pago.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

$rutaConfig = __DIR__ . '/config.php';
if (!file_exists($rutaConfig)) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'sin_configurar']);
    exit;
}
$cfg = require $rutaConfig;

$id     = (int)($_GET['pedido'] ?? 0);
$numero = preg_replace('/[^A-Za-z0-9\-]/', '', (string)($_GET['numero'] ?? ''));

if ($id <= 0 || $numero === '') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'faltan_datos']);
    exit;
}

try {
    require_once __DIR__ . '/db.php';
    $pedido = db_fila('SELECT id, numero, estado FROM pedidos WHERE id = ? AND numero = ?',
                      [$id, $numero]);
} catch (Throwable $e) {
    http_response_code(503);
    echo json_encode(['ok' => false, 'error' => 'base_no_disponible']);
    exit;
}

if (!$pedido) {
    /* Mismo error para "no existe" y para "no coincide el numero": decir cual
       de las dos cosas pasó seria justamente lo que necesita alguien que esta
       probando ids al azar. */
    http_response_code(404);
    echo json_encode(['ok' => false, 'error' => 'no_encontrado']);
    exit;
}

/* Se devuelve el estado crudo y, al lado, lo que significa para la pantalla.
   Que el navegador no tenga que saber de estados internos: hoy son estos,
   mañana puede haber otro y no queremos tocar el checkout por eso. */
$estado = (string)$pedido['estado'];

switch ($estado) {
    case 'pagado':
        $resumen = 'pagado';
        break;
    case 'rechazado':
        $resumen = 'rechazado';
        break;
    case 'revisar-pago':
        /* El importe confirmado no coincidia con el del pedido. Para el
           cliente es "lo estamos revisando", no un rechazo: su tarjeta si se
           movio y decirle que no se pago seria mentirle. */
        $resumen = 'revisando';
        break;
    case 'esperando-pago':
        /* Todavia no llego la confirmacion. Puede ser que el cliente haya
           cerrado el formulario, o que el aviso de Bancard venga en camino. */
        $resumen = 'esperando';
        break;
    default:
        /* 'nuevo' y cualquier otro: es un pedido que no se paga con tarjeta. */
        $resumen = 'sin-tarjeta';
}

echo json_encode([
    'ok'      => true,
    'numero'  => $pedido['numero'],
    'estado'  => $resumen,
], JSON_UNESCAPED_UNICODE);
