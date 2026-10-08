<?php
/* ============================================================================
   VITALICA — herramientas/guardar-webp.php  ·  GUARDAR UN WEBP QUE ARMÓ EL NAVEGADOR
   ----------------------------------------------------------------------------
   POR QUÉ EXISTE
   Las fotos de producto del sitio son WebP transparentes: 2000x2000 y 130 KB.
   En PNG lo mismo pesa 775 KB, seis veces más, y la página de productos carga
   once de golpe. No es un detalle estético: son cinco megas de diferencia en
   un celular con datos.

   En esta máquina no hay ImageMagick ni cwebp, y System.Drawing (lo único que
   trae Windows) no sabe escribir WebP. Pero Chrome sí: canvas.toDataURL con
   'image/webp' comprime igual que cwebp. Así que el navegador convierte y este
   archivo recibe el resultado y lo deja en disco.

   SOLO PARA DESARROLLO. No va al paquete de producción —armar-paquete lo
   excluye junto con el resto de herramientas/— y aunque fuera, se niega a
   correr si la petición no viene de la propia máquina. Un endpoint que
   escribe archivos sin pedir nada es exactamente lo que no hay que publicar.
   ============================================================================ */
declare(strict_types=1);

/* Puerta 1: solo localhost. */
$quien = $_SERVER['REMOTE_ADDR'] ?? '';
if (!in_array($quien, ['127.0.0.1', '::1'], true)) {
    http_response_code(403);
    exit('Solo desde esta maquina.');
}

/* Puerta 2: solo el servidor de desarrollo de PHP, nunca Apache. */
if (!str_contains(strtolower($_SERVER['SERVER_SOFTWARE'] ?? ''), 'development')) {
    http_response_code(403);
    exit('Solo en el servidor de desarrollo.');
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    exit('Solo POST.');
}

$ruta  = (string)($_POST['ruta'] ?? '');
$datos = (string)($_POST['datos'] ?? '');

/* Puerta 3: la ruta la decide el que llama, así que se valida a mano. Solo
   minúsculas, números y guiones, dentro de assets/img/, y terminada en .webp.
   Sin '..', sin barras invertidas, sin rutas absolutas. */
if (!preg_match('#^assets/img/[a-z0-9/-]+\.webp$#', $ruta) || str_contains($ruta, '..')) {
    http_response_code(400);
    exit('Ruta no permitida: ' . $ruta);
}

$prefijo = 'data:image/webp;base64,';
if (!str_starts_with($datos, $prefijo)) {
    http_response_code(400);
    exit('Esto no es un WebP. Puede que el navegador no sepa convertirlo.');
}

$bin = base64_decode(substr($datos, strlen($prefijo)), true);
if ($bin === false || strlen($bin) < 100) {
    http_response_code(400);
    exit('Los datos llegaron rotos.');
}

$destino = dirname(__DIR__) . '/' . $ruta;
@mkdir(dirname($destino), 0775, true);
if (file_put_contents($destino, $bin) === false) {
    http_response_code(500);
    exit('No se pudo escribir ' . $ruta);
}

echo json_encode(['ok' => true, 'ruta' => $ruta, 'kb' => round(strlen($bin) / 1024)]);
