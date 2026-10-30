<?php
/* ============================================================================
   VITALICA — herramientas/armar-padron-ruc.php  ·  EL PADRÓN DE LA DNIT
   ----------------------------------------------------------------------------
   Baja el listado público de RUC de la DNIT y lo deja en dos archivos chicos
   que api/ruc.php sabe leer:

       padron-ruc.txt   el padrón ordenado, ~34 MB
       padron-ruc.idx   un índice de posiciones, ~14 KB

   Corre en la máquina de Facundo, no en el servidor:

       php herramientas/armar-padron-ruc.php

   y después los dos archivos se suben a la carpeta de datos del hosting (la
   misma donde ya viven datos-clientes.json y los pedidos), FUERA de
   public_html.

   POR QUÉ ESTO EXISTE
   -------------------
   El autocompletado del checkout sale de una copia de los contactos de Odoo:
   8.555 RUC. Alcanza para quien ya es cliente y para nadie más, y la queja
   fue exactamente esa — "¿por qué si es un RUC que no está en Odoo no
   autocompleta?".

   La otra opción era el botón "Obtener nombre DNIT" de Odoo. Se investigó el
   30/10/2026 y se descartó: ese camino pide el certificado digital de firma
   electrónica desbloqueado con su contraseña (ValidationError "No se encontró
   ningún certificado activo en el sistema para su usuario"). Guardar la
   contraseña de la llave que firma las facturas ante la DNIT, para completar
   un campo de un formulario público, no se justifica. Además habría que pasar
   por el puente de Apps Script: entre 4 y 14 segundos por consulta.

   Con el padrón, la consulta es local y tarda 0,2 ms.

   LO QUE SE GUARDA Y LO QUE NO
   ----------------------------
   El archivo de la DNIT trae cinco campos:

       RUC | RAZÓN SOCIAL | DV | código antiguo | ESTADO |

   Se guardan tres: RUC, dígito verificador y razón social. El código antiguo
   es de un sistema que ya no se usa y nadie lo consulta.

   Y se guardan SOLO los ACTIVO. De los 2.020.504 del padrón, 896.332 lo
   están: el resto son cancelados, suspendidos y bloqueados. A un RUC cancelado
   no se le factura, así que completarle los datos a alguien sería ayudarlo a
   cargar mal una venta. Si no aparece, el formulario deja escribir a mano,
   igual que hoy.
   ============================================================================ */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit("Este script se corre por consola.\n");
}

/* El padrón entero no entra en la memoria por omisión. Son ~900 mil renglones
   en un arreglo para poder ordenarlos. */
ini_set('memory_limit', '1G');

const PAGINA = 'https://www.dnit.gov.py/web/portal-institucional/listado-de-ruc-con-sus-equivalencias';

/* Cada 256 renglones se anota una posición. Con 896 mil son 3.502 entradas de
   4 bytes: 14 KB, que entran en memoria sin pensarlo. Buscar es mirar el
   índice y barrer como mucho 256 renglones. */
const CADA = 256;

/* El nombre de la carpeta es largo a propósito. Estos dos archivos NO van a
   public_html: van a la carpeta de datos, la misma donde ya están
   datos-clientes.json y los pedidos. Una carpeta llamada "almacen" al lado de
   "api" y "assets" se arrastra al lugar equivocado sin que nadie lo note. */
$destino = $argv[1] ?? (__DIR__ . '/../_subir-a-produccion/_NO-va-a-public_html-sino-a-la-carpeta-de-datos');
$trabajo = sys_get_temp_dir() . '/padron-dnit-' . getmypid();

function paso(string $t): void { echo $t . "\n"; }

/* ---------------------------------------------------------------------------
   1) LOS ENLACES, QUE CAMBIAN EN CADA PUBLICACIÓN
   ---------------------------------------------------------------------------
   No se pueden escribir fijos acá. La DNIT publica cada archivo con un
   identificador y una marca de tiempo adentro de la dirección:

       /documents/20123/3759873/ruc0.zip/665588c3-…?t=1790859279224

   y los dos cambian cuando republica. Un enlace fijo anda hasta la próxima
   actualización y después devuelve un 404 que nadie mira. Así que se lee la
   página y se sacan de ahí.
   --------------------------------------------------------------------------- */
function enlaces(): array
{
    $html = @file_get_contents(PAGINA, false, stream_context_create([
        'http' => ['timeout' => 60, 'user_agent' => 'Mozilla/5.0 (compatible; vitalica-padron)'],
        'ssl'  => ['verify_peer' => true, 'verify_peer_name' => true],
    ]));
    if ($html === false || $html === '') {
        throw new RuntimeException('No se pudo leer la página de la DNIT: ' . PAGINA);
    }

    $enc = [];
    if (preg_match_all('#href="([^"]*?/ruc(\d)\.zip/[^"]*?)"#i', $html, $m, PREG_SET_ORDER)) {
        foreach ($m as $x) {
            $u = html_entity_decode($x[1], ENT_QUOTES, 'UTF-8');
            if (strpos($u, 'http') !== 0) $u = 'https://www.dnit.gov.py' . $u;
            $enc[(int)$x[2]] = $u;
        }
    }
    ksort($enc);
    return $enc;
}

/* ---------------------------------------------------------------------------
   2) LEER UN RENGLÓN — DE DERECHA A IZQUIERDA, Y NO AL REVÉS
   ---------------------------------------------------------------------------
   Lo natural sería explode('|') y tomar el campo 2 como nombre. Está mal, y
   el padrón tiene doce renglones que lo demuestran:

       238851|M|LLER, LUISA CLEMENTINA|0|MULU410800I|CANCELADO|
       80057447|ASOCIACION … ESCUELA BASICA N| 211 CARLOS ANTONIO LOPEZ|8|…

   Son una "Ü" que se rompió al exportar y un "N°" que quedó como "N|". El
   nombre tiene un separador adentro, así que partir a ciegas corre todos los
   campos: el DV queda con basura y el estado con el código viejo.

   Los tres campos de atrás —DV, código, estado— nunca llevan separadores. Así
   que se cuentan desde el final y lo que sobra en el medio es el nombre,
   vuelto a unir tal como vino.
   --------------------------------------------------------------------------- */
function leerRenglon(string $linea): ?array
{
    $p = explode('|', rtrim($linea, "\r\n"));
    /* El renglón termina en separador, así que el último campo es vacío:
       ruc, …nombre…, dv, codigo, estado, '' = 6 partes como mínimo. */
    if (count($p) < 6) return null;

    $vacio  = array_pop($p);           // el pedazo después del último separador
    $estado = array_pop($p);
    array_pop($p);                     // el código antiguo, que no se usa
    $dv     = array_pop($p);
    $ruc    = array_shift($p);
    $nombre = implode('|', $p);        // lo que quedó en el medio, unido otra vez

    if ($vacio !== '') return null;                         // forma inesperada

    /* HAY RUC QUE TERMINAN EN LETRA, Y SE DEJAN AFUERA A PROPÓSITO
       ------------------------------------------------------------------
       En el padrón hay 365 así: 2208730B, 1023860A. Son reales y algunos
       están activos.

       Quedan afuera porque el campo del formulario sólo acepta dígitos, así
       que nadie puede escribirlos. Y si se guardaran quitándoles la letra,
       "2208730B" quedaría como "2208730", que es OTRO contribuyente: alguien
       escribiría su RUC y le aparecería el nombre de un desconocido. Mejor
       que no autocomplete y lo escriba a mano.

       Se devuelven marcados en vez de como null para poder contarlos aparte
       de los renglones de verdad rotos. */
    if (preg_match('/^\d{1,7}[A-Z]$/i', $ruc)) return ['letra'];
    if (!preg_match('/^\d{1,8}$/', $ruc)) return null;
    if (!preg_match('/^\d$/', $dv)) return null;

    /* LOS SEPARADORES QUE SOBRAN  ·  30/10/2026
       ------------------------------------------------------------------
       Unos pocos renglones traen un campo VACÍO de más en el medio, y al
       volver a unir el nombre ese separador queda pegado. Salió en la
       primera prueba contra el sitio en vivo: el RUC 80099501 devolvía
       "ROAL GROUP SOCIEDAD ANONIMA|". En todo el padrón activo son cinco.

       Ningún nombre empieza ni termina con una barra, ni lleva una pegada
       a una coma, así que esos tres casos se limpian sin dudar.

       Una barra en MEDIO de una palabra no se toca: "M|LLER" era una "Ü"
       que se rompió al exportar, y no sabemos qué carácter era. Inventarlo
       es peor que mostrarlo roto.

       api/padron-ruc.php hace esta misma limpieza al leer, por si queda un
       archivo armado antes de este arreglo. */
    $nombre = preg_replace('/\|(?=\s*,)/', '', $nombre);
    $nombre = trim(trim($nombre), '| ');

    return [$ruc, $dv, $nombre, $estado];
}

/* ---------------------------------------------------------------------------
   3) ABRIR EL ZIP SIN DEPENDER DE UNA EXTENSIÓN
   ---------------------------------------------------------------------------
   La PHP de esta máquina no trae ZipArchive, y pedirle a alguien que recompile
   PHP para actualizar un padrón es pedirle que no lo actualice nunca.

   Un .zip con un solo archivo se abre a mano sin esfuerzo: se busca el
   directorio central al final, que dice dónde empieza la entrada y con qué
   método está comprimida, y después se infla con gzinflate(), que sí viene de
   fábrica. Se lee el directorio central y no el encabezado de adelante porque
   ese último puede traer los tamaños en cero cuando el zip se escribió en
   streaming.

   Si ZipArchive existe, se usa y listo: es más corto y está más probado.
   --------------------------------------------------------------------------- */
function zipLeerUnico(string $archivo): string
{
    if (class_exists('ZipArchive')) {
        $za = new ZipArchive();
        if ($za->open($archivo) !== true) throw new RuntimeException("No pude abrir $archivo");
        $datos = $za->getFromIndex(0);
        $za->close();
        if ($datos === false) throw new RuntimeException("No pude extraer de $archivo");
        return $datos;
    }

    $b = (string)file_get_contents($archivo);
    $n = strlen($b);

    /* El fin del directorio central: firma PK. Se busca desde atrás
       porque puede haber un comentario después. */
    $fin = -1;
    for ($i = $n - 22; $i >= 0 && $i > $n - 65558; $i--) {
        if (substr($b, $i, 4) === "PK") { $fin = $i; break; }
    }
    if ($fin < 0) throw new RuntimeException("$archivo no parece un zip");

    $e = unpack('vdisco/vdiscoCd/ventradasDisco/ventradas/Vtam/Vdesplaz', substr($b, $fin + 4, 16));
    if ((int)$e['entradas'] < 1) throw new RuntimeException("$archivo está vacío");

    /* Primera entrada del directorio central: firma PK */
    $c = (int)$e['desplaz'];
    if (substr($b, $c, 4) !== "PK") throw new RuntimeException("$archivo: directorio central ilegible");
    $d = unpack('vhecha/vnecesita/vbanderas/vmetodo/vhora/vfecha/Vcrc/Vcomp/Vsin/' .
                'vlargoNom/vlargoExtra/vlargoCom/vdiscoIni/vatrInt/VatrExt/Vdesplaz',
                substr($b, $c + 4, 42));

    $metodo = (int)$d['metodo'];
    $comp   = (int)$d['comp'];
    $off    = (int)$d['desplaz'];

    /* Encabezado local: firma PK. Los datos empiezan después del
       nombre y del campo extra, cuyos largos pueden NO coincidir con los del
       directorio central: por eso se releen acá. */
    if (substr($b, $off, 4) !== "PK") throw new RuntimeException("$archivo: encabezado local ilegible");
    $l = unpack('vnecesita/vbanderas/vmetodo/vhora/vfecha/Vcrc/Vcomp/Vsin/vlargoNom/vlargoExtra',
                substr($b, $off + 4, 26));
    $ini = $off + 30 + (int)$l['largoNom'] + (int)$l['largoExtra'];

    $crudo = substr($b, $ini, $comp);
    if ($metodo === 0) return $crudo;                 // guardado sin comprimir
    if ($metodo !== 8) throw new RuntimeException("$archivo usa un método de compresión que no manejo ($metodo)");

    $salida = @gzinflate($crudo);
    if ($salida === false) throw new RuntimeException("$archivo: no se pudo descomprimir");
    return $salida;
}

/* --------------------------------------------------------------------------- */

try {
    @mkdir($trabajo, 0777, true);
    @mkdir($destino, 0777, true);

    paso('Leyendo la página de la DNIT para sacar los enlaces…');
    $urls = enlaces();
    if (count($urls) < 10) {
        throw new RuntimeException('Esperaba 10 archivos y encontré ' . count($urls) .
            '. Puede que la DNIT haya cambiado la página: revisala antes de seguir.');
    }
    paso('  ' . count($urls) . ' archivos.');

    $filas    = [];
    $totales  = 0;
    $estados  = [];
    $rotos    = 0;
    $conLetra = 0;

    foreach ($urls as $n => $url) {
        $zip = $trabajo . "/ruc$n.zip";
        paso("Bajando ruc$n.zip…");
        $datos = @file_get_contents($url, false, stream_context_create([
            'http' => ['timeout' => 300, 'user_agent' => 'Mozilla/5.0 (compatible; vitalica-padron)'],
        ]));
        if ($datos === false || strlen($datos) < 100000) {
            throw new RuntimeException("ruc$n.zip vino vacío o cortado.");
        }
        file_put_contents($zip, $datos);

        $txt = $trabajo . "/ruc$n.txt";
        file_put_contents($txt, zipLeerUnico($zip));

        $f = fopen($txt, 'rb');
        while (($l = fgets($f)) !== false) {
            if (trim($l) === '') continue;
            $totales++;
            $r = leerRenglon($l);
            if ($r === null) { $rotos++; continue; }
            if ($r === ['letra']) { $conLetra++; continue; }
            [$ruc, $dv, $nombre, $estado] = $r;
            $estados[$estado] = ($estados[$estado] ?? 0) + 1;
            if ($estado !== 'ACTIVO') continue;
            /* Rellenado a 8 para que el orden de texto sea el orden numérico:
               así la búsqueda binaria compara de a bytes y no tiene que
               interpretar números. */
            $filas[] = sprintf('%08d|%s|%s', (int)$ruc, $dv, $nombre);
        }
        fclose($f);
        @unlink($txt);
        @unlink($zip);
        paso('  acumulados ' . number_format(count($filas), 0, ',', '.') . ' activos');
    }

    paso('Ordenando…');
    /* strcmp y no sort() a secas: sort() compara según la configuración
       regional, y con tildes y Ñ eso NO es el orden de bytes. La búsqueda
       binaria compara bytes, así que si el archivo se ordena de otra forma,
       encuentra unos sí y otros no —pasó en las pruebas: perdía 717 de 2000—. */
    usort($filas, 'strcmp');

    paso('Escribiendo…');
    $rutaTxt = $destino . '/padron-ruc.txt';
    $rutaIdx = $destino . '/padron-ruc.idx';

    $ft = fopen($rutaTxt, 'wb');
    $fi = fopen($rutaIdx, 'wb');
    $pos = 0;
    foreach ($filas as $i => $linea) {
        if ($i % CADA === 0) fwrite($fi, pack('N', $pos));
        $renglon = $linea . "\n";
        fwrite($ft, $renglon);
        $pos += strlen($renglon);
    }
    fclose($ft);
    fclose($fi);

    @rmdir($trabajo);

    paso('');
    paso('LISTO');
    paso('  renglones leídos      ' . number_format($totales, 0, ',', '.'));
    paso('  activos guardados     ' . number_format(count($filas), 0, ',', '.'));
    paso('  RUC terminados en letra ' . $conLetra . '  (no se pueden escribir en el formulario)');
    paso('  renglones ilegibles   ' . $rotos . '  (si este numero crece, cambio el formato de la DNIT)');
    paso('');
    foreach ($estados as $e => $c) paso('    ' . str_pad($e, 24) . number_format($c, 0, ',', '.'));
    paso('');
    paso('  ' . $rutaTxt . '  ' . round(filesize($rutaTxt) / 1048576, 1) . ' MB');
    paso('  ' . $rutaIdx . '  ' . round(filesize($rutaIdx) / 1024, 1) . ' KB');
    paso('');
    paso('Subir los dos a la carpeta de datos del hosting (la de datos-clientes.json).');

} catch (Throwable $e) {
    fwrite(STDERR, "\nFALLÓ: " . $e->getMessage() . "\n");
    exit(1);
}
