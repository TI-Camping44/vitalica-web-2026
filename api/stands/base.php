<?php
/* ============================================================================
   VITALICA — api/stands/base.php  ·  LO QUE COMPARTEN LOS ENDPOINTS DE STANDS
   ----------------------------------------------------------------------------
   Configuración, conexión a la base, horario, lectura del stock y log.

   POR QUÉ NO SE REUSA api/db.php
   ------------------------------
   Los stands corren en paralelo a la web. api/db.php lee api/config.php, y
   si se usara, cualquier cambio en la base de la web cambiaría también la de
   los stands, y al revés. Acá todo va con su propia configuración
   (stands/config.php) y sus funciones llevan el prefijo  stands_  para que
   nunca choquen con las de la web aunque algún día se incluyan juntas.

   La forma es la misma que api/db.php a propósito: MySQL en el servidor,
   SQLite en la compu para probar, consultas preparadas de verdad.
   ============================================================================ */

declare(strict_types=1);

/** La configuración de stands/config.php, con valores por omisión. */
function stands_config(): array
{
    static $cfg = null;
    if ($cfg !== null) return $cfg;

    $leido = [];
    $ruta = __DIR__ . '/config.php';
    if (is_file($ruta)) {
        $r = require $ruta;
        if (is_array($r)) $leido = $r;
    }

    $cfg = $leido + [
        'db'           => [],
        'stock'        => [],
        'cache'        => [],
        'zona_horaria' => 'America/Asuncion',
    ];

    /* Sin sección 'db': SQLite en almacen/, que el htaccess de esta carpeta
       bloquea. En producción va MySQL. */
    if (!$cfg['db']) {
        $cfg['db'] = ['motor' => 'sqlite', 'archivo' => __DIR__ . '/almacen/stands.sqlite'];
    }
    $cfg['stock'] += ['archivo' => ''];
    /* El puente sincroniza cada 15 minutos. 'vigente' es a partir de cuándo
       se avisa que el dato viene atrasado, y 'respaldo' cuándo se deja de
       mostrar: 20 minutos tolera un sync salteado, 2 horas significa que el
       puente está caído y ya no sabemos qué hay en el estante. */
    $cfg['cache'] += ['vigente' => 1200, 'respaldo' => 7200];

    return $cfg;
}

/* ---------------------------------------------------------------------------
   Base de datos
   --------------------------------------------------------------------------- */

function stands_db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;

    $c = stands_config()['db'];

    if (($c['motor'] ?? 'mysql') === 'sqlite') {
        $archivo = (string)($c['archivo'] ?? '');
        if ($archivo === '') throw new RuntimeException('Falta la ruta del archivo SQLite.');
        $dir = dirname($archivo);
        if (!is_dir($dir)) @mkdir($dir, 0775, true);
        $pdo = new PDO('sqlite:' . $archivo, null, null, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $pdo->exec('PRAGMA foreign_keys = ON');
        $pdo->exec('PRAGMA journal_mode = WAL');
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $c['host'] ?? 'localhost',
        (int)($c['puerto'] ?? 3306),
        $c['base'] ?? ''
    );
    $pdo = new PDO($dsn, (string)($c['usuario'] ?? ''), (string)($c['clave'] ?? ''), [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
    return $pdo;
}

function stands_motor(): string
{
    return (string)(stands_config()['db']['motor'] ?? 'mysql');
}

function stands_consulta(string $sql, array $params = []): PDOStatement
{
    $st = stands_db()->prepare($sql);
    $st->execute($params);
    return $st;
}

function stands_fila(string $sql, array $params = []): ?array
{
    $f = stands_consulta($sql, $params)->fetch();
    return $f === false ? null : $f;
}

function stands_filas(string $sql, array $params = []): array
{
    return stands_consulta($sql, $params)->fetchAll();
}

/** Fecha para guardar: siempre UTC, como en api/db.php. */
function stands_ahora_utc(): string
{
    return gmdate('Y-m-d H:i:s');
}

/* ---------------------------------------------------------------------------
   Log
   ---------------------------------------------------------------------------
   "Si algo falla, que no falle en silencio." Todo error va acá y al log de
   PHP del servidor, que es el que cPanel muestra en "Errores". */

function stands_log(string $donde, string $mensaje): void
{
    $linea = gmdate('Y-m-d H:i:s') . " UTC  [$donde]  " . str_replace(["\r", "\n"], ' ', $mensaje);
    error_log('VITALICA STANDS ' . $linea);
    $dir = __DIR__ . '/almacen';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    @file_put_contents($dir . '/stands.log', $linea . "\n", FILE_APPEND | LOCK_EX);
}

/* ---------------------------------------------------------------------------
   Stand
   --------------------------------------------------------------------------- */

/** Normaliza lo que viene en el QR. Devuelve '' si no tiene forma de cupón. */
function stands_limpiar_cupon(string $c): string
{
    $c = strtoupper(trim($c));
    return preg_match('/^[A-Z0-9_-]{3,32}$/', $c) ? $c : '';
}

/** El stand ACTIVO con ese cupón, o null. Inexistente e inactivo dan lo mismo. */
function stands_buscar(string $cupon): ?array
{
    return stands_fila('SELECT * FROM stands WHERE cupon = ? AND activo = 1', [$cupon]);
}

/* ---------------------------------------------------------------------------
   Horario
   ---------------------------------------------------------------------------
   Un renglón de stands_horarios por franja: día (1 = lunes ... 7 = domingo,
   como la ISO), hora de abrir y de cerrar en 'HH:MM'. Un día con corte al
   mediodía son dos renglones. Un día sin renglones, el gym no abre.

   Si 'cierra' es menor o igual que 'abre', la franja pasa la medianoche:
   lunes 18:00 a 02:00 sigue abierta el martes a la 1.

   La hora se toma en la zona del gimnasio, NO en la del servidor: el
   hosting puede estar en cualquier lado. */

function stands_minutos(string $hhmm): int
{
    [$h, $m] = array_map('intval', explode(':', $hhmm) + [0, 0]);
    return $h * 60 + $m;
}

/**
 * ['abierto' => bool, 'hoy' => ['07:00–12:00', ...], 'semana' => [1 => [...], ...]]
 */
function stands_horario(int $standId, ?DateTimeImmutable $ahora = null): array
{
    $tz    = new DateTimeZone((string)stands_config()['zona_horaria']);
    $ahora = ($ahora ?? new DateTimeImmutable('now'))->setTimezone($tz);
    $dia   = (int)$ahora->format('N');
    $ayer  = $dia === 1 ? 7 : $dia - 1;
    $min   = (int)$ahora->format('G') * 60 + (int)$ahora->format('i');

    $filas = stands_filas(
        'SELECT dia, abre, cierra FROM stands_horarios WHERE stand_id = ? ORDER BY dia, abre',
        [$standId]
    );

    $semana  = array_fill(1, 7, []);
    $abierto = false;
    foreach ($filas as $f) {
        $d = (int)$f['dia'];
        $a = stands_minutos((string)$f['abre']);
        $c = stands_minutos((string)$f['cierra']);
        if ($d < 1 || $d > 7) continue;
        $semana[$d][] = substr((string)$f['abre'], 0, 5) . '–' . substr((string)$f['cierra'], 0, 5);

        $cruza = $c <= $a;
        if ($d === $dia && ($cruza ? $min >= $a : ($min >= $a && $min < $c))) $abierto = true;
        if ($d === $ayer && $cruza && $min < $c) $abierto = true;
    }

    return [
        'abierto'  => $abierto,
        'cargado'  => count($filas) > 0,
        'hoy'      => $semana[$dia],
        'semana'   => $semana,
    ];
}

/* ---------------------------------------------------------------------------
   Catálogo: el stock que sincroniza el puente
   ---------------------------------------------------------------------------
   ACÁ ESTABA n8n, Y SE FUE  ·  29/10/2026
   ---------------------------------------------------------------------------
   El diseño de octubre pedía el catálogo a un webhook de n8n en cada escaneo
   del QR. Ahora el stock lo sincroniza el puente de Apps Script cada quince
   minutos y lo deja en un archivo. stand.php lo lee de ahí.

   Por qué cambió, y no es por gusto:

     · Un escaneo ya no espera a nadie. Antes, la primera lectura después de
       que venciera la caché se iba a n8n y de ahí a Odoo: segundos con el
       cliente parado frente al estante mirando una pantalla en blanco.
     · Una pieza menos que puede estar caída. n8n era un servicio más que
       tenía que estar vivo en el momento exacto en que alguien escanea.
     · Es el mismo camino que el resto de la web. Precios, clientes y cupones
       ya viajan así: el puente lee Odoo y empuja a api/datos.php. No había
       motivo para que los stands tuvieran su propio mecanismo.

   LO QUE SE CONSERVA de aquel diseño: el normalizador de abajo, que sabe leer
   quants casi crudos de Odoo, y la idea de que una copia vieja es mejor que
   nada mientras se diga que es vieja.
   --------------------------------------------------------------------------- */

/** Dónde dejó el archivo api/datos.php. */
function stands_archivo_stock(): string
{
    $c = stands_config();
    $ruta = (string)($c['stock']['archivo'] ?? '');
    if ($ruta !== '') return $ruta;
    /* Por omisión, al lado de los pedidos de la web: la misma carpeta fuera
       de public_html donde datos.php deja los otros syncs. */
    return dirname(__DIR__) . '/almacen/datos-stock-stands.json';
}

/**
 * Lee el archivo del sync.
 * Devuelve ['almacenes' => [id => ['almacen'=>…, 'productos'=>[…]]], 'generado' => epoch]
 * Lanza excepción si no está o no se entiende: eso NO es "no hay stock".
 */
function stands_stock_sincronizado(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;

    $ruta = stands_archivo_stock();
    $txt  = @file_get_contents($ruta);
    if ($txt === false || $txt === '') {
        throw new RuntimeException('No se pudo leer el stock sincronizado: ' . $ruta);
    }

    $d = json_decode($txt, true);
    if (!is_array($d) || !isset($d['almacenes']) || !is_array($d['almacenes'])) {
        throw new RuntimeException('El archivo de stock no tiene la forma esperada.');
    }

    $gen = isset($d['generado']) ? strtotime((string)$d['generado']) : false;
    $cache = ['almacenes' => $d['almacenes'], 'generado' => $gen ?: 0];
    return $cache;
}

/**
 * El catálogo del stand.
 * Devuelve ['productos' => [...], 'actualizado' => 'Y-m-d H:i:s', 'desactualizado' => bool]
 *
 * LAS TRES RESPUESTAS QUE NO SON LA MISMA, que es de lo que se trata todo esto:
 *
 *   el almacén está en el archivo, con productos  → el catálogo
 *   el almacén está, y viene vacío                → [] y es verdad: lo sabemos
 *   el almacén NO está                            → excepción, no sabemos
 *
 * El tercero NO puede contestarse con una lista vacía. El cliente leería "no
 * hay nada" parado frente a un estante lleno, y se iría.
 */
function stands_catalogo(array $stand): array
{
    $c   = stands_config()['cache'];
    $aid = (int)$stand['almacen_id'];

    $stock = stands_stock_sincronizado();           // tira si no se puede leer

    if (!array_key_exists((string)$aid, $stock['almacenes'])
        && !array_key_exists($aid, $stock['almacenes'])) {
        throw new RuntimeException("El almacén $aid no está en el stock sincronizado.");
    }
    $fila = $stock['almacenes'][(string)$aid] ?? $stock['almacenes'][$aid];

    $edad = $stock['generado'] > 0 ? time() - $stock['generado'] : PHP_INT_MAX;

    /* Más viejo que el respaldo: el puente dejó de sincronizar hace rato y no
       sabemos qué hay. Mismo criterio que antes con n8n. */
    if ($edad > (int)$c['respaldo']) {
        throw new RuntimeException('El stock sincronizado tiene ' . $edad . ' segundos.');
    }

    return [
        'productos'      => stands_normalizar_catalogo((array)($fila['productos'] ?? [])),
        'actualizado'    => $stock['generado'] > 0 ? gmdate('Y-m-d H:i:s', $stock['generado']) : '',
        'desactualizado' => $edad > (int)$c['vigente'],
    ];
}

/**
 * Lleva el stock sincronizado a la forma que ve el cliente:
 *   producto_id, producto, presentacion, precio (Gs, IVA incluido), disponible
 *
 * Acepta los nombres cortos del archivo del sync (id, n, b, p, d), los
 * castellanos y los de Odoo (product_id, quantity, reserved_quantity...).
 * Si llegan varias filas del mismo producto (una por lote), se suman.
 * Solo quedan los que tienen disponible mayor a cero.
 */
function stands_normalizar_catalogo(array $lista): array
{
    $pick = function (array $f, array $claves) {
        foreach ($claves as $k) if (array_key_exists($k, $f) && $f[$k] !== null && $f[$k] !== false) return $f[$k];
        return null;
    };

    $por = [];
    foreach ($lista as $f) {
        if (!is_array($f)) continue;

        $id     = $pick($f, ['producto_id', 'product_id', 'id']);
        $nombre = $pick($f, ['producto', 'nombre', 'product_name', 'name', 'n']);
        // Many2one de Odoo: [id, "nombre"]
        if (is_array($id)) { $nombre = $nombre ?? ($id[1] ?? null); $id = $id[0] ?? null; }
        $id = (int)$id;

        $precio = $pick($f, ['precio', 'precio_unitario', 'price', 'list_price', 'p']);
        $disp   = $pick($f, ['disponible', 'available', 'disponible_qty', 'd']);
        if ($disp === null) {
            $cant = $pick($f, ['cantidad', 'quantity']);
            $res  = $pick($f, ['reservado', 'reserved_quantity']) ?? 0;
            $disp = $cant === null ? null : (float)$cant - (float)$res;
        }

        if ($id <= 0 || $nombre === null || !is_numeric($precio) || (float)$precio <= 0 || !is_numeric($disp)) {
            stands_log('catalogo', 'fila descartada: ' . substr((string)json_encode($f), 0, 300));
            continue;
        }

        if (!isset($por[$id])) {
            $por[$id] = [
                'producto_id'  => $id,
                'producto'     => trim((string)$nombre),
                'presentacion' => trim((string)($pick($f, ['presentacion', 'variante', 'presentation']) ?? '')),
                /* El codigo de barras viaja hasta el navegador porque es la
                   llave con la que stand.html cruza contra el catalogo de la
                   web y saca la foto y el nombre lindo. No es un dato
                   sensible: esta impreso en el frente del envase. */
                'barcode'      => preg_replace('/\D/', '', (string)($pick($f, ['barcode', 'b', 'codigo']) ?? '')),
                'precio'       => (int)round((float)$precio),
                'disponible'   => 0.0,
            ];
        }
        $por[$id]['disponible'] += (float)$disp;
    }

    $salida = [];
    foreach ($por as $p) {
        $p['disponible'] = (int)floor($p['disponible'] + 1e-9);
        if ($p['disponible'] > 0) $salida[] = $p;
    }
    usort($salida, fn($a, $b) => strcmp($a['producto'] . $a['presentacion'], $b['producto'] . $b['presentacion']));
    return $salida;
}
