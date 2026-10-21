<?php
/* ============================================================================
   VITALICA — api/datos-fuente.php  ·  DE DÓNDE SALEN LOS DATOS DE ODOO
   ----------------------------------------------------------------------------
   Los datos que vienen de Odoo —fichas de clientes y precios mayoristas—
   pasaron por dos formas, y durante un tiempo van a convivir las dos:

     ANTES (hasta el 19/10/2026)
       Facundo corría herramientas/sync-*.php en su máquina, eso generaba
       api/datos-clientes.php y api/datos-mayorista.php, y él los subía.

     AHORA
       Apps Script lee de Odoo todos los días y se los manda a api/datos.php,
       que los guarda como JSON FUERA de public_html.

   Este archivo es el único lugar que sabe eso. Prueba primero el JSON nuevo y
   si no está, usa el .php viejo.

   POR QUÉ SE DEJA EL VIEJO ANDANDO
   --------------------------------
   Porque el cambio no es instantáneo: entre que se sube este código y que el
   disparador corre por primera vez pueden pasar horas. Si en el medio alguien
   escribe su RUC y el autocompletado no anda, eso se nota.

   Cuando el JSON lleve unos días escribiéndose solo, se pueden borrar los dos
   .php y esta función se queda con un solo camino.
   ============================================================================ */

declare(strict_types=1);

/**
 * Las fichas de clientes: ['rucs' => [...], 'ci' => [...]].
 * Devuelve [] si no hay ninguna de las dos fuentes.
 */
function fuente_clientes(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;

    $cache = fuente_leer('datos-clientes.json', 'datos-clientes.php');
    return $cache;
}

/**
 * Los precios mayoristas: ['filas' => [...]].
 */
function fuente_mayorista(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;

    $cache = fuente_leer('datos-mayorista.json', 'datos-mayorista.php');
    return $cache;
}

/**
 * El mecanismo, para los dos: JSON primero, .php después.
 *
 * Si el JSON existe pero está roto —un sync cortado a la mitad, un disco
 * lleno— se usa el .php viejo en vez de devolver nada. Datos de ayer son
 * mejores que ningún dato: lo que no puede pasar es que el formulario deje
 * de reconocer a un cliente porque un archivo quedó mal escrito anoche.
 */
function fuente_leer(string $json, string $php): array
{
    $cfgArchivo = __DIR__ . '/config.php';
    $cfg = is_readable($cfgArchivo) ? (require $cfgArchivo) : [];
    $carpeta = ($cfg['carpeta_pedidos'] ?? '') ?: (__DIR__ . '/almacen');

    $ruta = $carpeta . '/' . $json;
    if (is_readable($ruta)) {
        $d = json_decode((string)@file_get_contents($ruta), true);
        if (is_array($d) && $d) return $d;
    }

    /* El $php vacio es un caso real desde el 21/10/2026: los cupones de
       gimnasio nacieron con el sync y nunca tuvieron una version vieja que
       alguien subiera a mano. Sin esta guarda, __DIR__ . '/' es un DIRECTORIO,
       is_readable() dice que si, y el require revienta. */
    $viejo = $php !== '' ? (__DIR__ . '/' . $php) : '';
    if ($viejo !== '' && is_file($viejo) && is_readable($viejo)) {
        $d = require $viejo;
        if (is_array($d)) return $d;
    }

    return [];
}

/**
 * Los cupones de convenio con gimnasios, por código.
 *
 * Devuelve ['GTCMAR' => ['gimnasio' => 'GTC Mariscal', 'programa' => 17], …]
 * o un arreglo vacío si todavía no corrió el sync.
 *
 * No tiene respaldo en un .php viejo como los otros dos: esto nació con el
 * sync, nunca existió una versión que se subiera a mano.
 */
function fuente_cupones_gym(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;

    $d = fuente_leer('datos-cupones-gym.json', '');
    $cache = is_array($d['cupones'] ?? null) ? $d['cupones'] : [];
    return $cache;
}

/** Cuándo se actualizó por última vez, para mostrarlo en el panel. */
function fuente_fecha(array $datos): string
{
    $g = (string)($datos['generado'] ?? '');
    if ($g === '') return '';
    $t = strtotime($g);
    return $t ? date('d/m/Y H:i', $t) : '';
}
