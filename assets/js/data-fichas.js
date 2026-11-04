/* ============================================================================
   VITALICA — FICHA TÉCNICA AMPLIADA  (assets/js/data-fichas.js)
   ----------------------------------------------------------------------------
   Complementa —NO reemplaza— a VITALICA_FICHAS de data.js.

     data.js  → VITALICA_FICHAS           : stats, sabores, paginaCatalogo, porcion
     este     → VITALICA_FICHAS_TECNICAS  : presentación, formato, tabla
                                            nutricional y galería de fotos

   Se cargan los dos. El nombre es distinto a propósito para no pisar nada.

   ----------------------------------------------------------------------------
   DE DÓNDE SALEN LOS DATOS
   ----------------------------------------------------------------------------
   · La tabla nutricional está armada con los MISMOS valores que ya tenías en
     el campo `porcion` de data.js. No hay números inventados.
   · Los campos marcados  // ⚠️ COMPLETAR  están vacíos porque esa información
     no estaba en data.js. Mientras estén vacíos, esa fila no se muestra
     (no queda ningún hueco ni guion suelto). Cargalos cuando los tengas.

   ----------------------------------------------------------------------------
   GALERÍA DE FOTOS
   ----------------------------------------------------------------------------
   No hace falta editar nada: producto.js busca solo las fotos extra al lado
   de la principal, siguiendo el nombre del archivo.

     assets/img/products/whey-protein-complex.webp      ← principal (ya existe)
     assets/img/products/whey-protein-complex-2.webp    ← se detecta sola
     assets/img/products/whey-protein-complex-3.webp    ← se detecta sola
     assets/img/products/whey-protein-complex-4.webp
     assets/img/products/whey-protein-complex-5.webp

   Dejás el archivo en la carpeta y aparece la miniatura. Si no hay ninguno,
   la página queda exactamente como está hoy.
   Tamaño ideal: 1000 × 1000 px, fondo blanco o transparente, .webp.
   Orden sugerido: 2 = dorso con la tabla nutricional · 3 = producto en uso ·
   4 = detalle de la etiqueta · 5 = escala / tamaño real.

   Si preferís nombres distintos, usá el campo `galeria` de abajo (si tiene
   contenido, manda ese y se apaga la detección automática).
   ========================================================================== */

const VITALICA_FICHAS_TECNICAS = {

  /* ---------------------------------------------------------------- 01 */
  'whey-protein-complex': {
    formato: 'Polvo',
    presentacion: 'Bolsa de 700 g y de 2.270 g',
    porcionesPorEnvase: '20 servicios (700 g) · 65 servicios (2.270 g)',
    codigo: '',   // varias variantes: el EAN de cada una está en VITALICA_VARIANTES (data.js)
    /* Diferenciales del catálogo oficial (p05 y p06).
       Texto aprobado por marketing: no reescribir. */
    diferenciales: [
      { titulo: 'Tecnología CFM superior (no química)',
        texto: 'Filtrado de Flujo Cruzado que garantiza la máxima pureza y preserva las fracciones de crecimiento muscular, ofreciendo la más alta eficiencia.' },
      { titulo: 'Estándar farmacéutico europeo',
        texto: 'Fabricado bajo los controles rigurosos de Olimp Labs; producto libre de aspartamo, pureza y seguridad garantizadas.' },
      { titulo: 'Textura gourmet',
        texto: 'Consistencia cremosa y satisfactoria (tipo batido real), que mejora la experiencia de consumo frente a fórmulas acuosas.' },
      { titulo: 'Fórmula doble (WPC + WPI)',
        texto: 'Mezcla inteligente que optimiza la absorción para la recuperación y el crecimiento muscular magro.' }
    ],
    galeria: [
      'assets/img/products/variantes/5901330063985.png',
      'assets/img/products/variantes/5901330037986.png',
      'assets/img/products/variantes/5901330038006.png',
      'assets/img/products/variantes/5901330088261.png',
      'assets/img/products/variantes/5901330081705.jpg',
      'assets/img/products/variantes/5901330064029.png'
    ],
    nutricional: {
      porcion: '35 g (1 medidor) en 250–300 ml de agua o leche',
      columnas: ['Por porción (35 g)'],
      filas: [
        ['Energía',                                  '566 kJ / 134 kcal'],
        ['Grasas (de las cuales saturadas)',         '1,5 g (menos de 0,5 g)'],
        ['Carbohidratos (de los cuales azúcares)',   '3,9 g (1,4 g)'],
        ['Proteínas',                                '26 g'],
        ['Sal',                                      '0,30 g']
      ],
      nota: 'Contiene leche y soja (lecitina). El sabor Peanut Butter lleva además maní. Por su contenido de fructosa, el fabricante indica que no es adecuado para personas con diabetes.'
    }
  },

  /* ---------------------------------------------------------------- 02 */
  'creatine-monohydrate': {
    formato: 'Polvo micronizado 200 mesh',
    presentacion: 'Pote de 250 g y de 550 g',
    porcionesPorEnvase: '73 medidas (250 g) · 161 medidas (550 g)',
    codigo: '',   // varias variantes: ver VITALICA_VARIANTES en data.js
    /* Diferenciales del catálogo oficial (p13).
       Texto aprobado por marketing: no reescribir. */
    diferenciales: [
      { titulo: 'Estándar farmacéutico europeo',
        texto: 'La diferencia clave: Olimp trata su creatina con los mismos controles de calidad (GMP) que un medicamento, con análisis que superan el estándar alimenticio. Garantía de pureza y seguridad superior.' },
      { titulo: 'Micronización 200 mesh superior',
        texto: 'Malla 200, una micronización extremadamente fina que facilita la disolución y asegura una absorción intestinal máxima, minimizando cualquier malestar estomacal.' },
      { titulo: 'Fuerza y rendimiento máximo',
        texto: 'El suplemento más comprobado científicamente para aumentar la fuerza explosiva, la potencia y crear un entorno celular óptimo para la ganancia de masa muscular.' },
      { titulo: 'GLP (Good Laboratory Practice)',
        texto: 'Un estándar de seguridad superior. Mientras la industria se limita a normas de fabricación, la certificación GLP garantiza la integridad y calidad de los ensayos de laboratorio no clínicos: cada prueba de toxicidad y pureza está validada científicamente.' }
    ],
    galeria: [
      'assets/img/products/variantes/5901330026447.png',
      'assets/img/products/variantes/5901330026461.png'
    ],
    nutricional: {
      porcion: '3,4 g en 200–250 ml de agua, jugo o batido',
      columnas: ['Por porción (3,4 g)'],
      filas: [
        ['Energía',                   '0 kJ / 0 kcal'],
        ['Proteínas',                 '0 g'],
        ['Carbohidratos',             '0 g'],
        ['Grasas',                    '0 g'],
        ['Monohidrato de creatina',   '3,4 g']
      ],
      nota: 'Un solo ingrediente: creatina monohidrato micronizada. Sin lactosa, sin gluten en la fórmula y sin ingredientes de origen animal. Elaborado en una planta que procesa leche, huevo, soja, frutos secos, maní, cereales con gluten, pescado, crustáceos y moluscos.'
    }
  },

  /* ---------------------------------------------------------------- 03 */
  'redweiler': {
    formato: 'Polvo',
    presentacion: 'Pote de 480 g',
    porcionesPorEnvase: '40 medidas',
    codigo: '',   // varias variantes: ver VITALICA_VARIANTES en data.js
    /* Diferenciales del catálogo oficial (p10).
       Texto aprobado por marketing: no reescribir. */
    diferenciales: [
      { titulo: 'Berserker’s Performance Blend',
        texto: 'Matriz de beta-alanina y creatina diseñada para anular la fatiga por ácido láctico. Permite mover cargas pesadas por más tiempo, retrasando el fallo muscular y aumentando la fuerza explosiva.' },
      { titulo: 'Armageddon Pump Formula',
        texto: 'Dosis masiva de citrulina y AAKG sin mezclas ocultas. Produce una vasodilatación extrema y transporte masivo de nutrientes al músculo desde la primera serie.' },
      { titulo: 'Concentrado de alta precisión',
        texto: 'Al eliminar azúcares y gasificantes innecesarios, evitás la pesadez y el malestar estomacal. Es pura potencia activa en un formato compacto que garantiza una digestión ligera y una absorción inmediata.' },
      { titulo: 'Red Fury Matrix',
        texto: 'Contiene una matriz de pimienta de cayena, piperina y capsaicina que genera una experiencia térmica real. Sentirás físicamente el calor de la activación, disparando la termogénesis y la sudoración.' }
    ],
    galeria: [
      'assets/img/products/variantes/redweiler-480g.png'
    ],
    nutricional: {
      porcion: '12 g, 15–30 min antes de entrenar',
      columnas: ['Por porción (12 g)'],
      filas: [
        ['Fórmula Armageddon Pump',                              '4702 mg'],
        ['L-arginina alfa-cetoglutarato',                        '2200 mg'],
        ['Malato de citrulina',                                  '1500 mg'],
        ['Citrato de sodio',                                     '1000 mg'],
        ['de los cuales sodio',                                  '230 mg'],
        ['Vitamina B6',                                          '1,86 mg (133 %*)'],
        ['Mezcla de rendimiento Berserker',                      '5080 mg'],
        ['Beta-alanina',                                         '2200 mg'],
        ['Monohidrato de creatina',                              '1500 mg'],
        ['Malato de creatina (malato de tricreatina TCM)',       '700 mg'],
        ['de los cuales creatina',                               '(1845 mg)'],
        ['Fosfato de calcio',                                    '646 mg'],
        ['de los cuales calcio',                                 '187,3 mg (23 %*)'],
        ['de los cuales fósforo',                                '145,3 mg (21 %*)'],
        ['Niacina (equivalente de niacina)',                     '32 mg (200 %*)'],
        ['Vitamina B1',                                          '1,84 mg (167 %*)'],
        ['Matriz Red Fury',                                      '520 mg'],
        ['L-tirosina',                                           '300 mg'],
        ['Cafeína',                                              '200 mg'],
        ['Extracto de pimienta de cayena',                       '14 mg'],
        ['de los cuales capsaicina',                             '(1,1 mg)'],
        ['Extracto de pimienta negra, de los cuales piperina',   '6 mg (5,7 mg)']
      ],
      nota: 'Contiene cafeína. No recomendado para menores de 18 años, embarazadas ni personas sensibles a la cafeína.'
    }
  },

  /* ---------------------------------------------------------------- 04 */
  'knockout-2': {
    formato: 'Polvo',
    presentacion: 'Pote de 305 g',
    porcionesPorEnvase: '50 medidas',
    codigo: '5901330056291',
    /* Diferenciales del catálogo oficial (p11).
       Texto aprobado por marketing: no reescribir. */
    diferenciales: [
      { titulo: 'Impacto de energía real',
        texto: 'Con 200 mg de cafeína, aporta un 33% más de potencia que los productos estándar, eliminando el cansancio al instante en usuarios avanzados con alta tolerancia.' },
      { titulo: 'Doble activación térmica',
        texto: 'Matriz de pimienta y capsaicina que eleva la temperatura corporal en 15 minutos, activando la termogénesis y la sudoración para maximizar la quema de calorías.' },
      { titulo: 'Energía "seca" y limpia',
        texto: 'Fórmula sin creatina que evita la retención de líquidos e hinchazón, ideal para definir o ganar potencia sin peso extra por agua.' },
      { titulo: 'Resistencia y enfoque mental',
        texto: 'Con 2.100 mg de beta-alanina para retrasar la fatiga muscular, sumado a L-tirosina y taurina que aseguran enfoque mental sin taquicardias ni bajones de energía.' }
    ],
    galeria: [
      'assets/img/products/variantes/5901330056291.png'
    ],
    nutricional: {
      porcion: '6,1 g, 15–30 min antes de entrenar',
      columnas: ['Por porción (6,1 g de polvo)'],
      filas: [
        ['Beta-alanina',                                          '2100 mg'],
        ['L-arginina',                                            '1100 mg'],
        ['L-citrulina',                                           '600 mg'],
        ['Taurina',                                               '600 mg'],
        ['Cafeína',                                               '200 mg'],
        ['Extracto de pimienta de cayena (Capsicum annuum L.)',   '25 mg'],
        ['de la cual capsaicina 8%',                              '(2,0 mg)'],
        ['Extracto de pimienta negra (Piper nigrum L.)',          '7,5 mg'],
        ['de la cual piperina 95%',                               '(7,1 mg)']
      ],
      nota: 'Contiene cafeína. No recomendado para menores de 18 años, embarazadas ni personas sensibles a la cafeína.'
    }
  },

  /* ---------------------------------------------------------------- 05 */
  'beta-alanina-xplode': {
    formato: 'Polvo',
    presentacion: 'Pote de 250 g',
    porcionesPorEnvase: '50 medidas',
    codigo: '5901330077739',
    /* Diferenciales del catálogo oficial (p15).
       Texto aprobado por marketing: no reescribir. */
    diferenciales: [
      { titulo: 'Sistema de transporte de ácido intracelular',
        texto: 'Defensa interna. Suministramos beta-alanina junto con L-histidina para asegurar la creación de carnosina dentro de la fibra muscular. Actúa como una esponja que absorbe el ácido láctico justo donde nace, permitiéndote entrenar más fuerte antes de sentir ardor.' },
      { titulo: 'Sistema de transporte de ácido extracelular',
        texto: 'Limpieza externa. No basta con proteger el músculo: hay que limpiar la sangre. La fórmula incluye buffers especiales (como el bicarbonato) que ayudan a expulsar y neutralizar el ácido que sale del músculo hacia el torrente sanguíneo, retrasando la fatiga general.' },
      { titulo: 'Brand New Approach',
        texto: 'Guerra en dos frentes. Mientras otras marcas solo dan ingredientes sueltos, Olimp usa una estrategia dual: protege el músculo por dentro y limpia la sangre por fuera.' },
      { titulo: 'Fórmula "Beta-Rush" completa',
        texto: 'El motor de la absorción. La mezcla se potencia con vitamina B6, clave para el metabolismo energético, lo que asegura que el transporte de los aminoácidos sea inmediato y eficiente.' }
    ],
    galeria: [
      'assets/img/products/variantes/5901330077739.png'
    ],
    nutricional: {
      porcion: '9,6 g en 300 ml de agua',
      columnas: ['Por porción (9,6 g)'],
      filas: [
        ['Fórmula de entrenamiento Beta-RUSH',                       ''],
        ['Beta-alanina',                                             '1600 mg'],
        ['Vitamina B6',                                              '0,98 mg (70 %*)'],
        ['Sistema de transporte de ácido intracelular',              ''],
        ['Sales de potasio de ácido ortofosfórico',                  '220 mg'],
        ['de los cuales potasio',                                    '96,3 mg'],
        ['de los cuales fósforo',                                    '35 mg (5 %*)'],
        ['Clorhidrato de L-histidina (de los cuales L-histidina)',   '80 mg (64,8 mg)'],
        ['Sistema de transporte de ácido extracelular',              ''],
        ['Bicarbonato de sodio (de los cuales sodio)',               '400 mg (109,5 mg)']
      ],
      nota: 'Sin alérgenos declarados en la fórmula. El hormigueo pasajero en cara, cuello o manos es un efecto conocido de la beta-alanina: aparece a los 15 o 20 minutos, cede en menos de una hora y no es una reacción alérgica. Repartir la dosis en varias tomas lo reduce.'
    }
  },

  /* ---------------------------------------------------------- 06 bis
     PURE WHEY ISOLATE 95  ·  cargado el 8/10/2026
     --------------------------------------------------------------------
     La tabla NO está copiada de ningún catálogo: sale de leer la etiqueta
     del envase, que es la foto que está en galeria. Olimp imprime cuatro
     columnas (1, 2 y 3 porciones, y por 100 g); acá va solo la de una
     porción, que es la que alguien mira antes de comprar. El resto está en
     la foto, y el visor de la galería permite acercarla.

     Los diferenciales los escribí yo a partir de la propia etiqueta, no del
     catálogo oficial: este producto todavía no está en el catálogo que
     aprobó marketing. Cuando lo esté, se reemplazan por el texto de ellos,
     como en los demás. */
  'pure-whey-isolate-95': {
    formato: 'Polvo',
    presentacion: 'Bolsa de 600 g',
    porcionesPorEnvase: '17 medidas de 35 g',
    codigo: '',   // tres sabores: el EAN de cada uno está en VITALICA_VARIANTES (data.js)
    diferenciales: [
      { titulo: 'Aislado puro, sin concentrado',
        texto: 'Solo WPI. Otras proteínas mezclan aislado con concentrado, que es más barato y trae más grasa y lactosa.' },
      { titulo: '30 g de proteína en 35 g de polvo',
        texto: 'El 86% del envase es proteína. Lo que entra al vaso es casi todo lo que buscás.' },
      { titulo: 'Menos de 0,5 g de carbohidratos y de grasa',
        texto: 'Por porción. Sirve cuando las calorías del día están contadas.' },
      { titulo: 'Estándar farmacéutico europeo',
        texto: 'Fabricado por Olimp Labs bajo los mismos controles que un medicamento, con análisis de pureza validados.' }
    ],
    /* GALERÍA RECORTADA  ·  10/10/2026
       Quedaba solo la etiqueta. Las otras dos fotos eran de la presentación
       vieja —la Black Series amarilla y negra— y el envase que se vende hoy
       es el dorado, como confirma la página 9 del catálogo nuevo. Mostrar el
       envase equivocado al lado del correcto es peor que no mostrar nada:
       quien recibe el pedido cree que le mandaron otra cosa.

       Las cinco fotos de la carpeta del Drive son todas de la versión vieja;
       la única con el envase nuevo es la que ya quedó como foto principal.
       Cuando marketing consiga más tomas del dorado, se agregan acá. */
    galeria: [
      'assets/img/products/nutricional/pure-whey-isolate-95.jpg'
    ],
    nutricional: {
      porcion: '35 g (1 medidor) en 250–300 ml de agua',
      columnas: ['Por servicio (35 g)'],
      filas: [
        /* 514, no 516: lo había leído de la foto de la etiqueta y la ficha
           técnica de Vitalica dice 514. Manda el documento. */
        ['Energía',                                '514 kJ / 123 kcal'],
        ['Grasas (de las cuales saturadas)',       'menos de 0,5 g (0,2 g)'],
        ['Carbohidratos (de los cuales azúcares)', 'menos de 0,5 g (menos de 0,5 g)'],
        ['Fibra alimentaria',                      '0 g'],
        ['Proteínas',                              '30 g'],
        ['Sal',                                    '0,29 g'],
        ['Vitamina A',                             '42 µg'],
        ['Vitamina D',                             '0,26 µg'],
        ['Vitamina E',                             '0,63 mg']
      ],
      nota: 'Contiene leche. Algunos sabores llevan además harina de maní o lecitina de soja: conviene mirar la lista del sabor elegido. Aislado al 97,5%: conserva lactosa residual, pero no es un producto libre de lactosa certificado, y no es apto para alergia a la proteína de la leche.'
    }
  },

  /* ---------------------------------------------------------- 06 ter
     LOS CINCO DE 8/10/2026. Mismo criterio que el Isolate: las tablas salen
     de leer la etiqueta del envase, no de un catálogo.

     TRES DE ELLOS VAN SIN TABLA, y eso es a propósito. De Flex Xplode,
     Collagen y L-Glutamine el Drive trae solo la foto del frente; sin la
     etiqueta del dorso no tengo los valores, y ponerlos "más o menos" en una
     ficha nutricional es peor que no ponerlos: alguien decide una compra con
     eso. El acordeón de nutrición simplemente no aparece hasta que marketing
     pase la foto del dorso. */
  'amino-eaa-xplode': {
    formato: 'Polvo',
    presentacion: 'Pote de 520 g',
    porcionesPorEnvase: '43 porciones de 12 g',
    codigo: '',   // tres sabores: ver VITALICA_VARIANTES en data.js
    diferenciales: [
      { titulo: 'Los nueve esenciales, no solo los BCAA',
        texto: 'Muchos productos traen tres aminoácidos. Este trae los nueve que el cuerpo no sabe fabricar, con la matriz de BCAA adentro.' },
      { titulo: '8.430 mg de aminoácidos por porción',
        texto: 'Con 2.125 mg de leucina, que es el aminoácido que dispara la síntesis de proteína muscular.' },
      { titulo: 'Para tomar mientras entrenás',
        texto: 'Se disuelve rápido y cae liviano: menos de 0,5 g de carbohidratos y de grasa por porción.' },
      { titulo: 'Con niacina y vitamina B6',
        texto: 'Las dos contribuyen a reducir el cansancio y la fatiga, y a un metabolismo energético normal.' }
    ],
    galeria: [
      'assets/img/products/nutricional/amino-eaa-xplode.webp'
    ],
    /* REEMPLAZADA EL 8/10/2026 con la foto del envase que vende Vitalica.
       -----------------------------------------------------------------------
       La tabla anterior la había leído de una foto del Drive que resultó ser
       de OTRA versión del producto: decía 40 porciones de 13 g, 9.370 mg de
       aminoácidos y 51 kcal. Lo marqué como discrepancia contra la ficha
       técnica de Martín, que decía 43 porciones de 12 g y 8.430 mg, y pedí
       que confirmaran cuál entra al país.
       Mandaron la foto del envase real y coincide con la ficha técnica. Así
       que manda esta, y de paso se cambió la foto del producto: la que
       estaba publicada era la del envase viejo.

       Las vitaminas salieron de la tabla. La ficha técnica las menciona y la
       etiqueta anterior las declaraba, pero esta no las incluye en la
       información nutricional, y lo que se publica tiene que ser lo que dice
       el envase que la persona va a recibir. */
    nutricional: {
      porcion: '12 g en 150 ml de agua fría',
      columnas: ['Por porción (12 g)'],
      filas: [
        ['Energía',                                '188 kJ / 44 kcal'],
        ['Grasas (de las cuales saturadas)',       'menos de 0,5 g (menos de 0,1 g)'],
        ['Carbohidratos (de los cuales azúcares)', 'menos de 0,5 g (menos de 0,5 g)'],
        ['Proteínas',                              '6,1 g'],
        ['Sal',                                    '0,40 g'],
        ['Aminoácidos totales',                    '8.430 mg'],
        ['— L-leucina',                            '2.125 mg'],
        ['— L-valina',                             '1.418 mg'],
        ['— L-lisina',                             '1.325 mg'],
        ['— L-isoleucina',                         '1.120 mg'],
        ['— L-treonina',                           '683 mg'],
        ['— L-fenilalanina',                       '630 mg'],
        ['— L-metionina',                          '426 mg'],
        ['— ácido L-glutámico',                    '227 mg'],
        ['— ácido L-aspártico',                    '132 mg'],
        ['— L-prolina',                            '76 mg'],
        ['— L-alanina',                            '62 mg'],
        ['— L-serina',                             '62 mg'],
        ['— L-arginina',                           '30 mg'],
        ['— L-tirosina',                           '30 mg'],
        ['— L-cisteína',                           '24 mg'],
        ['— glicina',                              '23 mg'],
        ['— L-histidina',                          '22 mg'],
        ['— L-triptófano',                         '16 mg']
      ],
      nota: 'Contiene leche: lleva hidrolizado de suero, así que no es apto en alergia a la proteína láctea ni para veganos. No apto en fenilcetonuria, por la fenilalanina libre. Valores de la etiqueta del envase.'
    }
  },

  'veggie-protein-complex': {
    formato: 'Polvo',
    presentacion: 'Bolsa de 500 g',
    porcionesPorEnvase: '18 servicios de 28 g',
    codigo: '',   // dos sabores: ver VITALICA_VARIANTES en data.js
    diferenciales: [
      { titulo: 'Tres proteínas vegetales que se completan',
        texto: 'Arveja, semilla de calabaza y arroz. Ninguna alcanza sola; juntas cubren el perfil de aminoácidos.' },
      { titulo: 'Sin nada de origen animal',
        texto: 'Apta para vegetarianos y veganos, y para quien no tolera bien los lácteos.' },
      { titulo: '20 g de proteína por porción',
        texto: 'En 28 g de polvo, con 3,1 g de carbohidratos y menos de 0,5 g de azúcares.' },
      { titulo: 'Endulzada con xilitol y glucósidos de esteviol',
        texto: 'Sin aspartamo. La versión Natural va directamente sin saborizantes.' }
    ],
    galeria: [
      'assets/img/products/nutricional/veggie-protein-complex.jpg',
      'assets/img/products/galeria/veggie-protein-complex-1.jpg'
    ],
    nutricional: {
      porcion: '28 g en 200–300 ml de agua',
      columnas: ['Por porción (28 g)'],
      filas: [
        ['Energía',                                '454 kJ / 109 kcal'],
        ['Grasas (de las cuales saturadas)',       '1,7 g (0,2 g)'],
        ['Carbohidratos (de los cuales azúcares)', '3,1 g (menos de 0,5 g)'],
        ['Fibra alimentaria',                      '0,5 g'],
        ['Proteínas',                              '20 g'],
        ['Sal',                                    '0,50 g']
      ],
      nota: 'Sin alérgenos declarados en la fórmula: no lleva leche, soja ni huevo. Elaborado en una planta que sí los procesa, por lo que no tiene certificación sin gluten. Lleva xilitol: conviene arrancar con media porción los primeros días.'
    }
  },

  /* FLEX XPLODE  ·  rehecho el 8/10/2026 con la ficha técnica que mandó
     Martín (Drive: Fichas Técnicas Nutricionistas).
     --------------------------------------------------------------------
     Lo que yo había escrito leyendo el frente del envase tenía el orden al
     revés: puse el MSM como ingrediente central porque es lo que dice el
     pote en grande. El dato que manda son los 10.000 mg de colágeno tipo I
     por servicio; el MSM son 750 mg. Una cosa es lo que el envase destaca y
     otra lo que el producto es. */
  'flex-xplode': {
    formato: 'Polvo',
    presentacion: 'Pote de 360 g',
    porcionesPorEnvase: '25 servicios de 14,4 g (2 medidas)',
    codigo: '',   // dos sabores: ver VITALICA_VARIANTES en data.js
    diferenciales: [
      { titulo: '10.000 mg de colágeno tipo I por servicio',
        texto: 'Hidrolizado, que es la dosis con la que trabaja la literatura sobre tejido conectivo. Es el 69% de la fórmula.' },
      { titulo: 'Con vitamina C, y no por casualidad',
        texto: 'La vitamina C es cofactor obligado de las enzimas que arman el colágeno propio. Sin ella, el colágeno que tomás rinde menos por mucho que sea.' },
      { titulo: 'Una hora antes de entrenar',
        texto: 'Es el momento que usan los estudios: aprovecha el aumento de riego sanguíneo al tendón y al ligamento durante el ejercicio.' },
      { titulo: 'Diez activos en la misma toma',
        texto: 'Colágeno tipo I y tipo II, MSM, glucosamina, condroitina, ácido hialurónico, boswellia, calcio, magnesio y vitamina D3.' }
    ],
    galeria: [],
    nutricional: {
      porcion: '14,4 g (2 medidas) en 200 ml de agua, una vez por día',
      columnas: ['Por servicio (14,4 g)'],
      filas: [
        ['Hidrolizado de colágeno tipo I', '10.000 mg'],
        ['MSM (metilsulfonilmetano)',      '750 mg'],
        ['Sulfato de glucosamina 2KCl',    '500 mg'],
        ['Colágeno tipo II hidrolizado',   '250 mg'],
        ['Sulfato de condroitina',         '150 mg'],
        ['Calcio',                         '120 mg'],
        ['Vitamina C (PureWay-C)',         '108 mg'],
        ['Extracto de Boswellia serrata',  '100 mg'],
        ['Magnesio',                       '57 mg'],
        ['Ácido hialurónico',              '20 mg']
      ],
      /* El alérgeno va en la ficha del público, no solo en el documento para
         nutricionistas: la glucosamina es de crustáceos y eso lo tiene que
         saber el que compra, no solo el que receta. */
      nota: 'Contiene crustáceos (la glucosamina deriva de crustáceos). Elaborado en una planta que procesa leche, huevo, soja, frutos secos, maní, cereales con gluten, pescado y moluscos.'
    }
  },

  'l-glutamine': {
    formato: 'Polvo micronizado',
    presentacion: 'Pote de 250 g',
    /* 62, no 60. El nombre en Odoo dice "60 serv" y de ahí lo había sacado;
       la ficha técnica dice 62 servicios de 4 g, que además da la cuenta
       exacta con los 250 g del envase. */
    porcionesPorEnvase: '62 servicios de 4 g',
    codigo: '5901330026430',
    diferenciales: [
      { titulo: 'Pura, sin agregados',
        texto: 'Solo L-glutamina. Sin sabor, sin edulcorantes, sin colorantes: no le cambia el gusto a lo que ya tomás.' },
      { titulo: 'Micronizada',
        texto: 'Se disuelve sin grumos incluso en agua fría.' },
      { titulo: 'El aminoácido más abundante del músculo',
        texto: 'Y el que más cae cuando el entrenamiento es largo o muy intenso.' },
      { titulo: 'Grado farmacéutico',
        texto: 'Fabricada por Olimp Labs bajo los mismos controles que un medicamento.' }
    ],
    galeria: [
      'assets/img/products/nutricional/l-glutamine.webp'
    ],
    /* Leída del dorso del pote el 8/10/2026. Primero la había dado por
       ilegible: el archivo es .webp y la herramienta con la que venía
       ampliando las etiquetas no sabe abrir ese formato. WPF sí, y a 1,9x la
       letra se lee perfecta. La foto ya estaba; el que no sabía mirarla era
       yo.

       Es la tabla más corta del sitio y está bien que lo sea: el producto
       declara un solo ingrediente porque es un solo ingrediente. Olimp no
       publica energía ni macros acá, así que no van: un cero inventado es
       tan falso como un número inventado. */
    nutricional: {
      porcion: '4 g (1½ medidas) en 100 ml de agua',
      columnas: ['Por servicio (4 g)'],
      filas: [
        ['L-glutamina micronizada', '4.000 mg (100% de la fórmula)'],
        ['Valor energético',        '68 kJ / 16 kcal'],
        ['Grasas',                  '0 g'],
        ['Carbohidratos',           '0 g'],
        ['Excipientes, aromas, colorantes y edulcorantes', 'Ninguno']
      ],
      nota: 'Sin lactosa, sin gluten en la fórmula y sin ingredientes de origen animal. La ausencia total de excipientes es lo que la diferencia de las versiones saborizadas.'
    }
  },

  'collagen': {
    formato: 'Polvo saborizado',
    presentacion: 'Pote de 240 g',
    porcionesPorEnvase: '30 servicios de 8 g',
    codigo: '',   // dos sabores: ver VITALICA_VARIANTES en data.js
    diferenciales: [
      { titulo: '5.000 mg de colágeno marino ECOllagen',
        texto: 'Por servicio. Es la dosis que usan los estudios, no una pizca para poder nombrarlo en la etiqueta.' },
      { titulo: 'Péptidos de 1.000 a 2.000 Dalton',
        texto: 'Ese es el dato que decide: por debajo de 2.000 los péptidos se absorben enteros. El colágeno sin hidrolizar pesa unos 300.000 y se digiere como cualquier proteína.' },
      { titulo: '160 mg de vitamina C',
        texto: 'El 200% del valor diario. Sin vitamina C la síntesis de colágeno propio se frena, por mucho colágeno que entre.' },
      { titulo: 'Complejo vitamínico completo',
        texto: 'Con biotina y riboflavina, que contribuyen al mantenimiento de la piel y el cabello, y selenio, al de las uñas.' }
    ],
    galeria: [],
    nutricional: {
      porcion: '8 g en agua u otra bebida, una vez por día después de una comida',
      columnas: ['Por servicio (8 g)', '% VRN'],
      filas: [
        ['Colágeno marino hidrolizado (ECOllagen)', '5.000 mg', '—'],
        ['Vitamina C',        '160 mg',   '200 %'],
        ['Niacina',           '16 mg',    '100 %'],
        ['Vitamina E',        '12 mg',    '100 %'],
        ['Ácido hialurónico', '10 mg',    '—'],
        ['Ácido pantoténico', '6 mg',     '100 %'],
        ['Riboflavina (B2)',  '1,4 mg',   '100 %'],
        ['Tiamina (B1)',      '1,1 mg',   '100 %'],
        ['Vitamina A',        '800 µg ER','100 %'],
        ['Vitamina D',        '5 µg',     '100 %']
      ],
      nota: 'Contiene pescado. Lleva además vitamina B6, ácido fólico, B12, biotina, cobre, selenio y extracto de semilla de uva. Sin azúcares añadidos.'
    }
  },

  /* ---------------------------------------------------------------- 06 */
  'iso-plus-powder': {
    formato: 'Polvo',
    presentacion: 'Pote de 700 g y bolsa de 1.505 g',
    porcionesPorEnvase: '40 medidas (700 g) · 86 medidas (1.505 g)',
    codigo: '',   // varias variantes: ver VITALICA_VARIANTES en data.js
    /* Diferenciales del catálogo oficial (p08).
       Texto aprobado por marketing: no reescribir. */
    diferenciales: [
      { titulo: 'Vitamin Complex',
        texto: 'Te brinda una sensación de energía limpia y vitalidad constante. Evita esa pesadez y "niebla mental" que aparece a mitad de la rutina, permitiéndote sentirte fresco, lúcido y con capacidad de respuesta hasta la última repetición.' },
      { titulo: 'Matriz isotónica real y completa',
        texto: 'Una fórmula científicamente balanceada que repone simultáneamente electrolitos y evita los calambres y el bajo rendimiento.' },
      { titulo: 'Máximo rendimiento y economía',
        texto: 'Proporciona un producto de calidad superior a un costo por litro significativamente más económico que las alternativas comerciales embotelladas.' },
      { titulo: 'Fórmula inteligente de doble acción',
        texto: 'Va más allá de la reposición de sales: está enriquecido con L-Carnitina para optimizar la quema de grasa mientras entrenás, y L-Glutamina para una recuperación muscular más rápida y eficiente.' }
    ],
    galeria: [
      'assets/img/products/variantes/5901330024214.webp',
      'assets/img/products/variantes/5901330024207.webp',
      'assets/img/products/variantes/5901330024221.png',
      'assets/img/products/variantes/5901330037726.jpg',
      'assets/img/products/variantes/5901330037924.jpg'
    ],
    nutricional: {
      // Decía 500 ml justo arriba de una columna que dice 250 ml. El dato
      // nutricional del catálogo (p08) está medido con 250 ml, así que manda
      // ese. La guía de uso sigue explicando que en calor o entrenos largos
      // se puede llevar a 500 ml — eso es dosificación, no la tabla.
      porcion: '17,5 g en 250 ml de agua',
      columnas: ['Por porción (17,5 g) + 250 ml de agua'],
      filas: [
        ['Energía',                                  '255 kJ / 60 kcal'],
        ['Grasas (de las cuales saturadas)',         '0 g (0 g)'],
        ['Carbohidratos (de los cuales azúcares)',   '15 g (12 g)'],
        ['Proteínas',                                '0 g'],
        ['Sal',                                      '0,29 g']
      ],
      nota: 'Sin alérgenos declarados en la fórmula. Por su contenido de azúcares no está indicado en personas con diabetes ni en protocolos de ayuno.'
    }
  },

  /* ---------------------------------------------------------------- 07 */
  'vitamin-multiple-sport': {
    formato: 'Cápsulas',
    presentacion: 'Caja de 60 cápsulas',
    porcionesPorEnvase: '30 tomas',
    codigo: '5901330043628',
    /* Diferenciales del catálogo oficial (p17).
       Texto aprobado por marketing: no reescribir. */
    diferenciales: [
      { titulo: 'Tecnología Vita-Plex®',
        texto: 'Vitaminas de nueva generación. No son vitaminas genéricas: es una matriz compleja de vitaminas esenciales (incluyendo espectro B completo) diseñada para cubrir el déficit energético que se produce tras entrenamientos intensos.' },
      { titulo: 'Tecnología Chela-Min®',
        texto: 'Minerales con patente mundial. Contiene exclusivamente minerales quelados Albion® (Gold Medallion). Esto garantiza que el zinc, el magnesio y el hierro sean absorbidos realmente por tu cuerpo y no desechados como ocurre con las marcas baratas.' },
      { titulo: 'Sistema "químicamente estable"',
        texto: 'Separados para funcionar mejor. Al tener las vitaminas y los minerales en cápsulas distintas, se evitan las interferencias químicas negativas que ocurren en los multivitamínicos "todo en uno". Cada nutriente mantiene su potencia intacta.' },
      { titulo: 'Complejo Hepa-Prost Detox',
        texto: 'Limpieza y definición. Dentro de la cápsula Vita-Plex se añaden extractos naturales de alcachofa, ortiga y té verde. Ayuda a limpiar el hígado y a eliminar la retención de líquidos mientras te nutre.' }
    ],
    galeria: [
      'assets/img/products/nutricional/vitamin-multiple-sport.jpg'
    ],
    nutricional: {
      porcion: '1 cápsula por día, con una comida',
      columnas: ['Por porción (1 cápsula)'],
      filas: [
        ['Vitamina A',                            '800 µg (100 %*)'],
        ['Vitamina D',                            '10 µg (200 %*)'],
        ['Vitamina E',                            '24 mg (200 %*)'],
        ['Vitamina C (PureWay-C)',                '290 mg (362 %*)'],
        ['Vitamina B1',                           '19,4 mg (1764 %*)'],
        ['Vitamina B2',                           '19,6 mg (1400 %*)'],
        ['Niacina',                               '31 mg (194 %*)'],
        ['Vitamina B6',                           '18,8 mg (1286 %*)'],
        ['Folacina',                              '400 µg (200 %*)'],
        ['Vitamina B12',                          '23 µg (920 %*)'],
        ['Biotina',                               '100 µg (200 %*)'],
        ['Ácido pantoténico',                     '12 mg (200 %*)'],
        ['Bioflavonoides cítricos 40%',           '100 mg'],
        ['Extracto de alcachofa 5% cinarinas',    '80 mg'],
        ['Extracto de semilla de calabaza 5:1',   '60 mg'],
        ['Extracto de ortiga',                    '60 mg'],
        ['Extracto de té verde 55% EGCG',         '60 mg'],
        ['de los cuales epigalocatequina',        '33 mg'],
        ['ALA (ácido alfa lipoico)',              '10 mg'],
        ['Extracto de pimienta negra (95%)',      '1 mg']
      ],
      nota: 'Las cápsulas son de gelatina: no apto para vegetarianos ni veganos. No indicado en el embarazo, la lactancia ni si se está buscando un embarazo. No combinar con otros multivitamínicos.'
    }
  },

  /* ---------------------------------------------------------------- 08 */
  'vitamin-multiple-sport-40': {
    formato: 'Cápsulas',
    presentacion: 'Caja de 60 cápsulas',
    porcionesPorEnvase: '30 tomas',
    codigo: '5901330054853',
    /* Diferenciales del catálogo oficial (p18).
       Texto aprobado por marketing: no reescribir. */
    diferenciales: [
      { titulo: 'Fórmula específica "Master 40+"',
        texto: 'Ingeniería para el hombre maduro. A los 40, el metabolismo cambia. Esta fórmula no es genérica: está calibrada exactamente para las necesidades metabólicas, hormonales y energéticas de un atleta que supera las cuatro décadas.' },
      { titulo: 'Potenciador KSM-66® (ashwagandha)',
        texto: 'Control de estrés y hormonas. Incluye el extracto de raíz de ashwagandha más puro del mundo (KSM-66). Actúa como un adaptógeno potente que reduce el estrés (cortisol) y favorece un entorno hormonal saludable.' },
      { titulo: 'Escudo prostático (saw palmetto)',
        texto: 'Mantenimiento preventivo. Pensando en la salud a largo plazo, se añade extracto de saw palmetto (palmito americano), ingrediente clave para cuidar la salud de la próstata.' },
      { titulo: 'Minerales quelados Albion®',
        texto: 'Absorción premium. Se usan minerales con patente Albion®, que garantizan que el cuerpo absorba el 100% de los nutrientes sin causar pesadez estomacal, algo crucial cuando el sistema digestivo se vuelve más sensible con los años.' }
    ],
    galeria: [
      'assets/img/products/nutricional/vitamin-multiple-sport-40.jpg'
    ],
    nutricional: {
      porcion: '2 cápsulas por día, con una comida',
      columnas: ['Por porción (2 cápsulas)'],
      filas: [
        ['Vitamina A',                          '800 µg (100 %*)'],
        ['Vitamina D',                          '10 µg (200 %*)'],
        ['Vitamina E',                          '24 mg (200 %*)'],
        ['Vitamina K',                          '75 µg (100 %*)'],
        ['Vitamina C (PureWay-C)',              '290 mg (363 %*)'],
        ['Tiamina (vitamina B1)',               '19,4 mg (1764 %*)'],
        ['Riboflavina (vitamina B2)',           '19,6 mg (1400 %*)'],
        ['Niacina',                             '31 mg (194 %*)'],
        ['Vitamina B6',                         '18,8 mg (1286 %*)'],
        ['Ácido fólico',                        '400 µg (200 %*)'],
        ['Vitamina B12',                        '23 µg (920 %*)'],
        ['Biotina',                             '100 µg (200 %*)'],
        ['Ácido pantoténico',                   '12 mg (200 %*)'],
        ['Extracto de fruto de saw palmetto',   '100 mg'],
        ['Extracto de ashwagandha KSM-66',      '50 mg'],
        ['de los cuales withanólidos (5%)',     '2,5 mg']
      ],
      nota: 'Las cápsulas son de gelatina: no apto para vegetarianos ni veganos. No indicado en el embarazo, la lactancia ni si se está buscando un embarazo. Lleva ashwagandha y saw palmetto: consultá antes si tenés patología tiroidea, enfermedad autoinmune o tratamiento hormonal. La vitamina K interfiere con los anticoagulantes.'
    }
  },

  /* ---------------------------------------------------------------- 09 */
  'gold-omega-3-sport': {
    formato: 'Cápsulas blandas',
    presentacion: 'Caja de 120 cápsulas',
    porcionesPorEnvase: '120 tomas',
    codigo: '5901330030581',
    /* Diferenciales del catálogo oficial (p19).
       Texto aprobado por marketing: no reescribir. */
    diferenciales: [
      { titulo: 'Concentración Gold',
        texto: 'Mientras el estándar del mercado solo ofrece un 30% de pureza, Olimp garantiza un 65% real de ácidos grasos. Cada cápsula entrega más del doble de principios activos que las marcas masivas de supermercado.' },
      { titulo: 'Protección blíster',
        texto: 'El aceite de pescado se oxida en los botes comunes. La tecnología de blíster individual asegura que cada cápsula se mantenga fresca, potente y libre de rancidez hasta el momento exacto de la toma.' },
      { titulo: 'Matriz EPA anti-inflamatoria',
        texto: 'Con una concentración potente del 30% de EPA, se encarga de apagar la inflamación sistémica tras el entrenamiento duro, reduciendo el dolor muscular y protegiendo el desgaste de rodillas y hombros.' },
      { titulo: 'Matriz DHA para el cerebro',
        texto: 'Aporta un 22% de DHA puro, combustible esencial para el sistema nervioso. Maximiza la concentración y la nitidez mental, tanto para una rutina laboral exigente como para la conexión mente-músculo al entrenar.' }
    ],
    galeria: [
      'assets/img/products/nutricional/gold-omega-3-sport.jpg'
    ],
    nutricional: {
      porcion: '1 cápsula por día, con una comida',
      columnas: ['Por porción (1 cápsula)'],
      filas: [
        ['Grasas (aceite de pescado), de las cuales:',   '1000 mg'],
        ['Ácido eicosapentaenoico 33% EPA',              '330 mg'],
        ['Ácido docosahexaenoico 22% DHA',               '220 mg'],
        ['Otros ácidos grasos omega-3 10%',              '100 mg'],
        ['Vitamina E',                                   '12 mg (100 %*)']
      ],
      nota: 'Contiene pescado (anchoa y sardinela) y puede contener soja. La cápsula es de gelatina: no apta para vegetarianos. Si tomás anticoagulantes o tenés una cirugía programada, consultá antes.'
    }
  },

  /* ---------------------------------------------------------------- 10 */
  'arthroblock-forte': {
    formato: 'Cápsulas',
    presentacion: 'Caja de 60 cápsulas',
    porcionesPorEnvase: '30 tomas',
    codigo: '5901330055270',
    /* Diferenciales del catálogo oficial (p20).
       Texto aprobado por marketing: no reescribir. */
    diferenciales: [
      { titulo: 'Dúo regenerador',
        texto: 'Aporta los verdaderos "ladrillos del cartílago" usando exclusivamente glucosamina y condroitina en forma de sulfatos. Esta estructura química superior, a diferencia del HCl barato, es la única validada médicamente para detener el desgaste y reconstruir el tejido dañado.' },
      { titulo: 'Lubricación hidráulica',
        texto: 'Provee el "aceite para tus engranajes" mediante una dosis alta de ácido hialurónico diseñada para densificar el líquido sinovial. Reduce la fricción "hueso con hueso" en rodillas y codos.' },
      { titulo: 'Complejo anti-dolor natural',
        texto: 'Apaga el fuego de la inflamación sin fármacos mediante una matriz de Boswellia serrata y jengibre. Estos extractos reducen el dolor y la hinchazón post-entrenamiento, permitiendo movilidad inmediata.' },
      { titulo: 'Tecnología Albion® y PureWay-C®',
        texto: 'Garantiza una estructura sólida gracias al manganeso quelado (Albion®) y a la vitamina C patentada. Estimulan al cuerpo a fabricar su propio colágeno fuerte y tendones resistentes.' }
    ],
    galeria: [
      'assets/img/products/nutricional/arthroblock-forte.jpg'
    ],
    nutricional: {
      porcion: 'Según indicación del envase, con una comida',
      columnas: ['Por porción (2 cápsulas)'],
      filas: [
        ['Sulfato de glucosamina 2KCl (del cual sulfato de glucosamina)',   '1000 mg (750 mg)'],
        ['Sulfato de condroitina',                                          '200 mg'],
        ['Ácido hialurónico',                                               '50 mg'],
        ['Extracto de Boswellia serrata (60 % de ácido boswélico)',         '100 mg'],
        ['Extracto de jengibre (5 % de gingeroles)',                        '100 mg'],
        ['Vitamina C',                                                      '60 mg (75 %*)'],
        ['Manganeso (Albion)',                                              '1,8 mg (90 %*)']
      ],
      nota: 'Contiene crustáceos: la glucosamina deriva de crustáceos. La cápsula es de gelatina, así que no es apta para vegetarianos ni veganos. Si tomás anticoagulantes, consultá antes: la glucosamina y el jengibre pueden potenciarlos.'
    }
  }

};


/* ==========================================================================
   PRECAUCIONES Y CONTRAINDICACIONES POR PRODUCTO
   --------------------------------------------------------------------------
   Agregado el 8/10/2026, con autorización de Facu, a partir de las fichas
   técnicas que mandó Martín (Drive: Fichas Técnicas Nutricionistas).

   POR QUÉ ESTÁN ACÁ Y NO EN LA NOTA DE LA TABLA
   La nota al pie de la tabla nutricional es letra chica: sirve para el
   alérgeno, que es un dato de etiqueta. Esto es otra cosa. Son motivos
   concretos por los que una persona puede no tener que tomar el producto, y
   enterrarlos en un renglón gris sería ponerlos para cubrirse, no para que
   se lean. Van en su propio acordeón, al lado de la ficha técnica.

   CÓMO ESTÁN ESCRITAS
   Los documentos originales están dirigidos a nutricionistas y usan el
   vocabulario de la consulta. Acá se reescriben para la persona que compra,
   sin perder lo que dicen: si el documento dice "contraindicado", acá dice
   "no lo tomes"; si dice "evaluar junto al médico tratante", acá dice
   "consultá antes". Lo que no se hace es suavizar: un producto que no va en
   el embarazo no puede quedar como "consultá con tu médico".

   NINGUNA REEMPLAZA AL MÉDICO, y el sitio lo dice al pie del bloque.
   ========================================================================== */
const VITALICA_PRECAUCIONES = {

  'whey-protein-complex': [
    'Si tenés diabetes, el fabricante indica que este producto no es adecuado para vos: lleva fructosa.',
    'No lo tomes si tenés alergia a la proteína de la leche o a la soja.',
    'Si sos alérgico al maní, evitá el sabor Peanut Butter y revisá la etiqueta del sabor que elijas.',
    'Si tenés una enfermedad renal diagnosticada, consultá con tu médico antes de aumentar la proteína.'
  ],

  'pure-whey-isolate-95': [
    'No es apto si tenés alergia a la proteína de la leche de vaca. Ojo: no es lo mismo que la intolerancia a la lactosa.',
    'Tampoco es apto en galactosemia.',
    'No es un producto libre de lactosa certificado: conserva una cantidad muy baja, pero la conserva.'
  ],

  'veggie-protein-complex': [
    'Lleva xilitol. Arriba de 20 a 30 g por día puede dar hinchazón o efecto laxante: empezá con media porción los primeros días.',
    'El xilitol es tóxico para los perros, incluso en poca cantidad. Tené cuidado si hay mascotas en casa.',
    'Si tenés intestino irritable o estás con una dieta baja en FODMAP, probá la tolerancia antes de sumarlo a diario.',
    'En embarazo y lactancia, consultá antes como con cualquier suplemento.'
  ],

  'amino-eaa-xplode': [
    'No lo tomes si tenés fenilcetonuria: la fórmula lleva fenilalanina libre.',
    'No es apto si tenés alergia a la proteína de la leche, porque lleva hidrolizado de suero. Tampoco para veganos.',
    'No está indicado en el embarazo, la lactancia ni en menores de 18 años.',
    'Si tenés una enfermedad del hígado o del riñón, consultá antes: es una carga de aminoácidos libres.',
    'Si tenés que cuidar el sodio, cada porción aporta 0,40 g de sal.'
  ],

  'creatine-monohydrate': [
    'Si tenés una enfermedad renal diagnosticada, consultá con tu médico antes de tomarla.',
    'No está indicada en niños ni adolescentes. En embarazo y lactancia, consultá antes.',
    'Importante para tus análisis: la creatina eleva la creatinina en sangre sin que haya ningún problema renal. Avisale al médico que la estás tomando, o suspendela unos días antes del análisis, para que no se interprete mal.',
    'Tomá suficiente agua mientras la uses, sobre todo si tomás diuréticos.'
  ],

  'beta-alanina-xplode': [
    'El hormigueo en cara, cuello o manos a los 15 o 20 minutos es un efecto conocido de la beta-alanina: pasa solo en menos de una hora y no es una reacción alérgica. Repartir la dosis en varias tomas lo reduce bastante.',
    'No está recomendado en niños, adolescentes, embarazo ni lactancia.',
    'Si tenés que cuidar el sodio, considerá el bicarbonato que aporta, sobre todo con tres medidas por día.',
    'Si tenés una enfermedad renal o alguna alteración del fósforo, consultá antes.'
  ],

  'redweiler': [
    'Contiene cafeína: 100 mg en la dosis de 6 g, 200 mg en la de 12 g y 300 mg en la de 18 g. El límite diario recomendado para un adulto es 400 mg contando todo: café, mate, té y energizantes.',
    'No lo tomes si estás embarazada, amamantando o si tenés menos de 18 años.',
    'Si tenés presión alta sin controlar, arritmia o cualquier problema del corazón, no lo tomes sin hablar antes con tu cardiólogo.',
    'Si tenés ansiedad, insomnio o ataques de pánico, la cafeína y la tirosina pueden empeorarlo.',
    'No lo combines con otros estimulantes. Hay interacción con algunos antibióticos, con la teofilina y con los anticonceptivos orales.',
    'Cortalo al menos 8 horas antes de dormir. Si entrenás de noche, conviene buscar algo sin estimulantes.',
    'Si tenés reflujo o gastritis, la cayena y la pimienta pueden molestarte.'
  ],

  'knockout-2': [
    'Contiene 200 mg de cafeína por dosis. La etiqueta indica no tomarlo junto con café u otras fuentes de cafeína. El límite diario para un adulto es 400 mg contando todo.',
    'No lo tomes si estás embarazada, amamantando o si tenés menos de 18 años.',
    'Si tenés presión alta sin controlar, arritmia o cualquier problema del corazón, consultá con tu médico antes.',
    'Si tenés ansiedad o insomnio, evitalo o buscá una alternativa sin estimulantes.',
    'Cortalo al menos 8 horas antes de dormir.',
    'El hormigueo que puede dar es por la beta-alanina: pasa solo y no es alergia.'
  ],

  'iso-plus-powder': [
    'No está indicado si tenés diabetes o alteraciones del azúcar en sangre: la fórmula es mayormente hidratos de absorción rápida.',
    'Tampoco en protocolos de ayuno, por el mismo motivo.',
    'Si tenés hipertensión con restricción estricta de sodio, considerá lo que aporta dentro de tu total del día.',
    'Si tenés una enfermedad renal o alteración del potasio o del fósforo, consultá antes.',
    'Si tenés malabsorción de fructosa, puede caerte mal.'
  ],

  'vitamin-multiple-sport': [
    'No está indicado en niños, en el embarazo, en la lactancia ni si estás buscando un embarazo. El motivo es la vitamina A en forma de retinol.',
    'No lo combines con otros multivitamínicos: se suman los aportes y se puede pasar el techo seguro de vitamina A, hierro, zinc y selenio.',
    'Si tenés hemocromatosis o sobrecarga de hierro, no lo tomes.',
    'Las cápsulas son de gelatina: no es apto para vegetarianos ni veganos.'
  ],

  'vitamin-multiple-sport-40': [
    'No está indicado en niños, en el embarazo, en la lactancia ni si estás buscando un embarazo.',
    'Lleva ashwagandha: no lo tomes si tenés problemas de tiroides o una enfermedad autoinmune, ni junto con sedantes o inmunosupresores. La etiqueta indica además no tomar alcohol durante su uso.',
    'Lleva saw palmetto: puede alterar el resultado del PSA e interferir con tratamientos hormonales. Avisale a tu urólogo.',
    'Lleva vitamina K, que anula el efecto de los anticoagulantes como la warfarina. No lo tomes sin control médico si usás uno.',
    'La vitamina B6 en uso prolongado puede dar hormigueo o adormecimiento. Es reversible al suspender, pero conviene no usarlo de forma indefinida sin reevaluar.',
    'No lo combines con otros multivitamínicos. Las cápsulas son de gelatina.'
  ],

  'gold-omega-3-sport': [
    'No lo tomes si tenés alergia al pescado o a los mariscos.',
    'Si tomás anticoagulantes o antiagregantes (warfarina, aspirina, clopidogrel), consultá antes: en dosis altas el omega 3 alarga el tiempo de sangrado.',
    'Si tenés una cirugía programada, lo habitual es suspenderlo entre 7 y 14 días antes.',
    'En el embarazo y la lactancia el DHA es importante, pero la dosis la tiene que indicar tu médico.',
    'Si el aceite huele rancio, descartá el producto: ese olor indica que se oxidó.',
    'La cápsula es de gelatina: no es apta para vegetarianos.'
  ],

  'arthroblock-forte': [
    'No lo tomes si tenés alergia a los crustáceos: la glucosamina deriva de crustáceos.',
    'Si tomás anticoagulantes, consultá antes. Hay dos motivos: la glucosamina puede potenciar la warfarina y el jengibre afecta la agregación de las plaquetas.',
    'Si tenés diabetes con el azúcar inestable, conviene controlarte las primeras semanas.',
    'No está indicado en el embarazo ni la lactancia.',
    'Si tenés reflujo, gastritis o cálculos en la vesícula, el jengibre puede molestarte: tomalo con las comidas o consultá.',
    'Si tenés una cirugía programada, suspendelo con anticipación por el jengibre.',
    'La cápsula es de gelatina: no es apto para vegetarianos ni veganos.'
  ],

  'flex-xplode': [
    'No lo tomes si tenés alergia a los crustáceos: la glucosamina deriva de crustáceos.',
    'Si tomás anticoagulantes, consultá antes: la glucosamina puede potenciar la warfarina.',
    'No está indicado en el embarazo ni la lactancia.',
    'Si tenés diabetes con el azúcar inestable, conviene controlarte las primeras semanas.',
    'Si tuviste cálculos renales por oxalato, considerá la vitamina C que aporta dentro de tu total diario.'
  ],

  'l-glutamine': [
    'No la tomes si tenés encefalopatía hepática o cirrosis avanzada: la glutamina se transforma en amonio y el hígado comprometido no lo procesa bien.',
    'Si tenés una enfermedad renal, consultá con tu nefrólogo antes.',
    'Si estás en tratamiento oncológico, la indicación la tiene que dar tu equipo médico.',
    'Si tenés epilepsia o tomás anticonvulsivantes, consultá antes.',
    'No está indicada en niños ni adolescentes. En embarazo y lactancia, consultá antes.'
  ],

  'collagen': [
    'No lo tomes si tenés alergia al pescado: el colágeno es marino.',
    'No está indicado en el embarazo ni la lactancia, por la vitamina A en forma de retinol.',
    'Algunas versiones llevan ashwagandha: si tenés problemas de tiroides o una enfermedad autoinmune, revisá el envase antes.',
    'Si ya tomás otro producto con retinol (multivitamínico, aceite de hígado de bacalao, retinoides), sumá los aportes antes de agregarlo.',
    'Si tuviste cálculos renales por oxalato, considerá los 160 mg de vitamina C dentro de tu total diario.'
  ]

};

/* ============================================================================
   CAMBIOS DEL PANEL  ·  04/11/2026
   ----------------------------------------------------------------------------
   Esto tiene que vivir ACA y no en data.js, por el orden de carga: las paginas
   piden data.js antes que este archivo, y aplicarOverrides() corre al final de
   data.js, cuando VITALICA_FICHAS_TECNICAS y VITALICA_PRECAUCIONES todavia no
   existen. Aplicado alla, no haria nada y nadie se daria cuenta.

   Las dos capas van en el mismo orden que en data.js: primero lo publicado,
   despues el borrador de quien esta editando, que va encima.

   Si llega vacio se deja lo de fabrica. En las advertencias de salud esa
   guardia importa mas que en ningun otro lado: un error en el camino no puede
   dejar un producto sin sus contraindicaciones.
   ========================================================================== */
(function aplicarCambiosDelPanelEnLasFichas() {
  function aplicar(ov) {
    if (!ov || typeof ov !== 'object') return;

    if (ov.precauciones && typeof ov.precauciones === 'object' &&
        Object.keys(ov.precauciones).length) {
      Object.keys(ov.precauciones).forEach(function (id) {
        var l = ov.precauciones[id];
        if (Array.isArray(l)) VITALICA_PRECAUCIONES[id] = l.slice();
      });
    }

    if (ov.fichasTecnicas && typeof ov.fichasTecnicas === 'object' &&
        Object.keys(ov.fichasTecnicas).length) {
      Object.keys(ov.fichasTecnicas).forEach(function (id) {
        var f = ov.fichasTecnicas[id];
        if (!f || typeof f !== 'object') return;
        var n = f.nutricional || {};
        VITALICA_FICHAS_TECNICAS[id] = {
          formato:            String(f.formato || ''),
          presentacion:       String(f.presentacion || ''),
          porcionesPorEnvase: String(f.porcionesPorEnvase || ''),
          codigo:             String(f.codigo || ''),
          diferenciales:      Array.isArray(f.diferenciales) ? f.diferenciales.slice() : [],
          galeria:            Array.isArray(f.galeria) ? f.galeria.slice() : [],
          nutricional: {
            porcion:  String(n.porcion || ''),
            columnas: Array.isArray(n.columnas) ? n.columnas.slice() : [],
            filas:    Array.isArray(n.filas) ? n.filas.slice() : [],
            nota:     String(n.nota || '')
          }
        };
      });
    }
  }

  try { aplicar(window.VITALICA_OVERRIDES); } catch (e) {}
  var borrador = null;
  try { borrador = JSON.parse(localStorage.getItem('vitalica_overrides')); }
  catch (e) { borrador = null; }
  try { aplicar(borrador); } catch (e) {}
})();
