<?php
/* ============================================================================
   VITALICA — api/stands/config.ejemplo.php  ·  CONFIGURACIÓN DE LOS STANDS
   ----------------------------------------------------------------------------
   CÓMO USAR:
     1) Copiá este archivo como  config.php  (en esta misma carpeta)
     2) Completá los valores
     3) config.php NUNCA se comparte ni se sube a un repositorio

   ES UNA CONFIGURACIÓN APARTE de la de api/config.php, a propósito: los
   stands corren en paralelo a la web y no tocan nada de lo que ya anda.
   Si esto se rompe, la tienda sigue igual.
   ============================================================================ */

return [

  /* --- La base de los stands ----------------------------------------------
     En el servidor va MySQL. Puede ser la misma base de la web (las tablas
     de acá empiezan todas con  stands_  y no chocan con ninguna) o una
     aparte. Lo que importa es que NO se usa api/config.php: si mañana se
     cambia la base de la web, los stands no se enteran.

     SIN ESTA SECCIÓN se usa un archivo SQLite en api/stands/almacen/, que
     sirve para probar en la compu. */
  'db' => [
    'motor'   => 'mysql',
    'host'    => 'localhost',
    'puerto'  => 3306,
    'base'    => '',   // el nombre COMPLETO, con el prefijo de la cuenta
    'usuario' => '',
    'clave'   => '',
  ],

  /* --- De dónde sale el stock -------------------------------------------
     Ya no se le pregunta a n8n en cada escaneo. El puente de Apps Script
     sincroniza el stock de los 18 almacenes de Vitalica cada 15 minutos y
     api/datos.php lo deja en un archivo JSON, fuera de public_html.

     Vacío = la ruta de siempre, al lado de los pedidos de la web:
     api/almacen/datos-stock-stands.json

     Solo hace falta completarlo si la carpeta de pedidos se movió de lugar;
     en ese caso tiene que ser la MISMA que 'carpeta_pedidos' de
     api/config.php, más /datos-stock-stands.json. */
  'stock' => [
    'archivo' => '',
  ],

  /* --- Caché del catálogo --------------------------------------------------
     El archivo del sync tiene una fecha. Estos dos números deciden qué
     hacemos según lo vieja que sea, y están medidos contra los 15 minutos
     del puente:

     'vigente'  hasta acá el dato se da por bueno y nada se avisa. En 1200
                (20 min) un sync salteado todavía no molesta a nadie.
     'respaldo' hasta acá se muestra igual, marcado como desactualizado.
                Pasado eso NO se muestra nada: 7200 (2 horas) sin sincronizar
                significa que el puente está caído, y ofrecer stock de hace
                dos horas es vender lo que puede no estar.

     Nunca se contesta con un catálogo vacío cuando no sabemos. Un cliente
     parado frente a un estante lleno leyendo "no hay nada" se va. */
  'cache' => [
    'vigente'  => 1200,
    'respaldo' => 7200,
  ],

  // El huso del gimnasio, para decidir si está abierto.
  'zona_horaria' => 'America/Asuncion',
];
