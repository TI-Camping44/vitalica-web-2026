<?php
/* ============================================================================
   VITALICA — api/stock-stands.php  ·  CUÁNTO HAY EN CADA GIMNASIO
   ----------------------------------------------------------------------------
   Toda la cuenta del stock por gimnasio vive acá: la lee el checkout para
   avisarle al cliente y la vuelve a hacer api/pedido.php antes de aceptar el
   pedido. Separado del endpoint por el mismo motivo que los cupones: dos
   copias de la misma cuenta es la forma segura de que un día el cliente vea
   una cosa y el pedido quede con otra.

   DE DÓNDE SALE EL NÚMERO
   -----------------------
   La web no llega a Odoo —SATI bloquea la salida, ver api/datos.php— así que
   acá no hay consulta en vivo. Lo que hay son dos cosas que se suman:

     1. datos-stock-stands.json, que publica el puente. Es
        "cantidad menos reservada" por almacén, o sea lo que de verdad está
        libre en la percha de ese gimnasio. Se regenera cada quince minutos y,
        desde el 28/11, también en cuanto el puente crea un pedido de gimnasio.

     2. apartados.json, que escribimos nosotros. Cuando se acepta un pedido de
        retiro en el gimnasio, sus unidades quedan apartadas hasta que la
        reserva aparezca en Odoo y vuelva en el archivo de arriba.

   SIN EL PUNTO 2 ESTO NO SIRVE DE NADA, y esa es la lección del 27/11: el
   pedido VIT-261127-9761 se llevó las 2 unidades de Flex Xplode Grapefruit de
   CG Performance y cuatro minutos después entró VIT-261127-1237 pidiendo lo
   mismo. Cuatro minutos entran enteros dentro de una ventana de quince: sin
   apartado, el segundo pedido mira el archivo, ve 2, y pasa igual.

   LA REGLA CUANDO NO SABEMOS
   --------------------------
   Si el archivo no existe, está viejo o no se sabe de qué almacén es ese
   gimnasio, NO SE BLOQUEA NADA. El pedido entra y queda marcado para que
   alguien lo mire. Perder una venta por no poder leer un archivo sería peor
   que el problema que esto arregla.
   ============================================================================ */

declare(strict_types=1);

/* Más viejo que esto, el archivo no se usa para decidir. Una hora es mucho más
   que los quince minutos del sync: si se pasa de una hora, el puente no está
   corriendo y lo que diga el archivo ya no describe ninguna percha. */
const STOCK_GIM_VENCE_ARCHIVO = 3600;

/* Cuánto puede durar un apartado sin confirmarse en Odoo. Dos horas es el
   techo para el caso feo: alguien llega al formulario de la tarjeta, no paga y
   se va. Hasta que venza, esas unidades figuran tomadas.

   Se eligió errar para este lado a propósito. Un apartado de más muestra menos
   stock del que hay y, como mucho, manda a un cliente a elegir otro sabor. Un
   apartado de menos vende dos veces la misma unidad, que es exactamente lo que
   pasó el 27/11. */
const STOCK_GIM_VENCE_APARTADO = 7200;

function stock_gim_carpeta(): string
{
    static $c = null;
    if ($c !== null) return $c;
    $cfg = @include __DIR__ . '/config.php';
    $c = (is_array($cfg) && !empty($cfg['carpeta_pedidos']))
        ? (string)$cfg['carpeta_pedidos']
        : (__DIR__ . '/almacen');
    return $c;
}

/**
 * El archivo que publica el puente, ya decodificado, o null si no se puede
 * usar. 'viejo' se devuelve aparte porque no es lo mismo que no tenerlo: con
 * un archivo viejo se puede seguir mostrando el stand, pero no se puede
 * rechazar un pedido.
 */
/* El archivo se lee UNA vez por pedido HTTP: dentro de la misma llamada no
   puede cambiar, y api/pedido.php lo consulta varias veces. Un proceso largo
   —una prueba, una tarea de consola— sí necesita volver a leerlo, y para eso
   está stock_gim_olvidar(). */
function stock_gim_olvidar(): void
{
    stock_gim_publicado(true);
}

function stock_gim_publicado(bool $olvidar = false): ?array
{
    static $cache = null;
    if ($olvidar) { $cache = null; return null; }
    if ($cache !== null) return $cache ?: null;

    $ruta = stock_gim_carpeta() . '/datos-stock-stands.json';
    if (!is_file($ruta)) { $cache = false; return null; }

    $d = json_decode((string)@file_get_contents($ruta), true);
    if (!is_array($d) || !isset($d['almacenes']) || !is_array($d['almacenes'])) {
        $cache = false; return null;
    }

    $edad = time() - (int)@filemtime($ruta);
    $d['edad']  = max(0, $edad);
    $d['viejo'] = $edad > STOCK_GIM_VENCE_ARCHIVO;

    $cache = $d;
    return $d;
}

/**
 * De qué almacén despacha un gimnasio, por su nombre. 0 = no se sabe.
 *
 * El nombre es la llave porque es lo único que tiene el pedido: lo resuelve
 * api/pedido.php desde el cupón o desde la cuenta, y el puente lo publica
 * junto al stock leyendo x_studio_almacen_del_gimnasio del programa de Odoo.
 * No hay ninguna lista que mantener a mano de este lado.
 */
function stock_gim_almacen_de(string $gimnasio): int
{
    $g = mb_strtolower(trim($gimnasio));
    if ($g === '') return 0;

    $d = stock_gim_publicado();
    if (!$d) return 0;

    foreach ($d['almacenes'] as $aid => $a) {
        foreach ((array)($a['gimnasios'] ?? []) as $n) {
            if (mb_strtolower(trim((string)$n)) === $g) return (int)$aid;
        }
    }
    return 0;
}

/** Lo que hay en ese almacén según el archivo: código de barras => unidades. */
function stock_gim_libre_publicado(int $aid): array
{
    $d = stock_gim_publicado();
    if (!$d || !isset($d['almacenes'][$aid])) return [];

    $libre = [];
    foreach ((array)($d['almacenes'][$aid]['productos'] ?? []) as $p) {
        $b = (string)($p['b'] ?? '');
        if ($b === '') continue;              // sin código no se puede cruzar
        $libre[$b] = (int)($p['d'] ?? 0);
    }
    return $libre;
}

/* --------------------------------------------------------------------------
   LOS APARTADOS
   --------------------------------------------------------------------------
   Un apartado se suelta cuando la reserva ya está en Odoo Y el archivo de
   stock se volvió a generar después de eso: recién ahí el descuento viene de
   Odoo y seguir restándolo acá sería contarlo dos veces.

   'odoo' lo escribe api/cola.php cuando el puente avisa que el pedido entró.
   Mientras valga 0, el apartado sigue vivo hasta el techo de dos horas.
   -------------------------------------------------------------------------- */

function stock_gim_ruta_apartados(): string
{
    return stock_gim_carpeta() . '/apartados.json';
}

/** Saca los vencidos y los que ya están reflejados en el archivo del puente. */
function stock_gim_limpiar(array $ap, ?int $generado): array
{
    $ahora = time();
    $vivos = [];

    foreach ($ap as $numero => $e) {
        if (!is_array($e)) continue;
        $ts   = (int)($e['ts'] ?? 0);
        $odoo = (int)($e['odoo'] ?? 0);

        if ($ts <= 0 || $ahora - $ts > STOCK_GIM_VENCE_APARTADO) continue;
        /* Un margen de 30 s: el archivo puede haberse empezado a generar un
           instante antes de que Odoo terminara de reservar. */
        if ($odoo > 0 && $generado !== null && $generado > $odoo + 30) continue;

        $vivos[$numero] = $e;
    }
    return $vivos;
}

/** Lo apartado y todavía vigente en un almacén: código de barras => unidades. */
function stock_gim_apartado_en(int $aid, array $ap): array
{
    $tomado = [];
    foreach ($ap as $e) {
        if ((int)($e['aid'] ?? 0) !== $aid) continue;
        foreach ((array)($e['items'] ?? []) as $b => $c) {
            $b = (string)$b;
            $tomado[$b] = ($tomado[$b] ?? 0) + (int)$c;
        }
    }
    return $tomado;
}

/**
 * Lo que de verdad se le puede prometer a un cliente en ese gimnasio:
 * lo publicado menos lo apartado, nunca por debajo de cero.
 *
 * Es de solo lectura y sin candado: la usa el checkout para avisar. La que
 * decide es stock_gim_tomar().
 */
function stock_gim_disponible(int $aid): array
{
    if ($aid <= 0) return [];

    $d   = stock_gim_publicado();
    $gen = $d ? (int)@filemtime(stock_gim_carpeta() . '/datos-stock-stands.json') : null;

    $ap  = json_decode((string)@file_get_contents(stock_gim_ruta_apartados()), true);
    $ap  = stock_gim_limpiar(is_array($ap) ? $ap : [], $gen);

    $libre  = stock_gim_libre_publicado($aid);
    $tomado = stock_gim_apartado_en($aid, $ap);

    foreach ($tomado as $b => $c) {
        $libre[$b] = max(0, (int)($libre[$b] ?? 0) - (int)$c);
    }
    return $libre;
}

/**
 * Qué falta, comparando un carrito contra un disponible ya calculado.
 *
 * $items: [ ['codigo' => <barras>, 'nombre' => ..., 'cantidad' => n], ... ]
 * Devuelve una fila por producto que no alcance.
 *
 * El mismo producto puede venir en dos renglones y se suma antes de comparar:
 * si se mirara renglón por renglón, dos renglones de 1 contra 1 disponible
 * darían los dos por buenos.
 */
function stock_gim_faltantes(array $items, array $disponible): array
{
    $pide = [];
    $nom  = [];
    foreach ($items as $it) {
        $b = trim((string)($it['codigo'] ?? ''));
        $c = (int)($it['cantidad'] ?? 0);
        if ($b === '' || $c < 1) continue;
        $pide[$b] = ($pide[$b] ?? 0) + $c;
        if (!isset($nom[$b])) $nom[$b] = trim((string)($it['nombre'] ?? ''));
    }

    $faltan = [];
    foreach ($pide as $b => $c) {
        /* Un producto que no está en la lista del almacén es un producto que
           ese gimnasio no tiene: el puente solo publica lo que tiene stock. */
        $hay = (int)($disponible[$b] ?? 0);
        if ($hay >= $c) continue;
        /* (string) A PROPOSITO. PHP convierte a entero toda clave de array que
           parezca un número, y un código de barras lo parece: sin esto el JSON
           sale con "codigo":5901330063985 en vez de "5901330063985", y del
           otro lado la comparación con el código del carrito —que sí es
           texto— no coincide nunca y no se ofrece ningún otro sabor. */
        $faltan[] = ['codigo' => (string)$b, 'nombre' => $nom[$b] ?? '',
                     'pedidas' => $c, 'libres' => $hay];
    }
    return $faltan;
}

/**
 * LA QUE DECIDE: revisa y aparta en una sola operación, con el archivo
 * trabado.
 *
 * Que sean dos pasos sueltos —mirar y después apartar— es justo el agujero
 * que estamos tapando: dos pedidos a la vez mirarían los dos el mismo número
 * y pasarían los dos.
 *
 * Aparta lo que SÍ hay —el mínimo entre lo pedido y lo libre— y no solo lo
 * completo: si el cliente eligió esperar la reposición, las unidades que sí
 * están tienen que quedar guardadas para él.
 *
 * $aceptaFaltante dice qué hacer cuando no alcanza. En false no se aparta
 * nada y el pedido se va a rechazar, así que apartar sería dejar tomada
 * mercadería de un pedido que no existe. En true el cliente ya eligió
 * esperar y lo que hay es suyo.
 *
 * Devuelve ['sabe' => bool, 'viejo' => bool, 'faltan' => [...]].
 * 'sabe' en false significa "no se pudo verificar": el pedido sigue.
 */
function stock_gim_tomar(string $gimnasio, array $items, string $numero,
                         bool $aceptaFaltante = true): array
{
    $aid = stock_gim_almacen_de($gimnasio);
    $d   = stock_gim_publicado();

    if ($aid <= 0 || !$d) {
        return ['sabe' => false, 'viejo' => false, 'faltan' => [], 'almacen' => $aid];
    }
    if (!empty($d['viejo'])) {
        return ['sabe' => false, 'viejo' => true, 'faltan' => [], 'almacen' => $aid];
    }

    $ruta = stock_gim_ruta_apartados();
    $fh   = @fopen($ruta, 'c+');
    if (!$fh) {
        /* Sin poder escribir el apartado no se puede garantizar nada, y
           rechazar por eso sería perder la venta por un permiso de archivo. */
        return ['sabe' => false, 'viejo' => false, 'faltan' => [], 'almacen' => $aid];
    }

    try {
        @flock($fh, LOCK_EX);

        $txt = (string)stream_get_contents($fh);
        $ap  = json_decode($txt, true);
        $gen = (int)@filemtime(stock_gim_carpeta() . '/datos-stock-stands.json');
        $ap  = stock_gim_limpiar(is_array($ap) ? $ap : [], $gen);

        /* Si este número ya tenía un apartado —un reintento del mismo pedido—
           se descarta antes de contar, para no competir contra sí mismo. */
        unset($ap[$numero]);

        $libre  = stock_gim_libre_publicado($aid);
        foreach (stock_gim_apartado_en($aid, $ap) as $b => $c) {
            $libre[$b] = max(0, (int)($libre[$b] ?? 0) - (int)$c);
        }

        $faltan = stock_gim_faltantes($items, $libre);

        $tomar = [];
        if (!$faltan || $aceptaFaltante) {
            foreach ($items as $it) {
                $b = trim((string)($it['codigo'] ?? ''));
                $c = (int)($it['cantidad'] ?? 0);
                if ($b === '' || $c < 1) continue;
                $puede = min($c, (int)($libre[$b] ?? 0) - (int)($tomar[$b] ?? 0));
                if ($puede > 0) $tomar[$b] = ($tomar[$b] ?? 0) + $puede;
            }
        }

        if ($tomar) {
            $ap[$numero] = ['aid' => $aid, 'ts' => time(), 'odoo' => 0, 'items' => $tomar];
        }

        @ftruncate($fh, 0);
        @rewind($fh);
        @fwrite($fh, json_encode($ap, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        @fflush($fh);
    } finally {
        @flock($fh, LOCK_UN);
        @fclose($fh);
    }

    return ['sabe' => true, 'viejo' => false, 'faltan' => $faltan, 'almacen' => $aid];
}

/**
 * El pedido ya está en Odoo: se anota cuándo, y el apartado se suelta solo en
 * cuanto el puente publique un stock generado después de este momento. Lo
 * llama api/cola.php al recibir el 'hecho'.
 */
function stock_gim_confirmado(string $numero): void
{
    $ruta = stock_gim_ruta_apartados();
    if (!is_file($ruta)) return;

    $fh = @fopen($ruta, 'c+');
    if (!$fh) return;

    try {
        @flock($fh, LOCK_EX);
        $ap = json_decode((string)stream_get_contents($fh), true);
        if (!is_array($ap) || !isset($ap[$numero])) return;

        $ap[$numero]['odoo'] = time();

        @ftruncate($fh, 0);
        @rewind($fh);
        @fwrite($fh, json_encode($ap, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        @fflush($fh);
    } finally {
        @flock($fh, LOCK_UN);
        @fclose($fh);
    }
}

/** Suelta el apartado de un pedido que no va a existir (pago abandonado). */
function stock_gim_soltar(string $numero): void
{
    $ruta = stock_gim_ruta_apartados();
    if (!is_file($ruta)) return;

    $fh = @fopen($ruta, 'c+');
    if (!$fh) return;

    try {
        @flock($fh, LOCK_EX);
        $ap = json_decode((string)stream_get_contents($fh), true);
        if (!is_array($ap) || !isset($ap[$numero])) return;

        unset($ap[$numero]);

        @ftruncate($fh, 0);
        @rewind($fh);
        @fwrite($fh, json_encode($ap, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        @fflush($fh);
    } finally {
        @flock($fh, LOCK_UN);
        @fclose($fh);
    }
}
