<?php
/* ============================================================================
   VITALICA — api/datos.php  ·  LOS DATOS DE ODOO, SIN PASAR POR UNA PERSONA
   ----------------------------------------------------------------------------
   Lo llama Apps Script una vez por día. Recibe lo que leyó de Odoo y lo guarda.

       POST { secreto, tipo: 'clientes'|'mayorista'|'precios'|'cupones', datos: [...] }

   POR QUÉ EXISTE
   --------------
   Hasta hoy estos tres archivos se generaban en la máquina de sistemas y
   alguien los subía por cPanel:

       herramientas/sync-clientes.php   → api/datos-clientes.php
       herramientas/sync-mayorista.php  → api/datos-mayorista.php
       herramientas/sync-precios.php    → assets/js/precios.js

   Funcionaba, pero dependía de que esa persona estuviera. Si Facundo se toma
   vacaciones, los precios de la web se congelan en el día que se fue.

   Apps Script llega a los dos lados —a Odoo y a este servidor— así que puede
   hacer el viaje completo solo.

   ----------------------------------------------------------------------------
   ESTE ARCHIVO NUNCA ESCRIBE LO QUE LE MANDAN
   ----------------------------------------------------------------------------
   Y eso es lo más importante de acá.

   Un endpoint que recibe contenido y lo escribe en un .php o un .js es una
   puerta para ejecutar código en el servidor: quien consiga el secreto deja
   de poder "mandar datos" y pasa a poder "mandar programas".

   Entonces:

     · Los datos de clientes y de precios mayoristas se guardan como JSON, y
       FUERA de public_html —en la carpeta de pedidos, que ya está protegida—.
       Un JSON no se ejecuta: lo peor que puede pasar es que queden datos
       basura y el autocompletado deje de andar hasta el próximo sync.

     · precios.js sí tiene que ser un .js dentro de public_html, porque lo
       carga el navegador. Pero el contenido NO viene de afuera: acá se
       validan los números uno por uno y el archivo se arma de cero con
       ellos. Lo que llega son valores, no texto. Un código de barras que no
       sean dígitos, o un precio que no sea un número, no entra.

   La regla, dicha corta: de afuera llegan NÚMEROS; el texto lo escribe este
   archivo.
   ============================================================================ */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function datos_responder(array $d, int $codigo = 200): void
{
    http_response_code($codigo);
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}

$cfgArchivo = __DIR__ . '/config.php';
$cfg = is_readable($cfgArchivo) ? (require $cfgArchivo) : [];
$esperado = (string)($cfg['odoo']['puente_secreto'] ?? '');
$carpeta  = ($cfg['carpeta_pedidos'] ?? '') ?: (__DIR__ . '/almacen');

$entra = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($entra)) $entra = [];

if ($esperado === '' || !hash_equals($esperado, (string)($entra['secreto'] ?? ''))) {
    datos_responder(['ok' => false, 'error' => 'No autorizado'], 403);
}

$tipo  = (string)($entra['tipo'] ?? '');
$datos = $entra['datos'] ?? null;
if (!is_array($datos)) datos_responder(['ok' => false, 'error' => 'Faltan los datos'], 400);

/* Guardado atómico: se escribe a un archivo temporal y se renombra. Sin esto,
   alguien que lea el archivo justo mientras se escribe se encuentra un JSON a
   medias, y eso se ve como "no existe ningún cliente". */
function datos_guardar(string $ruta, string $contenido): bool
{
    $tmp = $ruta . '.tmp';
    if (@file_put_contents($tmp, $contenido, LOCK_EX) === false) return false;
    if (!@rename($tmp, $ruta)) { @unlink($tmp); return false; }
    return true;
}

switch ($tipo) {

/* --------------------------------------------------------------------------
   CLIENTES: el RUC y lo que se completa solo en el formulario.
   -------------------------------------------------------------------------- */
case 'clientes': {
    $rucs = [];
    $ci   = [];

    foreach ($datos as $f) {
        if (!is_array($f)) continue;

        /* Misma forma que valida clientes_documento(): dígitos, guion,
           verificador. Lo que no la cumpla no entra. */
        $ruc = preg_replace('/[^0-9\-]/', '', (string)($f['ruc'] ?? ''));
        if (!preg_match('/^(\d{5,10})-(\d)$/', $ruc, $m)) continue;

        $nombre = trim(mb_substr((string)($f['n'] ?? ''), 0, 160));
        if ($nombre === '') continue;

        $fila = [
            'n' => $nombre,
            'c' => trim(mb_substr((string)($f['c'] ?? ''), 0, 80)),
            'd' => trim(mb_substr((string)($f['d'] ?? ''), 0, 200)),
            'l' => trim(mb_substr((string)($f['l'] ?? ''), 0, 40)),
            /* El hash del correo: 64 caracteres hexadecimales y nada más.
               Si viniera un correo en claro por error, esto lo descarta. */
            'e' => preg_match('/^[a-f0-9]{64}$/i', (string)($f['e'] ?? ''))
                 ? strtolower((string)$f['e']) : '',
        ];

        $rucs[$ruc] = $fila;
        if (!isset($ci[$m[1]])) $ci[$m[1]] = $fila;
    }

    /* Un sync que viene casi vacío es un sync que salió mal —se cortó la
       lectura, cambió un permiso en Odoo—. Pisar 5.000 fichas buenas con
       veinte es peor que no actualizar: mejor quedarse con las de ayer. */
    if (count($rucs) < 100) {
        datos_responder(['ok' => false, 'error' => 'Vinieron solo ' . count($rucs)
            . ' fichas. No se guarda: parece una lectura incompleta.'], 400);
    }

    $json = json_encode(['generado' => date('c'), 'rucs' => $rucs, 'ci' => $ci],
                        JSON_UNESCAPED_UNICODE);
    if (!datos_guardar($carpeta . '/datos-clientes.json', $json)) {
        datos_responder(['ok' => false, 'error' => 'No se pudo escribir'], 500);
    }
    datos_responder(['ok' => true, 'guardados' => count($rucs)]);
}

/* --------------------------------------------------------------------------
   PRECIOS MAYORISTAS: las listas que ve cada comercio aprobado.
   -------------------------------------------------------------------------- */
case 'mayorista': {
    $filas = [];
    foreach ($datos as $f) {
        if (!is_array($f)) continue;
        $codigo = preg_replace('/\D/', '', (string)($f['codigo'] ?? ''));
        $lista  = trim(mb_substr((string)($f['lista'] ?? ''), 0, 32));
        $precio = (int)($f['precio'] ?? 0);
        $desde  = max(1, (int)($f['desde'] ?? 1));
        if ($codigo === '' || $lista === '' || $precio <= 0) continue;

        $filas[] = ['lista' => $lista, 'codigo' => $codigo,
                    'desde' => $desde, 'precio' => $precio,
                    'nombre' => trim(mb_substr((string)($f['nombre'] ?? ''), 0, 160))];
    }

    if (count($filas) < 10) {
        datos_responder(['ok' => false, 'error' => 'Vinieron solo ' . count($filas)
            . ' precios. No se guarda.'], 400);
    }

    $json = json_encode(['generado' => date('c'), 'filas' => $filas],
                        JSON_UNESCAPED_UNICODE);
    if (!datos_guardar($carpeta . '/datos-mayorista.json', $json)) {
        datos_responder(['ok' => false, 'error' => 'No se pudo escribir'], 500);
    }
    datos_responder(['ok' => true, 'guardados' => count($filas)]);
}

/* --------------------------------------------------------------------------
   CUPONES DE GIMNASIO  ·  21/10/2026
   --------------------------------------------------------------------------
   Los 14 códigos de convenio con gimnasios (GTCMAR, BIGGCEN, RMLAM…), con el
   nombre del gimnasio y el id de su programa en Odoo.

   NO TERMINA EN UN .js PÚBLICO, Y ESA ES LA DECISIÓN IMPORTANTE.
   Los precios sí van a un .js porque el navegador los necesita en cada página.
   Estos no: los valida api/cupon.php, en el servidor. Si la lista fuera
   pública, cualquiera que abra el código del sitio se lleva los 14 códigos y
   el 10% sin ser socio de ningún gimnasio. Hoy hay que conocer el código
   —está en un cartel adentro del gym— y esa barrera, floja como es, es la
   única que existe. Publicarla sería sacarla.

   El id del programa viaja porque lo necesita el puente para aplicar el cupón
   en Odoo como lo haría un vendedor. El navegador nunca lo ve.
   -------------------------------------------------------------------------- */
case 'cupones': {
    $filas = [];
    foreach ($datos as $f) {
        if (!is_array($f)) continue;
        /* El código se normaliza igual que en Odoo: mayúsculas, sin espacios.
           Odoo distingue mayúsculas de minúsculas (GTCLUQ sí, gtcluq no), así
           que acá se guarda en mayúsculas y api/cupon.php compara igual. */
        $codigo = strtoupper(preg_replace('/[^A-Za-z0-9\-]/', '', (string)($f['codigo'] ?? '')));
        $gim    = trim(mb_substr((string)($f['gimnasio'] ?? ''), 0, 80));
        $prog   = (int)($f['programa'] ?? 0);
        if ($codigo === '' || $gim === '' || $prog <= 0) continue;

        $fila = ['gimnasio' => $gim, 'programa' => $prog];

        /* CUPONES DE STAFF  ·  05/11/2026
           --------------------------------------------------------------
           Son como los de convenio pero con dos diferencias: descuentan 15%
           en vez de 10%, y solo los puede usar gente concreta.

           La lista de autorizados viaja ACÁ y no se consulta en el momento
           porque la web no llega a Odoo: SATI bloquea la salida. Es el mismo
           motivo por el que los códigos mismos bajan por este sync.

           EL PORCENTAJE TAMBIÉN VIAJA. Antes el 10% estaba escrito en
           api/cupon.php. Con dos porcentajes distintos, dejarlo escrito
           obliga a tocar código cada vez que Odoo cambie uno, y a que
           alguien se acuerde. Lo que manda es el programa de Odoo.

           Se guardan los documentos, no los nombres ni los ids: es lo que
           el checkout tiene a mano cuando alguien escribe el código, y es
           con lo que ya se controla el "uno por persona". */
        if (!empty($f['staff'])) {
            $fila['staff'] = true;

            $docs = [];
            foreach ((array)($f['documentos'] ?? []) as $d) {
                /* Mismo formato que usa cupones_persona(): solo dígitos, sin
                   puntos ni guiones, para que 4.914.363-8 y 49143638 sean la
                   misma persona. El dígito verificador se descarta: en la web
                   se escribe separado y a veces no se escribe. */
                $d = preg_replace('/\D/', '', (string)$d);
                if ($d !== '' && strlen($d) >= 5) $docs[] = $d;
            }
            $fila['documentos'] = array_values(array_unique($docs));
        }

        $pct = (int)($f['porcentaje'] ?? 0);
        if ($pct > 0 && $pct <= 100) $fila['porcentaje'] = $pct;

        $filas[$codigo] = $fila;
    }

    /* Son 14. Menos de 5 es un sync a medias: mejor quedarse con la copia de
       ayer que con una lista recortada, que haría rebotar cupones buenos. */
    if (count($filas) < 5) {
        datos_responder(['ok' => false, 'error' => 'Vinieron solo ' . count($filas)
            . ' cupones. No se guarda.'], 400);
    }

    $json = json_encode(['generado' => date('c'), 'cupones' => $filas],
                        JSON_UNESCAPED_UNICODE);
    if (!datos_guardar($carpeta . '/datos-cupones-gym.json', $json)) {
        datos_responder(['ok' => false, 'error' => 'No se pudo escribir'], 500);
    }
    datos_responder(['ok' => true, 'guardados' => count($filas)]);
}

/* --------------------------------------------------------------------------
   STOCK POR ALMACÉN, PARA LOS STANDS DE GIMNASIO  ·  29/10/2026
   --------------------------------------------------------------------------
   Lo que hay en el estante de cada gimnasio. Lo lee api/stands/stand.php
   cuando alguien escanea el QR del stand.

   NO VA A UN .js PÚBLICO, por el mismo motivo que los cupones: publicar el
   stock de cada local es contarle a la competencia qué vendemos, dónde y
   cuánto nos queda. El navegador recibe solo el catálogo del stand que
   escaneó, y eso lo decide el servidor.

   UN ALMACÉN SIN PRODUCTOS SE GUARDA IGUAL, y es la decisión que sostiene
   todo lo demás. Del otro lado hacen falta tres respuestas distintas:

       está y tiene productos  → se muestra el catálogo
       está y viene vacío      → "sin stock", y es verdad: lo sabemos
       no está                 → no sabemos, y no se muestra nada

   Si los almacenes vacíos no se guardaran, los dos últimos casos serían
   indistinguibles y le diríamos "no hay nada" a alguien parado frente a un
   estante lleno.
   -------------------------------------------------------------------------- */
case 'stock-stands': {
    $almacenes = [];
    $conStock  = 0;

    foreach ($datos as $a) {
        if (!is_array($a)) continue;
        $aid = (int)($a['almacen_id'] ?? 0);
        if ($aid <= 0) continue;

        $filas = [];
        foreach ((array)($a['productos'] ?? []) as $p) {
            if (!is_array($p)) continue;

            $pid    = (int)($p['producto_id'] ?? 0);
            $nombre = trim(mb_substr((string)($p['producto'] ?? ''), 0, 160));
            $disp   = (int)($p['disponible'] ?? 0);
            $precio = (int)($p['precio'] ?? 0);
            if ($pid <= 0 || $nombre === '' || $disp <= 0) continue;

            /* Un precio en 0 o en 1 Gs es una carga a medias en Odoo, igual
               que en el sync de precios. No se muestra: un producto sin
               precio en un stand es una venta que alguien tiene que arreglar
               a mano después. */
            if ($precio <= 1) continue;

            /* El código de barras es la llave con la que la página del stand
               cruza contra el catálogo de la web.

               O ES UN CÓDIGO ENTERO O NO ES NADA. Limpiar los no-dígitos y
               quedarse con lo que sobra convierte "ABC-123" en "123", y un
               pedazo de código puede coincidir con el producto equivocado:
               el stand mostraría la foto y el nombre de otra cosa. Un EAN
               tiene entre 8 y 14 dígitos; lo que no entre en ese rango se
               guarda sin código y cae al nombre de Odoo, que es feo pero
               cierto. */
            $bc = preg_replace('/\D/', '', (string)($p['barcode'] ?? ''));
            if (!preg_match('/^\d{8,14}$/', $bc)) $bc = '';

            $filas[] = ['id' => $pid, 'n' => $nombre, 'b' => $bc,
                        'p' => $precio, 'd' => $disp];
            $conStock++;
        }

        /* DE QUE GIMNASIO ES ESTE ALMACEN  ·  28/11/2026
           --------------------------------------------------------------
           La página del QR no lo necesita: ahí el stand ya se identifica
           por almacén. Lo necesita el checkout, que cuando alguien pide
           "entrega en el gimnasio" tiene el NOMBRE del gimnasio y nada
           más, y sin esto no sabe en qué almacén mirar.

           Lo arma el puente desde x_studio_almacen_del_gimnasio del
           programa de lealtad, así que un gimnasio nuevo entra solo. Si no
           viene, no es un error: se guarda vacío y el control de stock
           trata ese gimnasio como "no sé nada" y deja comprar. */
        $gimnasios = [];
        foreach ((array)($a['gimnasios'] ?? []) as $g) {
            $g = trim(mb_substr((string)$g, 0, 120));
            if ($g !== '' && !in_array($g, $gimnasios, true)) $gimnasios[] = $g;
        }

        $almacenes[$aid] = [
            'almacen'   => trim(mb_substr((string)($a['almacen'] ?? ''), 0, 120)),
            'gimnasios' => $gimnasios,
            'productos' => $filas,
        ];
    }

    /* Vitalica tiene 18 almacenes. Si llegan menos de 5 es una lectura
       cortada, no un inventario vacío: mejor quedarse con la copia anterior,
       que stand.php va a marcar como desactualizada, que pisarla con una
       lista a medias y apagar stands que sí tienen mercadería. */
    if (count($almacenes) < 5) {
        datos_responder(['ok' => false, 'error' => 'Vinieron solo ' . count($almacenes)
            . ' almacenes. No se guarda: parece una lectura incompleta.'], 400);
    }

    $json = json_encode(['generado' => date('c'), 'almacenes' => $almacenes],
                        JSON_UNESCAPED_UNICODE);
    if (!datos_guardar($carpeta . '/datos-stock-stands.json', $json)) {
        datos_responder(['ok' => false, 'error' => 'No se pudo escribir'], 500);
    }
    datos_responder(['ok' => true, 'almacenes' => count($almacenes),
                     'guardados' => $conStock]);
}

/* --------------------------------------------------------------------------
   PRECIOS PÚBLICOS Y STOCK: el único que termina en un .js dentro de
   public_html, porque lo carga el navegador en cada página.
   -------------------------------------------------------------------------- */
case 'precios': {
    /* De afuera llegan cinco listas de pares. Acá se validan y se arma el
       archivo de cero. Nada de lo que llega se escribe tal cual. */
    $bloques = [
        'VITALICA_PRECIOS'           => ['num', $datos['precios']       ?? []],
        'VITALICA_PRECIO_DESDE'      => ['bool', $datos['desde']        ?? []],
        'VITALICA_STOCK'             => ['num', $datos['stock']         ?? []],
        'VITALICA_PRECIOS_VARIANTE'  => ['num', $datos['precioVar']     ?? []],
        'VITALICA_STOCK_VARIANTE'    => ['num', $datos['stockVar']      ?? []],

        /* LAS TABLAS DE UNA PROMOCION CON FECHA  ·  25/11/2026
           -------------------------------------------------------------
           PRECIOS_ANTES es el precio de la regla SIN fechas: el que el
           sitio muestra tachado al lado del de promocion. PROMO_PRODUCTOS
           lleva el porcentaje de rebaja de cada producto, para la etiqueta.

           SE ESCRIBEN SIEMPRE, aunque vengan vacias. Si faltaran, un
           precios.js viejo dejaria las tablas de la vez anterior vivas en
           el navegador y la promocion no se apagaria nunca. Vacias es lo
           que apaga la promocion, asi que tienen que estar. */
        'VITALICA_PRECIOS_ANTES'          => ['num', $datos['preciosAntes']   ?? []],
        'VITALICA_PRECIOS_ANTES_VARIANTE' => ['num', $datos['precioVarAntes'] ?? []],
        'VITALICA_PROMO_PRODUCTOS'        => ['num', $datos['promoProductos'] ?? []],
    ];

    if (count((array)($datos['precios'] ?? [])) < 5) {
        datos_responder(['ok' => false, 'error' => 'Vinieron muy pocos precios. No se guarda.'], 400);
    }

    $salida = "/* GENERADO POR api/datos.php desde Apps Script — NO EDITAR A MANO */\r\n"
            . "/* Sincronizado desde Odoo el " . date('d/m/Y H:i') . ".\r\n"
            . "   Este archivo se reescribe entero cada vez que corre el sync.\r\n"
            . "   Los precios se cambian en Odoo, no acá. */\r\n";

    foreach ($bloques as $nombre => [$clase, $lista]) {
        $lineas = [];
        foreach ((array)$lista as $k => $v) {
            /* LA CLAVE: solo lo que puede ser una clave de verdad.
               Un id de producto es a-z, 0-9 y guiones; un código de barras son
               dígitos. Cualquier otra cosa —comillas, llaves, un <script>— se
               descarta acá y no llega al archivo. */
            $clave = (string)$k;
            if (!preg_match('/^[a-z0-9][a-z0-9\-]{0,63}$/i', $clave)) continue;

            if ($clase === 'bool') {
                $lineas[] = '  "' . $clave . '": ' . ($v ? 'true' : 'false');
            } else {
                if (!is_numeric($v)) continue;
                $n = (float)$v;
                if ($n < 0 || $n > 999999999) continue;
                $lineas[] = '  "' . $clave . '": ' . (string)(0 + $n);
            }
        }
        $salida .= 'window.' . $nombre . " = {\r\n" . implode(",\r\n", $lineas) . "\r\n};\r\n";
    }

    /* HASTA CUANDO CORRE LA PROMOCION  ·  25/11/2026
       -------------------------------------------------------------------
       No es una tabla sino un dato suelto, asi que va aparte del bucle de
       arriba. Lo usa la cuenta regresiva del banner.

       SE VALIDA CONTRA UN FORMATO EXACTO y no se escapa: lo que entra acá
       termina adentro de un archivo .js que ejecuta el navegador de cada
       visitante. Una fecha que no tenga exactamente la forma
       2026-12-01T02:59:59Z se descarta y queda la cadena vacia, que es lo
       mismo que decir "no hay promocion". Es la unica falla segura: sin
       fecha no hay cuenta regresiva, y nada mas. */
    $hasta = (string)($datos['promoHasta'] ?? '');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/', $hasta)) {
        $hasta = '';
    }
    $salida .= 'window.VITALICA_PROMO_HASTA = "' . $hasta . "\";\r\n";

    $destino = dirname(__DIR__) . '/assets/js/precios.js';
    if (!datos_guardar($destino, $salida)) {
        datos_responder(['ok' => false, 'error' => 'No se pudo escribir precios.js'], 500);
    }
    datos_responder(['ok' => true, 'bytes' => strlen($salida)]);
}

}

datos_responder(['ok' => false, 'error' => 'Tipo desconocido'], 400);
