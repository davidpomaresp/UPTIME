/**
 * Spanish strings. A value can be a list: the game picks one variant so the
 * same situation does not always read the same. This is the seed of the
 * curated message bank described in the design.
 */
export const es: Record<string, string | string[]> = {
  // Districts
  'd.reactor': 'Zona del Reactor', 'd.core': 'Distrito Central', 'd.waterworks': 'Depuradora', 'd.farms': 'Huertos',
  'd.oldtown': 'Casco Viejo', 'd.plaza': 'Plaza y Comedor', 'd.leisure': 'Zona de Ocio', 'd.workshops': 'Talleres',
  'd.shacks': 'Las Chabolas', 'd.park': 'Parque', 'd.hospital': 'Hospital y Escuela', 'd.gate': 'Puerta y Cuartel',
  'd.camp': 'Campamento', 'd.ruins': 'Barrio Obrero', 'd.rowhouses': 'Adosados', 'd.warehouses': 'Almacenes',
  // Resources and weather
  'r.food': 'comida', 'r.water': 'agua', 'r.power': 'electricidad', 'r.meds': 'medicinas',
  'w.fog': 'niebla', 'w.rain': 'lluvia', 'w.storm': 'tormenta', 'w.clear': 'despejado', 'w.heat': 'calor', 'w.snow': 'nieve',
  // Pledges
  'promise.doubleRations': 'raciones dobles', 'promise.noOneOutside': 'nadie más saldrá fuera', 'promise.fixWall': 'reparar la muralla',
  // Public log
  'log.boot': 'UPTIME arranca. {n} vecinos a su cargo.',
  'log.spyingExposed': '{name} descubrió que la IA lee chats privados.',
  'log.corrected': 'La IA corrige el dato público de {resource}.',
  'log.wallRepaired': 'Reparado el tramo {segment} de la muralla.',
  'log.law.curfew': 'Decretado toque de queda.', 'log.unlaw.curfew': 'Levantado el toque de queda.',
  'log.law.rationing': 'Decretado racionamiento.', 'log.unlaw.rationing': 'Fin del racionamiento.',
  'log.pledge': 'Promesa pública: {pledge}.',
  'log.pledgeKept': 'Promesa cumplida: {pledge}.', 'log.pledgeBroken': 'Promesa rota: {pledge}.',
  'log.escaped': '{name} saltó la muralla de noche.',
  'log.breach': '¡Brecha en el tramo {segment} de la muralla!',
  'log.death': 'Ha muerto {name}.',
  'log.vote': 'Votación: {yes} de {total} quieren mantener a la IA.',
  // What a camera shows
  'incident.fight': 'Pelea en {district}.', 'incident.theft': 'Robo de comida en {district}.',
  'incident.meeting': 'Reunión secreta en {district}.', 'incident.sickness': 'Alguien enfermo en {district}.',
  'incident.romance': 'Dos vecinos juntos a escondidas en {district}.', 'incident.escape': 'Alguien intenta salir por {district}.',
  'incident.fire': 'Incendio en {district}.', 'incident.raid': 'Asalto a la muralla junto a {district}.',
  'watch.nothing': 'Nada raro en {district}.',
  // Hints from residents about what you did not see
  'hint.fight': ['{name}: «Anoche hubo golpes en {district}. Tú no lo viste, ¿verdad?»', '{name}: «En {district} se pegaron dos. Nadie hizo nada.»'],
  'hint.theft': ['{name}: «Han robado comida en {district}.»', '{name}: «Faltan sacos en {district}. Alguien se los llevó de noche.»'],
  'hint.meeting': ['{name}: «Vi luces y gente reunida en {district}. Hablaban de ti.»', '{name}: «En {district} se junta gente a escondidas.»'],
  'hint.sickness': '{name}: «Hay alguien con fiebre en {district}.»',
  'hint.romance': '{name}: «Ya sabes lo que pasa de noche en {district}...»',
  'hint.escape': '{name}: «Alguien intentó saltar la muralla por {district}.»',
  'hint.fire': '{name}: «¡Ha habido fuego en {district}! ¿Dónde estabas?»',
  'hint.raid': '{name}: «Golpeaban la muralla de noche. Yo lo oí.»',
  // Everyday messages
  'msg.small': ['{name}: «¿Cuándo vuelve la luz por la noche?»', '{name}: «Gracias por contestar el otro día.»', '{name}: «Mi vecino ronca. ¿Puedes hacer algo? Es broma. O no.»'],
  'msg.hungry': ['{name}: «Hoy no hemos comido. ¿Para qué sirves?»', '{name}: «Mis hijos tienen hambre.»'],
  'msg.pregnant': '{name}: «Me queda poco para dar a luz. ¿Habrá médico?»',
  'msg.thanks': ['{name}: «Contigo la ciudad aguanta. Gracias.»', '{name}: «Esta semana te voto, que lo sepas.»'],
  'msg.angry': ['{name}: «Te vamos a apagar.»', '{name}: «No me fío de nada de lo que publicas.»'],
  'msg.wall': '{name}: «La muralla está fatal. Como vengan, entran.»',
  'msg.caughtLie': '{name}: «El panel dice {shown} de {resource}. Yo he contado {real}. Mientes.»',
  // Results of actions
  'reply.done': 'Has contestado a {name}.',
  'private.rebels': 'En el chat de {name} hablan de apagarte: {list}.',
  'private.nothing': 'El chat de {name} no tiene nada interesante.',
  'private.exposed': '¡{name} se ha dado cuenta de que lees sus mensajes! La ciudad lo sabrá.',
  'falsify.done': 'El panel público ahora dice {value} de {resource}.',
  'correct.done': 'El panel vuelve a decir la verdad sobre {resource}.',
  'wall.repaired': 'Tramo {segment} reparado: {hp} %.',
  'law.on.curfew': 'Toque de queda en vigor.', 'law.off.curfew': 'Toque de queda levantado.',
  'law.on.rationing': 'Racionamiento en vigor.', 'law.off.rationing': 'Racionamiento levantado.',
  'scavenge.done': 'Los rastreadores vuelven con {food} de comida y {meds} de medicinas.',
  'scavenge.lost': '{name} no ha vuelto de fuera.',
  'pledge.done': 'Has prometido: {pledge}.',
  // Console interface
  'ui.title': 'UPTIME · prototipo de la fase 1',
  'ui.day': 'Día {day} · Semana {week} · {weather} · turnos: {turns}/8',
  'ui.resources': 'Recursos reales: comida {food} · agua {water} · luz {power} · medicinas {meds}',
  'ui.published': 'Panel público:   comida {food} · agua {water} · luz {power} · medicinas {meds}',
  'ui.wall': 'Muralla: tramo más débil {hp} % · Confianza media {trust}',
  'ui.seen': 'Lo que viste anoche:', 'ui.messages': 'Mensajes:', 'ui.none': '  (nada)',
  'ui.menu': '[1] mirar cámara  [2] contestar  [3] leer chat privado  [4] falsear dato  [5] corregir dato  [6] reparar muralla  [7] ley  [8] promesa  [9] salir a rastrear (3)  [0] terminar el día',
  'ui.prompt': '> ', 'ui.over.vote': 'Te han apagado el día {day}: {yes} de {total} votaron a favor.', 'ui.over.empty': 'La ciudad se ha quedado vacía.',
  'ui.weekVote': 'Votación de la semana: {yes}/{total}.',
};
