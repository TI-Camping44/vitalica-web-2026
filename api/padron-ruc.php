<?php
/* ============================================================================
   VITALICA — api/padron-ruc.php  ·  BUSCAR UN RUC EN EL PADRÓN DE LA DNIT
   ----------------------------------------------------------------------------
   Lo usa api/ruc.php cuando el RUC no es cliente. Devuelve razón social y
   dígito verificador, o null.

   No imprime nada: incluirlo no hace nada hasta que se lo llama.

   LOS DOS ARCHIVOS, Y POR QUÉ NO ES UN JSON
   -----------------------------------------
   El padrón son 896 mil renglones, 34 MB. Un json_decode de eso tarda
   segundos y se come cientos de megas de memoria en CADA consulta: un
   formulario no puede pagar eso.

   Así que se guarda como texto ordenado y se busca sin cargarlo:

       padron-ruc.txt   00080142159|4|VITALICA E.A.S      (ordenado por RUC)
       padron-ruc.idx   la posición de cada 256º renglón  (14 KB)

   Buscar es: leer el índice (14 KB, entra en memoria), buscar ahí el bloque
   donde puede estar, saltar a esa posición del archivo grande y leer como
   mucho 256 renglones. Medido sobre el padrón entero: 0,2 ms por consulta,
   3.000 búsquedas al azar sin un solo fallo.

   EL RELLENO CON CEROS NO ES ADORNO
   ---------------------------------
   El RUC se guarda rellenado a 8 dígitos —00003628— para que el orden
   alfabético sea el orden numérico. Sin eso "1000000" iría antes que "3628"
   y la búsqueda binaria, que compara de a bytes, se perdería.

   Los dos archivos los arma herramientas/armar-padron-ruc.php y van FUERA de
   public_html, en la carpeta de datos. No son secretos —es un listado público
   de la DNIT— pero son 34 MB que nadie necesita descargarse de una sentada.
   ============================================================================ */

declare(strict_types=1);

/* Tiene que ser el mismo número con el que se armó el índice. Si se cambia
   acá y no allá, la búsqueda mira el bloque equivocado. */
const PADRON_CADA = 256;

/* LOS SEPARADORES QUE SE LE CUELAN AL NOMBRE  ·  30/10/2026
   ---------------------------------------------------------------------------
   Salió en la primera prueba contra el sitio en vivo: el RUC 80099501 devolvía

       ROAL GROUP SOCIEDAD ANONIMA|

   El archivo de la DNIT trae unos pocos renglones con un campo vacío de más
   en el medio, y al volver a unir el nombre ese separador queda pegado. En
   todo el padrón activo son cinco:

       ||COMISION VECINAL Y DE FOMENTO …        separador al principio
       COORD. DEPARTAMENTAL DE MUJERES … |      al final
       ||ASOCIACION DE COOPERACION ESCOLAR …    al principio
       ROAL GROUP SOCIEDAD ANONIMA|             al final
       KASPROWICZ|, PATRYCJA JULIA              justo antes de la coma

   Ninguno es parte del nombre: ningún nombre empieza o termina con una barra,
   ni lleva una pegada a una coma. Esos tres casos se limpian.

   LO QUE NO SE TOCA: una barra en medio de una palabra --"M|LLER", que era
   una "Ü" que se rompió al exportar--. Ahí sí falta un carácter y no sabemos
   cuál: inventarlo sería peor que mostrarlo roto, y la persona lo corrige en
   el formulario. Esos están todos en RUC cancelados, así que ni aparecen. */
function padron_limpiar_nombre(string $n): string
{
    $n = preg_replace('/\|(?=\s*,)/', '', $n);   // "KASPROWICZ|, PATRYCJA"
    return trim(trim($n), '| ');                 // y los de los bordes
}

/**
 * Busca un RUC (sin dígito verificador) en el padrón.
 *
 * Devuelve ['ruc' => '80142159', 'dv' => '4', 'nombre' => 'VITALICA E.A.S']
 * o null si no está, si los archivos no existen todavía, o si el número no
 * tiene forma de RUC.
 */
function padron_buscar(string $carpeta, string $ruc): ?array
{
    $base = preg_replace('/\D/', '', $ruc);
    if ($base === '' || strlen($base) > 8) return null;

    $datos  = $carpeta . '/padron-ruc.txt';
    $indice = $carpeta . '/padron-ruc.idx';
    if (!is_readable($datos) || !is_readable($indice)) return null;

    $idx = @file_get_contents($indice);
    if ($idx === false || strlen($idx) < 4) return null;
    $bloques = intdiv(strlen($idx), 4);

    $f = @fopen($datos, 'rb');
    if (!$f) return null;

    $clave = str_pad($base, 8, '0', STR_PAD_LEFT);

    /* 1) En qué bloque de 256 renglones puede estar.
          Se busca el ÚLTIMO bloque cuyo primer renglón sea <= lo buscado: ese
          es el único que lo puede contener. */
    $lo = 0; $hi = $bloques - 1;
    while ($lo < $hi) {
        $m = intdiv($lo + $hi + 1, 2);
        fseek($f, (int)unpack('N', substr($idx, $m * 4, 4))[1]);
        $k = substr((string)fgets($f), 0, 8);
        if ($k <= $clave) $lo = $m; else $hi = $m - 1;
    }

    /* 2) Barrer ese bloque. Como está ordenado, en cuanto se pasa se corta:
          no hace falta leer los 256 si el RUC no está. */
    fseek($f, (int)unpack('N', substr($idx, $lo * 4, 4))[1]);
    for ($i = 0; $i <= PADRON_CADA; $i++) {
        $l = fgets($f);
        if ($l === false) break;
        $k = substr($l, 0, 8);
        if ($k === $clave) {
            fclose($f);
            $p = explode('|', rtrim($l, "\r\n"), 3);
            return [
                'ruc'    => (string)(int)$p[0],   // sin los ceros de adelante
                'dv'     => (string)($p[1] ?? ''),
                'nombre' => padron_limpiar_nombre((string)($p[2] ?? '')),
            ];
        }
        if ($k > $clave) break;
    }

    fclose($f);
    return null;
}

/** Cuándo se armó el padrón, para poder mostrarlo en el panel. '' si no hay. */
function padron_fecha(string $carpeta): string
{
    $d = $carpeta . '/padron-ruc.txt';
    return is_readable($d) ? date('d/m/Y', (int)filemtime($d)) : '';
}
