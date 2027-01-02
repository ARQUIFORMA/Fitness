// Qué es cada ejercicio, cómo se hace y los errores frecuentes. Son pautas habituales de
// entrenadores, no salen de un estudio concreto. Cada línea: figura, qué es, pasos, errores, nota.
const H = {
  // Pecho
  'Press banca': ['press-banca', 'Empujar una barra tumbado en un banco. Pecho, hombro y tríceps.', 'Junta las escápulas y apoya bien los pies|Baja la barra controlada a la parte baja del pecho|Empuja arriba sin despegar la cadera', 'Rebotar la barra en el pecho|Abrir los codos en cruz'],
  'Press plano mancuernas': ['press-banca', 'Press tumbado con mancuernas: cada brazo trabaja solo.', 'Empieza con las mancuernas sobre el pecho|Baja con los codos a unos 45–70 grados del tronco|Empuja arriba sin chocarlas', 'Bajar sin control|Soltar las escápulas'],
  'Press inclinado mancuernas': ['press-inclinado', 'Press en banco inclinado con mancuernas. Parte alta del pecho y hombro.', 'Banco a unos 30 grados, escápulas juntas|Baja a los lados del pecho, codos algo cerrados|Sube acercándolas sin chocarlas', 'Inclinar mucho el banco (pasa a hombro)|Arquear la espalda'],
  'Press inclinado con barra': ['press-inclinado', 'Press con barra en banco inclinado. Pecho alto, hombro y tríceps.', 'Banco a unos 30 grados, ojos bajo la barra|Baja hacia la parte alta del pecho|Empuja recto arriba', 'Bajar hacia el cuello|Muñecas dobladas atrás'],
  'Press de pecho en máquina': ['press-maquina', 'Empujar los agarres sentado, guiado. Pecho y tríceps; fácil de controlar.', 'Asiento con los agarres a la altura del pecho|Espalda apoyada y hombros atrás|Empuja y vuelve despacio', 'Despegar la espalda|Bloquear los codos de golpe'],
  'Flexiones': ['flexiones', 'Empujar el suelo con el cuerpo recto. Pecho, hombro, tríceps y abdomen.', 'Manos algo más abiertas que los hombros|Cuerpo en línea de cabeza a talones|Baja el pecho casi al suelo y empuja', 'Hundir la cadera|Bajar solo la cabeza'],
  'Flexiones inclinadas': ['flexion-inclinada', 'Flexiones con las manos en un banco o mesa: más fáciles que en el suelo.', 'Apoyo firme que no se mueva|Cuerpo recto|Pecho hacia el borde y empuja', 'Cadera atrás o hundida|Apoyo que resbala'],
  'Flexiones declinadas': ['flexion-declinada', 'Flexiones con los pies en alto: más duras, más hombro y pecho alto.', 'Pies en un banco, manos en el suelo|Aprieta abdomen y glúteos|Baja controlando y empuja', 'Arquear la zona lumbar|Forzar el cuello mirando al frente'],
  'Flexiones diamante': ['flexiones', 'Flexiones con las manos juntas: más tríceps.', 'Índices y pulgares casi tocándose bajo el pecho|Codos pegados al cuerpo|Baja y empuja con el cuerpo recto', 'Abrir los codos|Hundir la cadera'],
  'Flexiones contra la pared': ['flexion-pared', 'Flexiones de pie contra la pared, muy suaves. Para calentar.', 'Manos en la pared a la altura del pecho|Pies un paso atrás, cuerpo recto|Acerca el pecho y empuja', 'Sacar la cadera atrás|Encoger los hombros'],
  'Fondos en paralelas': ['fondos', 'Bajar y subir apoyado en dos barras. Pecho, tríceps y hombro.', 'Brazos estirados, hombros lejos de las orejas|Baja hasta el brazo casi paralelo al suelo|Empuja hasta arriba', 'Bajar más de lo que el hombro tolera|Encoger los hombros'],
  'Fondos en banco': ['fondos-banco', 'Fondos con las manos en un banco detrás. Tríceps.', 'Manos al borde, dedos adelante|Baja llevando los codos atrás, pegado al banco|Empuja hasta estirar', 'Alejar la cadera del banco|Bajar demasiado y cargar el hombro'],
  'Cruce de poleas': ['cruce', 'Juntar las manos desde dos poleas altas. Aísla el pecho.', 'Un pie adelante y tronco algo inclinado|Codos un poco doblados y fijos|Junta las manos delante y vuelve despacio', 'Doblar y estirar los codos|Dejar que el peso tire de golpe'],
  'Aperturas con mancuernas': ['aperturas', 'Tumbado, abrir y cerrar los brazos. Estira y aprieta el pecho.', 'Codos algo doblados y fijos|Abre hasta notar el estiramiento, sin forzar|Cierra como abrazando', 'Bajar demasiado con mucho peso|Estirar del todo los codos', 'La figura se ve desde los pies del banco.'],
  'Pec deck': ['pecdeck', 'Máquina para juntar los brazos delante del pecho.', 'Espalda apoyada, codos a la altura del pecho|Junta despacio y aprieta un segundo|Abre solo hasta donde el hombro esté cómodo', 'Despegar la espalda|Abrir de más', 'La figura se ve de frente.'],

  // Espalda
  'Dominadas': ['dominadas', 'Subir el cuerpo colgado de una barra. Espalda y bíceps.', 'Cuélgate con los brazos estirados|Baja los hombros y lleva los codos a las costillas|Pasa la barbilla y baja despacio', 'Balancearte para subir|Quedarte a medias'],
  'Dominadas asistidas': ['dominadas', 'Dominadas con ayuda de máquina o banda, para aprender el gesto.', 'Elige la ayuda que te deje hacerlas limpias|Baja hasta estirar los brazos|Sube hasta pasar la barbilla', 'Depender siempre de mucha ayuda|Encoger los hombros'],
  'Jalón al pecho': ['jalon', 'Tirar de una barra desde arriba, sentado. Espalda y bíceps.', 'Muslos sujetos, manos algo más abiertas que los hombros|Lleva la barra a la parte alta del pecho, codos abajo|Sube despacio hasta estirar', 'Tirar por detrás de la nuca|Echarte muy atrás'],
  'Remo con barra': ['remo', 'Tirar de la barra con el tronco inclinado. Toda la espalda.', 'Inclina el tronco desde la cadera, rodillas algo dobladas|Tira hacia el abdomen con los codos atrás|Baja controlando', 'Levantar el tronco para coger impulso|Redondear la espalda'],
  'Remo con mancuerna': ['remo', 'Remo a un brazo apoyado en un banco.', 'Mano y rodilla en el banco, espalda plana|Lleva la mancuerna hacia la cadera|Baja hasta estirar el brazo', 'Girar el tronco|Subir el hombro a la oreja'],
  'Remo en polea': ['remo-sentado', 'Remo sentado tirando de un cable. Espalda media.', 'Pies apoyados y espalda recta|Tira al abdomen juntando las escápulas|Estira los brazos despacio', 'Balancear el tronco|Redondear la espalda al volver'],
  'Remo en máquina': ['remo-sentado', 'Remo guiado, fácil de controlar.', 'Ajusta asiento y apoyo del pecho|Tira con los codos cerca del cuerpo|Vuelve despacio', 'Despegar el pecho del apoyo|Usar impulso'],
  'Remo invertido': ['remo-invertido', 'Subir el cuerpo bajo una barra baja, talones en el suelo. Cuanto más tumbado, más difícil.', 'Cuerpo recto como en plancha|Lleva el pecho a la barra|Baja hasta estirar los brazos', 'Hundir la cadera|Usar algo que se pueda mover'],
  'Remo con banda': ['remo-banda', 'Remo de pie con goma elástica.', 'Ancla la banda a la altura del pecho en algo firme|Tira con los codos atrás y junta las escápulas|Vuelve despacio', 'Anclaje que se pueda soltar|Subir los hombros'],
  'Pullover en polea': ['pullover', 'Bajar la barra con los brazos casi rectos. Aísla la espalda ancha.', 'Tronco algo inclinado, codos fijos|Baja la barra hasta los muslos|Sube despacio', 'Doblar los codos|Mover el tronco'],
  'Superman': ['superman', 'Boca abajo, levantar brazos y piernas. Zona lumbar y glúteo.', 'Mira al suelo|Sube poco brazos y piernas apretando glúteo|Aguanta respirando y baja', 'Subir mucho y doblar la zona lumbar|Levantar la cabeza'],
  'Junta las escápulas y suelta': [null, 'Juntar las paletas de la espalda sin subir los hombros.', 'Brazos relajados|Lleva las escápulas atrás y juntas|Aguanta 2 segundos y suelta', 'Encoger los hombros|Arquear la zona lumbar'],

  // Hombro
  'Press militar': ['press-militar', 'De pie, empujar la barra desde los hombros hasta arriba. Hombro, tríceps y abdomen.', 'Aprieta glúteos y abdomen|Sube la barra recta apartando la cabeza|Termina con la barra sobre la coronilla', 'Arquear la espalda|Ayudarte con las piernas'],
  'Press de hombros mancuernas': ['press-militar', 'Press sobre la cabeza con mancuernas, sentado o de pie.', 'Mancuernas a la altura de las orejas|Empuja arriba sin arquear|Baja hasta la barbilla', 'Arquear la zona lumbar|Chocarlas arriba'],
  'Press de hombros en máquina': ['press-militar', 'Press sobre la cabeza guiado.', 'Agarres a la altura del hombro|Empuja sin bloquear de golpe|Baja despacio', 'Despegar la espalda|Bajar más de lo cómodo'],
  'Press Arnold': ['press-militar', 'Press con mancuernas girando las muñecas al subir.', 'Empieza con las palmas hacia ti|Gira mientras empujas arriba|Deshaz el giro al bajar', 'Girar sin control con mucho peso|Arquear la espalda'],
  'Elevaciones laterales': ['laterales', 'Subir los brazos a los lados. Hombro lateral.', 'Peso ligero, codos un poco doblados|Sube hasta la altura del hombro|Baja despacio', 'Balancear el cuerpo|Pasar del hombro encogiendo el cuello', 'La figura se ve de frente.'],
  'Elevaciones laterales en polea': ['laterales', 'Elevación lateral con cable.', 'De lado a la polea baja|Sube el brazo hasta el hombro|Baja controlando', 'Girar el tronco|Usar demasiado peso', 'La figura se ve de frente.'],
  'Elevaciones frontales': ['frontales', 'Subir el peso por delante. Parte delantera del hombro.', 'Brazos casi rectos|Sube hasta la altura de los ojos como mucho|Baja despacio', 'Coger impulso con la espalda|Demasiado peso'],
  'Pájaros': ['laterales', 'Con el tronco inclinado, abrir los brazos. Parte de atrás del hombro.', 'Inclina el tronco con la espalda recta|Abre los brazos con los codos algo doblados|Baja despacio', 'Levantar el tronco|Tirar con mucho peso', 'La figura muestra los brazos de frente; tú vas inclinado hacia delante.'],
  'Face pull': ['face-pull', 'Tirar de una cuerda hacia la cara. Parte de atrás del hombro.', 'Polea a la altura de la cara|Tira separando las manos, codos altos|Vuelve despacio', 'Bajar los codos|Echarte atrás'],
  'Flexiones pica': ['pica', 'Flexiones con la cadera alta: empuje de hombro sin pesas.', 'Cuerpo en V invertida|Baja la cabeza por delante de las manos|Empuja arriba', 'Bajar la cadera|Abrir mucho los codos'],

  // Brazos
  'Curl con barra': ['curl', 'Doblar los codos con una barra. Bíceps.', 'Codos pegados al costado|Sube sin mover los hombros|Baja hasta casi estirar', 'Balancear la espalda|Adelantar los codos'],
  'Curl de bíceps': ['curl', 'Curl con mancuernas. Bíceps.', 'Palmas al frente o girando al subir|Codos quietos|Baja despacio', 'Usar impulso|No bajar del todo'],
  'Curl martillo': ['curl', 'Curl con las palmas mirándose. Bíceps y antebrazo.', 'Mancuernas en vertical|Sube sin mover los codos|Baja controlando', 'Balancearte|Llevar los codos adelante'],
  'Curl en polea': ['curl', 'Curl con cable, con tensión todo el recorrido.', 'De frente a la polea baja|Dobla los codos sin moverlos|Estira despacio', 'Echarte atrás|Doblar las muñecas'],
  'Curl predicador': ['curl', 'Curl con los brazos apoyados en un banco inclinado.', 'Axilas en el borde del apoyo|Baja sin estirar de golpe|Sube sin despegar los brazos', 'Soltar el peso al bajar|Levantarte del asiento', 'En el tuyo, los brazos van apoyados delante.'],
  'Curl inclinado mancuernas': ['curl', 'Curl reclinado en banco inclinado: estira más el bíceps.', 'Brazos colgando por detrás del cuerpo|Sube sin adelantar los codos|Baja hasta estirar', 'Adelantar los hombros|Demasiado peso', 'En el tuyo, vas sentado y reclinado.'],
  'Curl con banda': ['curl', 'Curl pisando una goma elástica.', 'Pisa la banda|Codos pegados y sube|Baja despacio', 'Soltar de golpe|Balancearte'],
  'Press cerrado': ['press-banca', 'Press banca con las manos a la anchura de los hombros. Tríceps.', 'Agarre a la anchura de los hombros, no más junto|Codos cerca del cuerpo|Baja a la parte baja del pecho y empuja', 'Manos demasiado juntas (cargan la muñeca)|Abrir los codos'],
  'Extensión de tríceps': ['triceps', 'Estirar los codos hacia abajo en la polea.', 'Codos pegados al costado|Estira del todo|Vuelve hasta 90 grados', 'Mover los codos|Echar el cuerpo encima'],
  'Press francés': ['frances', 'Tumbado, doblar los codos llevando la barra hacia la cabeza. Tríceps.', 'Brazos verticales|Dobla solo los codos hacia la frente|Estira sin moverlos de sitio', 'Abrir los codos|Bajar sin control sobre la cara'],
  'Extensión sobre la cabeza': ['sobre-cabeza', 'Estirar los codos con el peso tras la cabeza. Tríceps.', 'Codos apuntando al techo|Baja el peso tras la nuca|Estira arriba', 'Arquear la espalda|Abrir los codos'],
  'Patada de tríceps': ['patada', 'Con el tronco inclinado, estirar el brazo hacia atrás.', 'Brazo pegado al costado, paralelo al suelo|Estira el codo del todo|Vuelve sin mover el brazo', 'Balancear el brazo|Demasiado peso'],

  // Pierna
  'Sentadilla': ['sentadilla', 'Bajar y subir con la barra en la espalda. Pierna y glúteo: la base.', 'Pies al ancho de los hombros y coge aire|Cadera atrás y rodillas hacia las puntas|Sube empujando el suelo', 'Redondear la espalda|Despegar los talones|Rodillas hacia dentro'],
  'Sentadilla al aire': ['sentadilla-libre', 'Sentadilla sin peso.', 'Pies al ancho de los hombros|Baja como si te sentaras, pecho arriba|Sube apretando glúteo', 'Talones en el aire|Rodillas hacia dentro'],
  'Sentadillas en 1 minuto': ['sentadilla-libre', 'Test: cuántas sentadillas completas haces en 1 minuto.', 'Pies al ancho de los hombros|Baja al menos hasta el paralelo|Sube hasta estirar la cadera', 'Quedarte a medias|Rodillas hacia dentro'],
  'Sentadilla goblet': ['goblet', 'Sentadilla sujetando una pesa al pecho. Ideal para aprender.', 'Pesa pegada al pecho|Baja entre las piernas con el pecho alto|Sube empujando el suelo', 'Alejar la pesa|Redondear la espalda'],
  'Sentadilla frontal': ['frontal', 'Barra delante, sobre los hombros: más cuádriceps y tronco recto.', 'Codos altos|Baja con el tronco recto|Sube sin dejar caer los codos', 'Codos que caen|Inclinarte mucho'],
  'Sentadilla hack': ['sentadilla-libre', 'Sentadilla en máquina con la espalda apoyada.', 'Espalda y cadera pegadas|Baja hasta donde la cadera no se despegue|Empuja sin bloquear las rodillas', 'Despegar la cadera|Rodillas hacia dentro', 'En la máquina, la espalda va en el respaldo.'],
  'Sentadilla isométrica': ['isometrica', 'Aguantar quieto en sentadilla.', 'Espalda recta, muslos casi paralelos|Peso en todo el pie|Aguanta respirando', 'Aguantar la respiración|Rodillas hacia dentro'],
  'Sentadilla búlgara': ['bulgara', 'Sentadilla a una pierna con el pie de atrás en un banco.', 'Colócate un paso largo delante del banco|Baja en vertical|Sube empujando con el pie de delante', 'Pie delantero muy cerca|Rodilla hacia dentro'],
  'Sentadilla pistol': ['pistol', 'Sentadilla a una sola pierna, la otra estirada delante. Avanzada.', 'Brazos delante para equilibrar|Baja controlando|Sube sin rebote', 'Talón despegado|Hacerla sin fuerza suficiente (empieza agarrado)'],
  'Prensa de piernas': ['prensa', 'Empujar la plataforma con los pies, sentado. Pierna sin cargar la espalda.', 'Pies al ancho de la cadera|Baja hasta donde la zona lumbar no se despegue|Empuja sin bloquear las rodillas', 'Despegar la zona lumbar|Bloquear las rodillas de golpe'],
  'Extensión de cuádriceps': ['extension', 'Estirar las rodillas en máquina. Aísla el cuádriceps.', 'Rodilla alineada con el eje de la máquina|Estira controlando|Baja despacio', 'Dar tirones|Mucho peso si la rodilla molesta'],
  'Zancadas': ['zancadas', 'Paso largo y bajar, una pierna cada vez.', 'Paso largo y tronco recto|Baja hasta que la rodilla de atrás casi toque|Sube empujando con la de delante', 'Tronco vencido|Rodilla hacia dentro'],
  'Zancadas con mancuernas': ['zancadas', 'Zancadas con una mancuerna en cada mano.', 'Brazos colgando, hombros atrás|Baja en vertical|Empuja con el pie de delante', 'Tronco vencido|Pasos cortos'],
  'Zancadas alternas': ['zancadas', 'Zancadas cambiando de pierna en cada repetición.', 'Paso largo|Baja en vertical|Vuelve y cambia de pierna', 'Pasos cortos|Perder el equilibrio por ir rápido'],
  'Zancadas inversas': ['zancadas', 'Zancada con el paso hacia atrás: suele molestar menos la rodilla.', 'Paso largo atrás|Baja en vertical|Vuelve empujando con la de delante', 'Paso corto|Ir demasiado rápido'],
  'Zancadas caminando': ['zancadas', 'Zancadas avanzando.', 'Paso largo y baja|Empuja y pasa la otra pierna delante|Mirada al frente', 'Pasos cortos|Inclinarte'],
  'Sandbag lunges': ['zancadas', 'Zancadas caminando con un saco a los hombros (estación de HYROX).', 'Saco sobre los hombros|La rodilla de atrás toca el suelo|Avanza sin encorvarte', 'Tronco vencido|Pasos cortos'],
  'Step-up': ['step-up', 'Subir a un cajón con una pierna.', 'Pie entero sobre el cajón|Sube empujando con esa pierna|Baja despacio', 'Impulsarte con la de abajo|Cajón demasiado alto'],
  'Peso muerto': ['peso-muerto', 'Levantar la barra del suelo. Espalda, glúteo y femoral.', 'Barra sobre la mitad del pie|Espalda firme y empuja el suelo|Sube la barra pegada a las piernas', 'Redondear la espalda|Subir la cadera antes que la barra'],
  'Peso muerto rumano': ['rumano', 'Bajar la barra llevando la cadera atrás, piernas casi rectas. Femoral y glúteo.', 'Rodillas algo dobladas y fijas|Cadera atrás, barra pegada a los muslos|Sube apretando glúteo', 'Doblar mucho las rodillas|Redondear la espalda'],
  'Peso muerto rumano mancuernas': ['rumano', 'Peso muerto rumano con mancuernas.', 'Rodillas algo dobladas|Cadera atrás, mancuernas pegadas a las piernas|Sube apretando glúteo', 'Redondear la espalda|Dejar las mancuernas lejos'],
  'Peso muerto sumo': ['peso-muerto', 'Peso muerto con pies muy abiertos y manos por dentro. Más glúteo.', 'Puntas hacia fuera, manos entre las piernas|Rodillas hacia las puntas|Empuja el suelo', 'Rodillas hacia dentro|Espalda redondeada', 'En el tuyo los pies van mucho más abiertos.'],
  'Buenos días': ['buenos-dias', 'Con la barra en la espalda, inclinar el tronco llevando la cadera atrás.', 'Rodillas algo dobladas|Cadera atrás con la espalda firme|Sube apretando glúteo', 'Redondear la espalda|Empezar con mucho peso'],
  'Swing con kettlebell': ['swing', 'Balancear la pesa rusa con un golpe de cadera. Glúteo, femoral y cardio.', 'Cadera atrás y pesa entre las piernas|Lanza la cadera adelante, brazos sueltos|La pesa sube sola hasta el pecho', 'Hacer sentadilla en vez de bisagra|Levantarla con los brazos'],
  'Curl femoral': ['curl-femoral', 'Doblar las rodillas en máquina. Aísla el femoral.', 'Cadera pegada al banco|Talones hacia el glúteo|Baja despacio', 'Levantar la cadera|Dar tirones'],
  'Curl nórdico': ['nordico', 'De rodillas con los pies sujetos, bajar frenando con el femoral. Muy exigente.', 'Tobillos bien sujetos, cuerpo recto de rodillas a cabeza|Baja lo más lento que puedas|Apoya las manos y vuelve', 'Doblar la cadera|Hacer muchas el primer día'],
  'Hip thrust': ['hip-thrust', 'Subir la cadera con la espalda en un banco y el peso encima. Glúteo.', 'Borde del banco bajo las escápulas|Sube hasta alinear tronco y muslos|Aprieta glúteo y baja', 'Arquear la zona lumbar arriba|Pies demasiado lejos o cerca'],
  'Puente de glúteo': ['puente', 'Subir la cadera tumbado boca arriba.', 'Pies cerca del glúteo|Sube apretando glúteo|Aguanta un segundo y baja', 'Arquear la espalda|Empujar con las puntas'],
  'Puente de glúteo a una pierna': ['puente-una', 'Puente con una pierna en el aire: más duro y equilibra los lados.', 'Una pierna estirada|Sube sin dejar caer ese lado|Baja despacio', 'Cadera torcida|Arquear la espalda'],
  'Patada de glúteo en polea': ['patada-gluteo', 'Llevar la pierna atrás contra un cable.', 'Apóyate con el tronco algo inclinado|Pierna atrás apretando glúteo|Vuelve controlando', 'Arquear la espalda|Girar la cadera'],
  'Abducción en máquina': ['abduccion', 'Separar las rodillas sentado. Glúteo medio, ayuda a estabilizar la rodilla.', 'Espalda apoyada|Separa las rodillas con control|Vuelve despacio', 'Coger impulso|Tanto peso que te muevas', 'La figura se ve de frente.'],
  'Elevación de talones': ['gemelo', 'Subir de puntillas. Gemelo.', 'Sube lo más alto que puedas|Aguanta un segundo|Baja despacio del todo', 'Rebotar|Recorrido corto'],
  'Elevación de talones a una pierna': ['gemelo', 'De puntillas con un solo pie: más carga y equilibrio.', 'Agárrate si hace falta|Sube alto|Baja lento', 'Rebotar|Inclinar el cuerpo'],
  'Elevación de talones sentado': ['gemelo-sentado', 'De puntillas sentado con peso en los muslos.', 'Peso cerca de las rodillas|Sube los talones|Baja del todo', 'Rebotar|Mover los pies'],

  // Core
  'Plancha': ['plancha', 'Aguantar sobre los antebrazos con el cuerpo recto. Abdomen.', 'Codos bajo los hombros|Aprieta glúteos y abdomen|Para cuando pierdas la postura', 'Cadera hundida|Cadera muy alta'],
  'Plancha lateral': ['plancha-lateral', 'Aguantar de lado sobre un antebrazo. Costado y estabilidad.', 'Codo bajo el hombro|Cadera arriba, cuerpo en línea|Cambia de lado', 'Cadera caída|Hombro hundido'],
  'Elevación de piernas colgado': ['piernas-colgado', 'Colgado, subir las piernas. Abdomen.', 'Agarre firme, sin balanceo|Sube las rodillas enrollando la pelvis|Baja despacio', 'Balancearte|Mover solo las piernas'],
  'Rueda abdominal': ['rueda', 'De rodillas, rodar adelante y volver. Muy exigente.', 'Aprieta abdomen y glúteo|Avanza hasta donde no se hunda la espalda|Vuelve tirando con el abdomen', 'Hundir la zona lumbar|Ir muy lejos al principio'],
  'Crunch en polea': ['crunch-polea', 'Encogerte de rodillas tirando de una cuerda.', 'Cuerda junto a la cabeza|Enrolla la espalda hacia las rodillas|Vuelve despacio', 'Tirar con los brazos|Mover la cadera'],
  'Crunch': ['crunch', 'Encogimiento abdominal tumbado.', 'Rodillas dobladas|Despega los hombros enrollando|Baja sin caer', 'Tirar del cuello|Subir con impulso'],
  'Abdominales en 1 minuto': ['situp', 'Test: abdominales completas en 1 minuto con los pies sujetos.', 'Rodillas dobladas y pies sujetos|Sube hasta sentarte|Baja hasta apoyar los hombros', 'Tirar del cuello|Rebotar en el suelo'],
  'Abdominales en 2 minutos': ['situp', 'Test: abdominales completas en 2 minutos con los pies sujetos.', 'Rodillas dobladas y pies sujetos|Sube hasta sentarte|Baja hasta apoyar los hombros', 'Tirar del cuello|Salir demasiado rápido'],
  'Dead bug': ['dead-bug', 'Boca arriba, estirar brazo y pierna contrarios sin despegar la espalda.', 'Zona lumbar pegada al suelo|Estira un brazo y la pierna contraria|Vuelve y cambia', 'Arquear la espalda|Ir rápido'],
  'Russian twist': ['giro-ruso', 'Sentado inclinado atrás, girar el tronco a los lados.', 'Inclínate atrás con la espalda recta|Gira el tronco llevando las manos a un lado|Cambia con control', 'Redondear la espalda|Mover solo los brazos', 'La figura se ve de frente.'],
  'Press Pallof': ['pallof', 'Estirar los brazos aguantando el tirón de un cable desde un lado.', 'De lado a la polea, manos al pecho|Estira sin dejarte girar|Vuelve despacio', 'Girar el tronco|Ponerte muy pegado a la polea', 'El cable tira desde un lado.'],
  'Hollow hold': ['hollow', 'Aguantar tumbado con brazos y piernas en el aire.', 'Pega la zona lumbar al suelo|Sube hombros, brazos y piernas|Si se despega la espalda, sube más las piernas', 'Espalda arqueada|Aguantar la respiración'],

  // Cuerpo entero y HYROX
  'Wall balls': ['wall-ball', 'Sentadilla y lanzar un balón a una diana alta.', 'Balón al pecho y baja en sentadilla|Sube rápido y lanza|Recíbelo bajando ya a la siguiente', 'Lanzar solo con los brazos|Pecho caído abajo'],
  'Farmers carry': ['paso-granjero', 'Caminar con una pesa en cada mano. Agarre y tronco.', 'Hombros atrás y abdomen firme|Pasos cortos y seguidos|Suelta doblando las piernas', 'Encorvarte|Balancear las pesas'],
  'Sled push': ['trineo-empujar', 'Empujar el trineo. Pierna y cardio.', 'Brazos firmes, tronco inclinado|Pasos cortos y potentes con la punta|Sin pararte', 'Cadera muy alta|Doblar y estirar los brazos'],
  'Sled pull': ['trineo-tirar', 'Arrastrar el trineo tirando de una cuerda.', 'Cadera baja y espalda firme|Tira echándote atrás con las piernas|Recoge cuerda mano sobre mano', 'Tirar solo con los brazos|Redondear la espalda'],
  'SkiErg': ['skierg', 'Máquina de esquí: tirar de las empuñaduras hacia abajo.', 'Brazos arriba casi rectos|Tira con el tronco doblando algo las rodillas|Vuelve arriba estirándote', 'Usar solo los brazos|Agacharte demasiado'],
  'Remo en ergómetro': ['remoergo', 'Máquina de remo. Cardio de todo el cuerpo.', 'Empuja primero con las piernas|Luego abre la cadera y tira al pecho|Vuelve: brazos, tronco y piernas', 'Tirar antes con los brazos|Redondear la espalda'],
  'Thrusters': ['thruster', 'Sentadilla que acaba empujando el peso sobre la cabeza.', 'Peso en los hombros y baja|Sube rápido y aprovecha el impulso para empujar|Baja el peso a los hombros', 'Separar la subida del empuje|Talones despegados'],
  'Sentadilla y press con mochila': ['thruster', 'Sentadilla y empuje en casa con una mochila cargada.', 'Mochila al pecho y baja|Sube y empújala arriba|Vuélvela al pecho', 'Arquear la espalda arriba|Mochila mal cerrada'],
  'Burpees': ['burpee', 'Agacharte, plancha, volver y saltar. Todo el cuerpo.', 'Manos al suelo y salta los pies atrás|Plancha o pecho al suelo|Vuelve y salta arriba', 'Hundir la cadera|Caer de golpe'],
  'Burpees con salto largo': ['burpee-salto', 'Burpee que acaba en salto hacia delante.', 'Manos al suelo y pies atrás|Pecho al suelo y levántate|Salta adelante y cae blando', 'Caer con las rodillas rígidas|Salir demasiado rápido'],
  'Burpee broad jumps': ['burpee-salto', 'Burpee con salto largo (estación de HYROX).', 'Pecho al suelo|Levántate y salta adelante|Aterriza blando y repite', 'Saltos tan largos que te agotan|Caer con las rodillas rígidas'],
  'Escaladores': ['escaladores', 'En posición de flexión, llevar las rodillas al pecho alternando.', 'Manos bajo los hombros|Cadera baja|Rodillas al pecho de una en una', 'Cadera muy alta|Hombros por detrás de las manos'],
  'Paso del oso': ['oso', 'Avanzar a cuatro patas con las rodillas sin tocar el suelo.', 'Rodillas a un palmo del suelo|Mueve mano y pie contrarios|Espalda plana', 'Subir la cadera|Balancearte a los lados'],

  // Saltos
  'Saltitos de tobillo': ['tobilleo', 'Rebotes cortos con las rodillas casi rectas.', 'Rebota sobre la punta|Rodillas casi rectas|Sin hacer ruido', 'Doblar mucho las rodillas|Caer de talón'],
  'Salto a cajón bajo': ['cajon', 'Saltar a un escalón firme de 20–30 cm.', 'Media sentadilla con brazos atrás|Salta y cae suave con todo el pie|Baja andando', 'Caer con las rodillas rígidas|Bajar saltando'],
  'Salto a cajón': ['cajon', 'Saltar a un cajón o banco muy firme.', 'Brazos atrás y toma impulso|Aterriza blando, rodillas en línea con los pies|Baja andando', 'Cajón demasiado alto|Bajar saltando'],
  'Salto vertical y aterrizaje': ['salto-vertical', 'Saltar arriba y frenar la caída.', 'Baja a media sentadilla|Salta con los brazos arriba|Cae blando y aguanta 2 segundos', 'Rodillas hacia dentro al caer|Aterrizar rígido'],
  'Salto vertical': ['salto-vertical', 'Test: cuánto más alto llegas saltando que de pie.', 'De lado a la pared, marca tu alcance de pie|Salta y toca lo más alto|La diferencia es tu salto', 'Tomar carrerilla|No estirar el brazo al medir de pie'],
  'Salto horizontal': ['salto-largo', 'Salto hacia delante desde parado.', 'Baja y lleva los brazos atrás|Salta adelante lanzando los brazos|Cae blando y quédate quieto', 'Caer rígido|Perder el equilibrio'],
  'Salto lateral': ['salto-lateral', 'De un pie al otro hacia los lados, como un patinador.', 'Empuja con la pierna de apoyo|Cae en la otra con la rodilla doblada|Frena antes del siguiente', 'Rodilla hacia dentro|No controlar la caída', 'La figura se ve de frente.'],
  'Salto desde cajón': ['desde-cajon', 'Dejarte caer de un cajón bajo y rebotar. Avanzado.', 'Da un paso desde 30 cm, sin saltar|Toca el suelo lo mínimo|Salta arriba', 'Cajón alto|Hundirte al caer'],
  'Saltos a una pierna': ['salto-una', 'Saltos con un solo pie.', 'Pierna de apoyo algo doblada|Salta y cae estable|Cuatro con cada una', 'Rodilla hacia dentro|Seguir si la caída no es estable'],
  'Salto con rodillas al pecho': ['salto-rodillas', 'Saltar subiendo las rodillas. Avanzado.', 'Impulso corto|Sube las rodillas|Aterriza blando', 'Aterrizar rígido|Encorvarte mucho'],
  'Sentadilla con salto': ['salto-vertical', 'Sentadilla que acaba en salto.', 'Baja en sentadilla|Salta arriba|Cae suave y enlaza', 'Rodillas hacia dentro al caer|Bajar poco por las prisas'],

  // Cardio y calentamiento
  'Correr': ['carrera', 'Correr: resistencia y corazón.', 'Tronco algo inclinado desde los tobillos|Apoya cerca de debajo de la cadera|Pasos ligeros y hombros sueltos', 'Pisar muy por delante|Rebotar mucho'],
  'Correr 12 minutos': ['carrera', 'Test: los metros que cubres en 12 minutos.', 'Calienta antes|Sal a un ritmo que puedas mantener|Aprieta en los 2 últimos minutos', 'Salir a tope|Pararte en seco al acabar'],
  'Caminar': ['caminar', 'Andar: la actividad más fácil de sumar.', 'Mirada al frente|Brazos sueltos|Paso natural y constante', 'Ir mirando el móvil|Zancada exagerada'],
  'Bici': ['bici', 'Pedaleo en bici o elíptica: trabaja el corazón sin impacto.', 'Sillín a la altura de la cadera|Ritmo suave y sube poco a poco|Empuja con la parte delantera del pie', 'Sillín bajo (carga las rodillas)|Empezar muy fuerte'],
  'Marcha en el sitio': ['marcha', 'Andar sin avanzar subiendo las rodillas.', 'Rodillas arriba|Mueve los brazos|Ritmo constante', 'Inclinarte atrás|Pisar fuerte'],
  'Skipping': ['marcha', 'Correr en el sitio subiendo las rodillas.', 'Apoyo en la punta|Brazos como al correr|Rápido y ligero', 'Inclinarte atrás|Apoyar el talón'],
  'Talones al glúteo': ['talones', 'Trotar llevando el talón al glúteo.', 'Rodillas apuntando al suelo|Talón arriba|Ritmo ligero', 'Inclinar el tronco|Adelantar las rodillas'],
  'Jumping jacks': ['jacks', 'Saltar abriendo piernas y subiendo los brazos.', 'Caídas blandas sobre la punta|Brazos arriba al abrir|Ritmo constante', 'Caer con las rodillas rígidas|Hacerlos con molestias de rodilla o tobillo', 'La figura se ve de frente.'],
  'Pasos a los lados abriendo brazos': ['paso-lado', 'Como los jumping jacks pero sin saltar.', 'Abre una pierna a un lado y sube los brazos|Vuelve y cambia|Sin saltar', 'Rodilla hacia dentro|Ir demasiado rápido', 'La figura se ve de frente.'],
  'Boxeo al aire': ['boxeo', 'Golpes al aire moviendo los pies.', 'Manos en guardia|Golpea sin estirar de golpe el codo|Muévete sobre las puntas', 'Bloquear el codo|Quedarte quieto'],
  'Balanceos de pierna delante y detrás': ['balanceo-pierna', 'Péndulo con la pierna para soltar la cadera.', 'Agárrate a algo|Pierna suelta delante y detrás|Cada vez un poco más amplio', 'Arquear la espalda|Dar patadas bruscas'],
  'Balanceos de pierna a los lados': ['balanceo-lado', 'Péndulo de la pierna cruzando por delante.', 'De frente al apoyo|Pierna a un lado y cruza al otro|Suave', 'Girar el tronco|Forzar el recorrido', 'La figura se ve de frente.'],
  'Círculos de tobillo': ['tobillo', 'Girar el pie para mover el tobillo.', 'Pie en el aire|Círculos lentos en los dos sentidos|Mitad con cada pie', 'Mover toda la pierna|Ir rápido'],
  'Círculos de brazos': ['circulos', 'Girar los brazos estirados para calentar el hombro.', 'Brazos en cruz|Círculos pequeños y cada vez mayores|Cambia de sentido', 'Encoger los hombros|Arquear la espalda', 'La figura se ve de frente.'],
  'Abre y cruza los brazos': ['cruzar', 'Abrir y cruzar los brazos delante del pecho.', 'Brazos a la altura del pecho|Abre y cruza alternando|Sin tirones', 'Tirones bruscos|Adelantar la cabeza', 'La figura se ve de frente.'],
  'Gato y camello a cuatro patas': ['gato-camello', 'Redondear y hundir la espalda a cuatro patas.', 'Manos bajo hombros, rodillas bajo cadera|Redondea la espalda despacio|Húndela despacio', 'Ir rápido|Mover solo el cuello'],
  'Equilibrio a una pierna': ['equilibrio', 'Aguantar sobre un pie. Estabilidad de tobillo y rodilla.', 'Rodilla de apoyo un poco doblada|Cadera nivelada y mirada al frente|Cambia a los 30 segundos', 'Rodilla bloqueada|Apoyarte en la otra pierna'],
  'Levantarse a una pierna': ['una-pierna', 'Test: levantarte de una silla con una sola pierna, sin impulso.', 'Siéntate al borde, un pie apoyado y la otra pierna delante|Levántate sin las manos|Baja despacio', 'Coger impulso con el tronco|Rodilla hacia dentro'],
  'Nadar crol': [null, 'Nado de frente alternando brazos.', 'Cuerpo plano, mirada al fondo|Gira la cabeza para respirar, sin levantarla|Patada corta desde la cadera', 'Levantar la cabeza|Cruzar la mano por delante de la cabeza'],
  'Nadar braza': [null, 'Nado de pecho con brazos y piernas a la vez.', 'Brazada corta hacia fuera y hacia dentro|Recoge los talones y empuja el agua|Deslízate estirado antes de la siguiente', 'No deslizar|Rodillas muy abiertas'],
  'Nadar espalda': [null, 'Nado boca arriba alternando brazos.', 'Cadera alta, orejas en el agua|Brazo recto, entra por encima del hombro|Patada continua', 'Cadera hundida|Cabeza levantada'],
  'Nadar mariposa': [null, 'Brazos a la vez y patada de delfín. El más exigente.', 'Ondula desde el pecho|Dos patadas por brazada|Respira adelante y esconde pronto la cabeza', 'Levantarte mucho al respirar|Patada solo de rodillas'],
};

// Otros nombres con los que salen en el plan, el calentamiento, los test y HYROX.
const ALIASES = {
  'Plancha lateral izquierda': 'Plancha lateral', 'Plancha lateral derecha': 'Plancha lateral', 'Sentadillas sin peso': 'Sentadilla al aire',
  'Saltitos de tobillo suaves': 'Saltitos de tobillo', 'Remo con banda suave': 'Remo con banda', 'Junta las escápulas': 'Junta las escápulas y suelta',
  'Bici estática o elíptica': 'Bici', 'Bici suave': 'Bici', 'Bici muy suave': 'Bici', 'Marcha rápida': 'Marcha en el sitio', 'Skipping suave': 'Skipping', 'Skipping bajo': 'Skipping',
  'Talones al glúteo andando en el sitio': 'Talones al glúteo', 'Círculos de brazos, cada vez más grandes': 'Círculos de brazos', 'Círculos de brazos pequeños, sin dolor': 'Círculos de brazos',
  'Trote': 'Correr', 'Rodaje': 'Correr', 'Tirada': 'Correr', 'Camina a paso rápido': 'Caminar', 'Camina despacio y ve subiendo': 'Caminar', 'Caminar 12 minutos': 'Caminar', 'Trota muy despacio': 'Correr', 'Carrera': 'Correr', 'Remo 1000 m': 'Remo en ergómetro',
  'Levantarse a una pierna (izquierda)': 'Levantarse a una pierna', 'Levantarse a una pierna (derecha)': 'Levantarse a una pierna', 'Nadar': 'Nadar crol', 'Abdominales': 'Abdominales en 1 minuto',
};

export const NAMES = Object.keys(H);
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
const KEYS = [...NAMES, ...Object.keys(ALIASES)].sort((a, b) => b.length - a.length).map((k) => [plain(k), ALIASES[k] ?? k]);

/** El primer ejercicio conocido que aparece en un texto ("Sentadilla 3×8"), con dónde empieza y acaba. */
export function findExercise(text) {
  const t = plain(String(text ?? ''));
  for (const [key, name] of KEYS) {
    const start = t.indexOf(key);
    if (start >= 0 && !/[a-z]/.test(t[start - 1] ?? '') && !/[a-z]/.test(t[start + key.length] ?? '')) return { name, start, end: start + key.length };
  }
  return null;
}

export function howto(text) {
  const found = findExercise(text);
  if (!found) return null;
  const [figure, what, steps, errors, note] = H[found.name];
  return { name: found.name, figure, what, steps: steps.split('|'), errors: errors.split('|'), note: note ?? '' };
}
