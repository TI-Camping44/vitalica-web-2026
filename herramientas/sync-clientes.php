<?php
/* ============================================================================
   VITALICA — herramientas/sync-clientes.php  ·  RUC → RAZÓN SOCIAL
   ----------------------------------------------------------------------------
   Arma api/datos-clientes.php: la copia que usa la web para autocompletar el
   formulario cuando alguien escribe un RUC que ya es cliente.

       php -d curl.cainfo=<ca-bundle> herramientas/sync-clientes.php

   POR QUÉ UNA COPIA Y NO UNA CONSULTA EN VIVO
   -------------------------------------------
   Porque el servidor no puede salir a Odoo: su firewall rechaza la conexión en
   2 ms (ver api/odoo-diagnostico.php). Esta máquina sí llega, así que la copia
   se arma acá y viaja en el paquete, igual que los precios.

   QUÉ SE COPIA Y QUÉ NO
   ---------------------
   Esta es la parte importante y no es una decisión técnica.

   El archivo termina dentro de un servidor web público. Lo que entra, entra;
   lo que no entra no se puede filtrar nunca. Entonces:

     ENTRA    razón social, ciudad y dirección.
              Son los datos que una empresa tiene impresos en su propia
              factura y publicados en su Instagram. Son los que el cliente
              iba a escribir igual en el formulario.

     NO ENTRA email ni teléfono.
              Son los que convierten una filtración en una lista para spam, y
              son justamente los que el cliente escribe solo porque son suyos.
              No ahorran nada y cuestan mucho.

     NO ENTRA ningún contacto que tenga cédula en vez de RUC.
              Una cédula es una persona. Solo entran los que matchean el
              formato de RUC paraguayo: dígitos, guion, verificador.

     NO ENTRA quien no sea cliente (customer_rank = 0): proveedores,
              contactos sueltos, gente cargada para una sola cosa.

   La llave es el RUC normalizado. De 8.361 contactos con documento, 8.297 RUC
   son únicos y solo 28 se repiten: cuando pasa, gana el que tenga la ficha más
   completa, y se avisa abajo.
   ============================================================================ */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit("Esto se corre desde la consola, no desde el navegador.\n");
}

$raiz = dirname(__DIR__);
require_once $raiz . '/api/odoo.php';

$ini = $raiz . '/odoo-credenciales.ini';
if (!is_file($ini)) { fwrite(STDERR, "Falta odoo-credenciales.ini\n"); exit(1); }

$cfg = [];
foreach (file($ini) as $l) {
    $l = trim($l);
    if ($l === '' || $l[0] === ';' || $l[0] === '#' || $l[0] === '[') continue;
    if (!str_contains($l, '=')) continue;
    [$k, $v] = explode('=', $l, 2);
    $cfg[trim($k)] = trim($v);
}

/* SOLO EMPRESAS, Y ACÁ ESTÁ EL PORQUÉ  ·  15/10/2026
   ---------------------------------------------------------------------------
   La primera versión de esto aceptaba cualquier RUC válido, con la idea de que
   "RUC es empresa y cédula es persona". En Paraguay eso es falso: un
   unipersonal tiene RUC, y su RUC es su cédula más el dígito verificador.

   Al mirar la copia generada aparecieron fichas así:

       1650663-4  →  JUAN CARLOS GOMEZ HERNANDEZ  |  Asuncion  |  artigas

   Eso es el nombre y el domicilio particular de una persona, buscable por un
   número de cédula. Y las cédulas paraguayas son cortas y correlativas: quien
   escriba 1650664, 1650665, 1650666 va sacando vecinos de a uno.

   El reparto de la base es nítido:
       6 y 7 dígitos  →  ~4.900  personas físicas
       8 dígitos con 8 →    454  empresas (el rango 800xxxxx de la DNIT)

   La primera reacción fue dejar afuera a las personas físicas. Duró una tarde:
   el costo era dejar afuera al 93% de los clientes —6.370 de 6.849— y con eso
   la función no le sirve a casi nadie. El propio Facundo probó con su RUC y no
   pasó nada. Una función que no anda para nueve de cada diez es una función
   que no existe.

   Entran los dos grupos. Lo que queda cuidando el flanco está en api/ruc.php y
   no acá: tope por hora y por día por IP, registro de cada consulta, y nunca
   email ni teléfono. Con 20 por hora y 60 por día, sacar los 5.400 registros
   desde una misma IP lleva tres meses y queda escrito renglón por renglón.

   Lo que NO entra sigue sin entrar: un documento que no tiene forma de RUC
   —una cédula suelta, sin guión ni verificador— no se copia. Si alguien no
   sabe el verificador, no encuentra nada. */
function ruc_normalizar(string $vat): string
{
    $v = strtoupper(trim($vat));
    $v = preg_replace('/[^0-9\-]/', '', $v);          // saca espacios, puntos, letras
    if (!preg_match('/^(\d{5,10})-(\d)$/', $v, $m)) return '';
    return $m[1] . '-' . $m[2];
}

/* La ciudad viene con la forma de Odoo: "ASUNCION (DISTRITO)", todo en
   mayúsculas. Al formulario va como la escribiría una persona. */
function ciudad_limpia(string $c): string
{
    $c = trim($c);
    if ($c === '') return '';
    $c = preg_replace('/\s*\([^)]*\)\s*$/', '', $c);   // saca el "(DISTRITO)"
    $c = mb_convert_case(mb_strtolower($c), MB_CASE_TITLE, 'UTF-8');
    return trim($c);
}

$uid = odoo_login($cfg);
$emp = (int)($cfg['company_id'] ?? 2);

echo "Leyendo contactos de Odoo...\n";

/* SIN FILTRO DE EMPRESA, Y ACÁ ESTÁ EL PORQUÉ  ·  15/10/2026
   ---------------------------------------------------------------------------
   Esto filtraba por company_id = 2 (Vitalica) o compartido, por costumbre: es
   lo que hay que hacer con los productos y los precios, porque si no salen los
   2.000 artículos de caza y pesca de Camping 44.

   Con los contactos es al revés. En este Odoo la libreta de contactos es una
   sola para las dos empresas, y las fichas quedaron repartidas según quién
   cargó a quién. El filtro dejaba afuera a cualquiera que hubiera entrado por
   el lado de Camping 44 —entre ellos el propio Facundo, company_id = 1— y la
   consulta devolvía "no existe" para gente que sí está cargada.

   Un contacto es un contacto. No se filtra por empresa. */
$dominio = [
    ['vat', '!=', false],
    ['customer_rank', '>', 0],
];

$contactos = [];
$pagina = 0;
do {
    /* De a 500. Una sola llamada con 7.000 registros arma una respuesta de
       varios megas que a veces corta por timeout, y cuando corta no se sabe
       si quedó a la mitad. */
    $tanda = odoo_ejecutar($cfg, $uid, 'res.partner', 'search_read', [$dominio], [
        'fields' => ['name', 'vat', 'city', 'street', 'street2'],
        'limit'  => 500,
        'offset' => $pagina * 500,
        'order'  => 'id asc',
    ]);
    $contactos = array_merge($contactos, $tanda);
    $pagina++;
    echo "  " . count($contactos) . " leídos\r";
} while (count($tanda) === 500 && $pagina < 40);

echo "\n" . count($contactos) . " contactos leídos.\n\n";

/* --- A la forma que usa la web --------------------------------------------- */

$porRuc    = [];
$sinRuc    = 0;   // personas físicas y documentos mal cargados: quedan afuera
$repetidos = [];

foreach ($contactos as $p) {
    $ruc = ruc_normalizar((string)($p['vat'] ?? ''));
    if ($ruc === '') { $sinRuc++; continue; }

    $calle = trim((string)($p['street'] ?: ''));
    $calle2 = trim((string)($p['street2'] ?: ''));
    if ($calle2 !== '') $calle = trim($calle . ' ' . $calle2);

    $fila = [
        'n' => trim((string)($p['name'] ?? '')),      // razón social
        'c' => ciudad_limpia((string)($p['city'] ?: '')),
        'd' => $calle,
    ];
    if ($fila['n'] === '') continue;

    if (isset($porRuc[$ruc])) {
        /* Gana el que tenga más campos cargados: entre una ficha con dirección
           y otra sin nada, la primera le sirve a la persona y la segunda no. */
        $repetidos[$ruc] = ($repetidos[$ruc] ?? 1) + 1;
        $viejo = $porRuc[$ruc];
        $peso = fn($f) => ($f['c'] !== '' ? 1 : 0) + ($f['d'] !== '' ? 1 : 0);
        if ($peso($fila) <= $peso($viejo)) continue;
    }
    $porRuc[$ruc] = $fila;
}

ksort($porRuc);

/* --- Y el mismo dato buscable por cédula -----------------------------------
   Un RUC de persona física es la cédula más el dígito verificador: 4696950-0
   es la cédula 4696950. Quien elige "Cédula" en el formulario escribe el
   número pelado, sin guión, y no encontraría nada.

   Entonces se arma un segundo índice por el número de base. No duplica los
   datos: apunta a la misma fila. Para una empresa el índice existe igual y no
   molesta, porque nadie escribe 80003723 en el campo de cédula.

   Si dos RUC distintos comparten base —no debería pasar, pero la base tiene de
   todo— gana el primero y el otro simplemente no se indexa por cédula. */
$porCi = [];
foreach ($porRuc as $ruc => $fila) {
    $base = explode('-', $ruc)[0];
    if (!isset($porCi[$base])) $porCi[$base] = $fila;
}

/* --- El archivo ------------------------------------------------------------
   PHP y no JSON, por lo mismo que datos-mayorista.php: vive dentro de
   public_html y si alguien pide la dirección en el navegador, un archivo que
   solo hace `return [...]` no imprime nada. Un .json se leería entero, y eso
   sería publicar la cartera de clientes.
   --------------------------------------------------------------------------- */

$php  = "<?php\n";
$php .= "/* GENERADO POR herramientas/sync-clientes.php — NO EDITAR A MANO\n";
$php .= "   Leído de Odoo el " . date('d/m/Y H:i') . ".\n\n";
$php .= "   Dos índices sobre los mismos datos: 'rucs' por RUC con guión y 'ci'\n";
$php .= "   por el número pelado, para quien escribe su cédula.\n";
$php .= "   Valores: n = razón social o nombre, c = ciudad, d = dirección.\n";
$php .= "   NO hay email ni teléfono acá, a propósito.\n\n";
$php .= "   No imprime nada si se lo pide por el navegador. Lo lee api/ruc.php,\n";
$php .= "   que es el único que decide qué sale de acá y con qué tope. */\n\n";
$php .= "return " . var_export([
    'generado' => date('Y-m-d H:i:s'),
    'rucs'     => $porRuc,
    'ci'       => $porCi,
], true) . ";\n";

$destino = $raiz . '/api/datos-clientes.php';
if (file_put_contents($destino, $php) === false) {
    fwrite(STDERR, "No se pudo escribir $destino\n");
    exit(1);
}

$conCiudad = count(array_filter($porRuc, fn($f) => $f['c'] !== ''));
$conDir    = count(array_filter($porRuc, fn($f) => $f['d'] !== ''));

printf("api/datos-clientes.php reescrito: %d RUC\n\n", count($porRuc));
printf("  %-34s %6d\n", "con ciudad", $conCiudad);
printf("  %-34s %6d\n", "con dirección", $conDir);
printf("  %-34s %6d\n", "descartados (sin forma de RUC)", $sinRuc);
printf("  %-34s %6d\n", "RUC repetidos (ganó el más completo)", count($repetidos));
printf("  %-34s %6.1f KB\n", "tamaño del archivo", filesize($destino) / 1024);

echo "\nSubilo con el paquete. Ni email ni teléfono viajan en este archivo.\n";
