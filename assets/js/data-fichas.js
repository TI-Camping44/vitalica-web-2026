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
    porcionesPorEnvase: '20 medidas (700 g) · 67 medidas (2.270 g)',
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
      ]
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
      ]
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
      ]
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
    galeria: [
      'assets/img/products/nutricional/pure-whey-isolate-95.jpg',
      'assets/img/products/galeria/pure-whey-isolate-95-1.jpg',
      'assets/img/products/galeria/pure-whey-isolate-95-2.jpg'
    ],
    nutricional: {
      porcion: '35 g (1 medidor) en 115–150 ml de agua',
      columnas: ['Por porción (35 g)'],
      filas: [
        ['Energía',                                '516 kJ / 123 kcal'],
        ['Grasas (de las cuales saturadas)',       'menos de 0,5 g (0,2 g)'],
        ['Carbohidratos (de los cuales azúcares)', 'menos de 0,5 g (menos de 0,5 g)'],
        ['Fibra alimentaria',                      '0 g'],
        ['Proteínas',                              '30 g'],
        ['Sal',                                    '0,29 g'],
        ['Vitamina A',                             '42 µg'],
        ['Vitamina D',                             '0,26 µg'],
        ['Vitamina E',                             '0,63 mg']
      ],
      nota: 'Valores de la etiqueta del envase, para una porción preparada con agua.'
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
    porcionesPorEnvase: '40 porciones de 13 g',
    codigo: '',   // tres sabores: ver VITALICA_VARIANTES en data.js
    diferenciales: [
      { titulo: 'Los nueve esenciales, no solo los BCAA',
        texto: 'Muchos productos traen tres aminoácidos. Este trae los nueve que el cuerpo no sabe fabricar, con la matriz de BCAA adentro.' },
      { titulo: '9.370 mg de aminoácidos por porción',
        texto: 'De los cuales 6.360 mg son la matriz de esenciales, encabezada por 1.560 mg de leucina.' },
      { titulo: 'Para tomar mientras entrenás',
        texto: 'Se disuelve rápido y cae liviano: menos de 0,5 g de carbohidratos y de grasa por porción.' },
      { titulo: 'Con niacina y vitamina B6',
        texto: 'Las dos contribuyen a reducir el cansancio y la fatiga, y a un metabolismo energético normal.' }
    ],
    galeria: [
      'assets/img/products/nutricional/amino-eaa-xplode.jpg',
      'assets/img/products/galeria/amino-eaa-xplode-1.jpg'
    ],
    nutricional: {
      porcion: '13 g en 300–400 ml de agua',
      columnas: ['Por porción (13 g)'],
      filas: [
        ['Energía',                                '216 kJ / 51 kcal'],
        ['Grasas (de las cuales saturadas)',       'menos de 0,5 g (menos de 0,1 g)'],
        ['Carbohidratos (de los cuales azúcares)', 'menos de 0,5 g (menos de 0,5 g)'],
        ['Proteínas',                              '8,0 g'],
        ['Sal',                                    '0,25 g'],
        ['Niacina',                                '4,8 mg'],
        ['Vitamina B6',                            '0,5 mg'],
        ['Aminoácidos totales',                    '9.370 mg'],
        ['— de los cuales matriz EAA',             '6.360 mg'],
        ['— L-leucina',                            '1.560 mg'],
        ['— L-lisina',                             '1.200 mg'],
        ['— L-valina',                             '1.040 mg'],
        ['— L-isoleucina',                         '800 mg']
      ],
      nota: 'Valores de la etiqueta del envase.'
    }
  },

  'veggie-protein-complex': {
    formato: 'Polvo',
    presentacion: 'Bolsa de 500 g',
    porcionesPorEnvase: '17 porciones de 28 g',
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
      nota: 'Valores de la etiqueta del envase, para una porción preparada con agua.'
    }
  },

  'flex-xplode': {
    formato: 'Polvo',
    presentacion: 'Pote de 360 g',
    porcionesPorEnvase: '25 porciones',
    codigo: '',   // dos sabores: ver VITALICA_VARIANTES en data.js
    diferenciales: [
      { titulo: 'MSM en dosis alta',
        texto: 'Metilsulfonilmetano, el ingrediente central de la fórmula, en cantidad que una cápsula no permitiría.' },
      { titulo: 'Ácido boswélico',
        texto: 'Extracto de boswellia, usado desde hace siglos para las articulaciones.' },
      { titulo: 'Colágeno Duoform',
        texto: 'Dos formas de colágeno en la misma fórmula, para cartílago y huesos.' },
      { titulo: 'En polvo, no en cápsula',
        texto: 'Se absorbe antes y permite llegar a dosis que en cápsulas serían seis o siete por día.' }
    ],
    galeria: []
  },

  'l-glutamine': {
    formato: 'Polvo micronizado',
    presentacion: 'Pote de 250 g',
    porcionesPorEnvase: '60 porciones',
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
      columnas: ['Por porción (4 g)', 'Por 3 porciones (12 g)'],
      filas: [
        ['L-glutamina', '4 g', '12 g']
      ],
      nota: 'La etiqueta declara únicamente el aporte de L-glutamina, porque el producto es L-glutamina pura.'
    }
  },

  'collagen': {
    formato: 'Polvo saborizado',
    presentacion: 'Pote de 240 g',
    porcionesPorEnvase: '30 porciones de 8 g',
    codigo: '',   // dos sabores: ver VITALICA_VARIANTES en data.js
    diferenciales: [
      { titulo: '5.000 mg de colágeno marino',
        texto: 'Por porción, de pescado. Es la dosis que usan los estudios, no una pizca para poder nombrarlo en la etiqueta.' },
      { titulo: '10 mg de ácido hialurónico',
        texto: 'En la misma toma, sin tener que sumar otro producto.' },
      { titulo: 'Con vitamina C',
        texto: 'El cuerpo la necesita para fabricar su propio colágeno: sin ella, el que tomás rinde menos.' },
      { titulo: 'Se toma como bebida',
        texto: 'Saborizado, disuelto en agua. Más fácil de sostener en el tiempo que una cápsula más.' }
    ],
    galeria: []
  },

  /* ------------------------------------------------------- SOBRES
     El campo 'formato' dice "Sachet" a propósito: de ahí sale el filtro nuevo
     de la página de productos, que pregunta por sachet ANTES que por polvo
     justamente porque adentro del sobre también hay polvo.

     LAS TABLAS SON LAS DEL PRODUCTO GRANDE, y eso no es pereza: el sobre
     trae exactamente una porción del mismo polvo, y la porción de la tabla
     del envase grande es del mismo tamaño que el sobre (35 g, 35 g y 28 g).
     No hay nada que recalcular.
     Iso Plus es la excepción y por eso va sin tabla: su envase grande está
     medido por porción de 17,5 g y el sobre trae 35 g. Doblar los números a
     mano sería inventar, aunque la cuenta parezca obvia. */
  'whey-protein-complex-sachet': {
    formato: 'Sachet de polvo',
    presentacion: 'Sobre de 35 g (37 g en Doble Chocolate)',
    porcionesPorEnvase: '1 porción',
    codigo: '',   // cinco sabores: ver VITALICA_VARIANTES en data.js
    diferenciales: [
      { titulo: 'La misma fórmula del pote',
        texto: 'No es una versión económica ni reducida: es el mismo Whey Protein Complex 100% en otro envase.' },
      { titulo: 'Para probar antes de comprar',
        texto: 'Cinco sabores a 20.000 cada uno, en vez de jugarse 330.000 a un sabor que no conocés.' },
      { titulo: 'Para llevar',
        texto: 'Entra en el bolso o la mochila, y no hay que llevar medidor.' }
    ],
    galeria: [],
    nutricional: {
      porcion: 'Un sobre (35 g) en 250–300 ml de agua o leche',
      columnas: ['Por sobre (35 g)'],
      filas: [
        ['Energía',                                '566 kJ / 134 kcal'],
        ['Grasas (de las cuales saturadas)',       '1,5 g (menos de 0,5 g)'],
        ['Carbohidratos (de los cuales azúcares)', '3,9 g (1,4 g)'],
        ['Proteínas',                              '26 g'],
        ['Sal',                                    '0,30 g']
      ],
      nota: 'Valores del sobre de 35 g. El de Doble Chocolate trae 37 g, así que sus valores son algo mayores.'
    }
  },

  'pure-whey-isolate-95-sachet': {
    formato: 'Sachet de polvo',
    presentacion: 'Sobre de 35 g',
    porcionesPorEnvase: '1 porción',
    codigo: '',   // dos sabores: ver VITALICA_VARIANTES en data.js
    diferenciales: [
      { titulo: 'Aislado puro en una porción',
        texto: '30 g de proteína por sobre, con menos de 0,5 g de carbohidratos y de grasa.' },
      { titulo: 'La forma barata de probarlo',
        texto: 'El envase de 600 g es el más caro del catálogo. Un sobre cuesta 30.000.' }
    ],
    galeria: [],
    nutricional: {
      porcion: 'Un sobre (35 g) en 115–150 ml de agua',
      columnas: ['Por sobre (35 g)'],
      filas: [
        ['Energía',                                '516 kJ / 123 kcal'],
        ['Grasas (de las cuales saturadas)',       'menos de 0,5 g (0,2 g)'],
        ['Carbohidratos (de los cuales azúcares)', 'menos de 0,5 g (menos de 0,5 g)'],
        ['Fibra alimentaria',                      '0 g'],
        ['Proteínas',                              '30 g'],
        ['Sal',                                    '0,29 g']
      ],
      nota: 'Mismos valores que el envase de 600 g: el sobre trae exactamente una porción.'
    }
  },

  'veggie-protein-complex-sachet': {
    formato: 'Sachet de polvo',
    presentacion: 'Sobre de 28 g',
    porcionesPorEnvase: '1 porción',
    codigo: '5901330086700',
    diferenciales: [
      { titulo: 'Proteína vegetal en una porción',
        texto: '20 g de proteína de arveja, calabaza y arroz, sin nada de origen animal.' },
      { titulo: 'La proteína vegetal tiene sabor propio',
        texto: 'Conviene probarla en un sobre antes de comprometerse con 500 g.' }
    ],
    galeria: [],
    nutricional: {
      porcion: 'Un sobre (28 g) en 200–300 ml de agua',
      columnas: ['Por sobre (28 g)'],
      filas: [
        ['Energía',                                '454 kJ / 109 kcal'],
        ['Grasas (de las cuales saturadas)',       '1,7 g (0,2 g)'],
        ['Carbohidratos (de los cuales azúcares)', '3,1 g (menos de 0,5 g)'],
        ['Fibra alimentaria',                      '0,5 g'],
        ['Proteínas',                              '20 g'],
        ['Sal',                                    '0,50 g']
      ],
      nota: 'Mismos valores que la bolsa de 500 g: el sobre trae exactamente una porción.'
    }
  },

  'iso-plus-sachet': {
    formato: 'Sachet de polvo',
    presentacion: 'Sobre de 35 g',
    porcionesPorEnvase: '1 porción, para 500 ml',
    codigo: '',   // dos sabores: ver VITALICA_VARIANTES en data.js
    diferenciales: [
      { titulo: 'Un sobre, una botella',
        texto: 'Se abre y se disuelve en medio litro. No hay que llevar medidor ni calcular nada.' },
      { titulo: 'Entra en el bolsillo',
        texto: 'Pensado para la carrera o la salida larga, donde el pote no va.' },
      { titulo: 'Con L-carnitina',
        texto: 'Misma fórmula que el envase grande: electrolitos, vitaminas y L-carnitina.' }
    ],
    galeria: []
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
      ]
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
      ]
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
      ]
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
      nota: 'Contiene pescado.'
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
      ]
    }
  }

};
