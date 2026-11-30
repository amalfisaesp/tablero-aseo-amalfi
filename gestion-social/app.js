// Tablero de gestión social. Combina los registros de la aplicación con las cifras
// reportadas en el Informe de Gestión (informe.json). En los meses con informe se usan
// las cifras reportadas; en los demás se calculan con los registros de la aplicación.
(async () => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const nf = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const nombreMes = (m) => `${MESES[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
  const mesCorto = (m) => MESES[+m.slice(5, 7) - 1].slice(0, 3);
  const fecha = (f) => `${+f.slice(8, 10)} ${mesCorto(f)}`;
  const suma = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);
  const leer = (url) => fetch(url, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });

  let informe, datos;
  try {
    [informe, datos] = await Promise.all([leer('informe.json'), leer('datos.json')]);
  } catch (e) {
    $('#take').textContent = 'No fue posible cargar los datos. Recargue la página.';
    return;
  }

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const meses = () => [...new Set([...Object.keys(informe.meses), ...datos.registros.map((r) => r.f.slice(0, 7)), ...Object.keys(datos.recipientes || {})])].sort().reverse();
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  // Una fecha digitada en el futuro no debe adelantar el tablero.
  const masReciente = () => meses().find((m) => m <= hoy()) || meses()[0];
  const st = { mes: null, elegido: false, tab: 'resumen' };
  const delMes = (m) => datos.registros.filter((r) => r.f.slice(0, 7) === m);

  // Indicadores de un mes, venga la cifra del informe o de la aplicación.
  const miniaturas = async (rutas) => {
    const directas = rutas.filter((u) => /^(https:|data:|fotos_informe\/)/.test(u));
    const deApp = rutas.filter((u) => !directas.includes(u));
    if (!deApp.length || !window.AMALFI_SOCIAL_API) return directas;
    try {
      const q = '?api=call&fn=getPhotoThumbs&args=' + encodeURIComponent(JSON.stringify([deApp, 800]));
      const r = await fetch(window.AMALFI_SOCIAL_API + q, { credentials: 'omit' }).then((x) => x.json());
      return directas.concat(deApp.map((u) => r.data && r.data[u]).filter(Boolean));
    } catch (e) { return directas; }
  };
  const indicadores = (m) => {
    const inf = informe.meses[m];
    if (inf) {
      return {
        fuente: 'Cifras del ' + inf.fuente + '.',
        metas: inf.metas,
        personas: inf.personas,
        plastico: inf.plasticoKg,
      };
    }
    const filas = delMes(m);
    const metas = datos.tipos.map((t) => ({ actividad: t.nombre, meta: t.meta || null, ejecutado: filas.filter((r) => r.linea === t.linea && r.idTipo === t.id).length }))
      .concat(['visita', 'reunion'].map((l) => ({ actividad: l === 'visita' ? 'Visitas puerta a puerta' : 'Reuniones con la comunidad', meta: null, ejecutado: filas.filter((r) => r.linea === l).length })));
    const porActividad = new Map();
    filas.forEach((r) => {
      const p = porActividad.get(r.actividad) || { actividad: r.actividad, personas: 0, intervenciones: 0 };
      p.personas += r.personas; p.intervenciones += 1;
      if (r.adultos != null || r.ninos != null) { p.adultos = (p.adultos || 0) + (r.adultos || 0); p.jovenes = (p.jovenes || 0) + (r.ninos || 0); }
      porActividad.set(r.actividad, p);
    });
    return { fuente: 'Cifras calculadas con los registros de la aplicación.', metas, personas: [...porActividad.values()], plastico: suma(filas, (r) => r.kg) };
  };

  const totalPersonas = (p) => (p.personas != null ? p.personas : (p.adultos || 0) + (p.jovenes || 0));
  // Cifras del informe y, para los meses siguientes, entregas registradas en la aplicación.
  const recipientesPorMes = () => ({ ...(datos.recipientes || {}), ...informe.recipientesPorMes });
  const personasMes = () => {
    const o = { ...informe.personasPorMes };
    datos.registros.forEach((r) => { const m = r.f.slice(0, 7); if (!(m in informe.personasPorMes)) o[m] = (o[m] || 0) + r.personas; });
    return o;
  };
  const kgMes = () => {
    const o = {};
    datos.registros.forEach((r) => { if (r.kg) o[r.f.slice(0, 7)] = (o[r.f.slice(0, 7)] || 0) + r.kg; });
    Object.entries(informe.meses).forEach(([m, v]) => { o[m] = v.plasticoKg; });
    return o;
  };
  const pct = (x) => (x.meta ? Math.round((x.ejecutado / x.meta) * 100) : null);

  const kpis = (id, items) => {
    const box = $(id); box.replaceChildren();
    items.forEach(([l, v, s]) => { const c = el('div', 'lx-card lx-kpi'); c.append(el('small', '', l), el('strong', '', v), el('span', '', s || '')); box.appendChild(c); });
  };
  const barras = (id, filas, clase, vacio) => {
    const box = $(id); box.replaceChildren();
    if (!filas.length) { box.appendChild(el('p', 'lx-empty', vacio || 'Sin datos en este mes.')); return; }
    const max = Math.max(...filas.map((f) => f.v), 1);
    filas.forEach((f) => {
      const row = el('div', 'sg-fila'), pista = el('div', 'sg-pista'), b = el('i', 'sg-barra ' + (clase || ''));
      b.style.width = (f.v / max) * 100 + '%';
      pista.appendChild(b);
      row.append(el('span', '', f.n), pista, el('b', '', f.t != null ? f.t : nf.format(f.v)));
      box.appendChild(row);
    });
  };
  const columnas = (id, serie, vacio) => {
    const box = $(id); box.replaceChildren();
    const claves = Object.keys(serie).sort();
    if (!claves.length) { box.appendChild(el('p', 'lx-empty', vacio || 'Sin datos.')); return; }
    const max = Math.max(...claves.map((k) => serie[k]), 1), cont = el('div', 'sg-cols');
    claves.forEach((k) => {
      const c = el('div', 'sg-col' + (k === st.mes ? ' sel' : '')), i = el('i');
      i.style.height = (serie[k] / max) * 78 + '%';
      c.title = `${nombreMes(k)}: ${nf.format(serie[k])}`;
      c.append(el('b', '', nf.format(serie[k])), i, el('span', '', mesCorto(k)));
      cont.appendChild(c);
    });
    box.appendChild(cont);
  };
  const tabla = (id, cols, filas) => {
    const t = $(id); t.replaceChildren();
    const th = el('thead'), tr = el('tr'), tb = el('tbody');
    cols.forEach((c) => tr.appendChild(el('th', c.l ? 'l' : '', c.h)));
    th.appendChild(tr);
    filas.forEach((r) => { const f = el('tr'); cols.forEach((c) => f.appendChild(el('td', (c.l ? 'l ' : '') + (c.wrap ? 'wrap' : ''), c.f(r)))); tb.appendChild(f); });
    if (!filas.length) { const f = el('tr'), td = el('td', 'l', 'Sin registros en este mes.'); td.colSpan = cols.length; f.appendChild(td); tb.appendChild(f); }
    t.append(th, tb);
  };

  const SVG = 'http://www.w3.org/2000/svg';
  const nodo = (tag, atr, texto) => { const e = document.createElementNS(SVG, tag); Object.entries(atr || {}).forEach(([k, v]) => e.setAttribute(k, v)); if (texto != null) e.textContent = texto; return e; };
  const COLORES = ['var(--amalfi-lime-dark)', 'var(--amalfi-teal)', 'var(--amalfi-yellow-deep)', 'var(--amalfi-gray)'];

  const dona = (id, partes, centro, pie) => {
    const box = $(id); box.replaceChildren();
    const total = suma(partes, (p) => p.v);
    if (!total) { box.appendChild(el('p', 'lx-empty', 'Sin datos en este mes.')); return; }
    const cont = el('div', 'sg-dona'), svg = nodo('svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': partes.map((p) => `${p.n}: ${p.v}`).join(', ') });
    let inicio = 0;
    partes.forEach((p, i) => {
      const largo = (p.v / total) * 100;
      const c = nodo('circle', { cx: 60, cy: 60, r: 46, fill: 'none', 'stroke-width': 18, pathLength: 100, 'stroke-dasharray': `${largo} ${100 - largo}`, 'stroke-dashoffset': -inicio, transform: 'rotate(-90 60 60)' });
      c.style.stroke = COLORES[i];
      svg.appendChild(c); inicio += largo;
    });
    svg.append(nodo('text', { x: 60, y: 60, 'text-anchor': 'middle', class: 'sg-dona-n' }, centro), nodo('text', { x: 60, y: 76, 'text-anchor': 'middle', class: 'sg-dona-p' }, pie));
    const ley = el('ul', 'sg-leyenda');
    partes.forEach((p, i) => {
      const li = el('li'), marca = el('i'); marca.style.background = COLORES[i];
      li.append(marca, el('span', '', p.n), el('b', '', `${nf.format(p.v)} · ${Math.round((p.v / total) * 100)} %`));
      ley.appendChild(li);
    });
    cont.append(svg, ley); box.appendChild(cont);
  };

  const area = (id, serie) => {
    const box = $(id); box.replaceChildren();
    const claves = Object.keys(serie).sort();
    if (!claves.length) { box.appendChild(el('p', 'lx-empty', 'Sin datos.')); return; }
    let s = 0;
    const puntos = claves.map((k) => ({ k, v: (s += serie[k]) }));
    const W = 560, Alto = 190, max = s || 1;
    const x = (i) => (claves.length > 1 ? 24 + (i * (W - 56)) / (claves.length - 1) : W / 2);
    const y = (v) => 24 + (1 - v / max) * (Alto - 54);
    const svg = nodo('svg', { viewBox: `0 0 ${W} ${Alto}`, class: 'sg-area', role: 'img', 'aria-label': 'Avance acumulado del año' });
    const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.v)}`).join(' ');
    svg.appendChild(nodo('path', { d: `${linea} L${x(puntos.length - 1)},${Alto - 30} L${x(0)},${Alto - 30} Z`, class: 'sg-area-fondo' }));
    svg.appendChild(nodo('path', { d: linea, class: 'sg-area-linea' }));
    puntos.forEach((p, i) => {
      const c = nodo('circle', { cx: x(i), cy: y(p.v), r: p.k === st.mes ? 5 : 3.5, class: 'sg-area-punto' });
      c.appendChild(nodo('title', {}, `${nombreMes(p.k)}: ${nf.format(p.v)}`));
      svg.append(c, nodo('text', { x: x(i), y: y(p.v) - 9, 'text-anchor': 'middle', class: 'sg-area-v' }, nf.format(p.v)), nodo('text', { x: x(i), y: Alto - 12, 'text-anchor': 'middle', class: 'sg-area-m' }, mesCorto(p.k)));
    });
    box.appendChild(svg);
  };

  const heroes = (items) => {
    const box = $('#heroes'); box.replaceChildren();
    items.forEach(([clase, titulo, valor, detalle, sello]) => {
      const c = el('article', 'sg-hero ' + clase);
      c.append(el('small', '', titulo), el('strong', '', valor), el('span', '', detalle));
      if (sello) c.appendChild(el('em', '', sello));
      box.appendChild(c);
    });
  };

  const mejor = (lista, valor) => lista.reduce((a, b) => (a == null || valor(b) > valor(a) ? b : a), null);

  const dibujar = () => {
    const m = st.mes, ind = indicadores(m), filas = delMes(m);
    const conMeta = ind.metas.filter((x) => x.meta);
    const cumplidas = conMeta.filter((x) => x.ejecutado >= x.meta).length;
    const programadas = suma(conMeta, (x) => x.meta), hechas = suma(conMeta, (x) => x.ejecutado);
    const personas = suma(ind.personas, totalPersonas);
    const intervenciones = suma(ind.personas, (p) => p.intervenciones);
    const hayEdades = ind.personas.some((p) => p.adultos != null);
    const adultos = suma(ind.personas, (p) => p.adultos), jovenes = suma(ind.personas, (p) => p.jovenes);
    const anio = m.slice(0, 4);
    const hastaMes = (serie) => suma(Object.keys(serie).filter((k) => k.startsWith(anio) && k <= m), (k) => serie[k]);
    const acumulado = hastaMes(personasMes()), recipientes = hastaMes(recipientesPorMes());
    const reci = recipientesPorMes()[m];
    const ejecucion = programadas ? Math.round((hechas / programadas) * 100) + ' %' : '—';

    $('#take').textContent = `${nombreMes(m).replace(/^./, (c) => c.toUpperCase())}: ${nf.format(personas)} personas intervenidas en ${nf.format(intervenciones)} ${intervenciones === 1 ? 'intervención' : 'intervenciones'} y ${nf.format(ind.plastico)} kg de material recolectado.`;
    $('#f-fuente').textContent = ind.fuente;

    const nombre = MESES[+m.slice(5) - 1];
    const delAnio = (serie) => Object.fromEntries(Object.entries(serie).filter(([k]) => k.startsWith(anio) && k <= m));
    const serie = delAnio(personasMes()), serieReci = delAnio(recipientesPorMes());
    const claves = Object.keys(serie).sort();
    const anterior = claves[claves.indexOf(m) - 1];
    const variacion = anterior && serie[anterior] ? Math.round(((personas - serie[anterior]) / serie[anterior]) * 100) : null;
    const mesPico = mejor(claves, (k) => serie[k]);
    const promedioMes = claves.length ? acumulado / claves.length : 0;
    const clavesReci = Object.keys(serieReci);
    const picoReci = mejor(clavesReci, (k) => serieReci[k]);
    const conGente = ind.personas.filter((p) => totalPersonas(p) > 0);
    const convocatoria = mejor(conGente, totalPersonas);
    const superadas = conMeta.filter((x) => x.ejecutado > x.meta).length;
    const ejecutadas = suma(ind.metas, (x) => x.ejecutado);
    const adicionales = suma(ind.metas.filter((x) => !x.meta), (x) => x.ejecutado);
    const inf = informe.meses[m];
    const actividades = inf ? inf.fichas.length : filas.length;
    const fotosMes = inf ? suma(inf.fichas, (f) => f.fotos.length) : suma(filas, (r) => r.fotos.length);

    heroes([
      ['verde', 'Personas intervenidas', nf.format(personas), `en ${nombre}`, variacion == null ? '' : `${variacion >= 0 ? '▲' : '▼'} ${nf.format(Math.abs(variacion))} % frente a ${MESES[+anterior.slice(5) - 1]}`],
      ['turquesa', 'Metas cumplidas', conMeta.length ? `${cumplidas} de ${conMeta.length}` : '—', 'actividades con meta programada', conMeta.length ? `${Math.round((cumplidas / conMeta.length) * 100)} % de las metas` : ''],
      ['amarillo', 'Ejecución frente a lo programado', ejecucion, programadas ? `${nf.format(hechas)} ejecutadas de ${nf.format(programadas)} programadas` : 'sin metas en el mes', superadas ? `${superadas} metas superadas` : ''],
      ['gris', 'Material recolectado', nf.format(ind.plastico) + ' kg', 'plástico rígido y jornadas', ''],
    ]);

    kpis('#kpis', [
      ['Acumulado del año', nf.format(acumulado), `personas, enero a ${nombre}`],
      ['Promedio mensual', nf.format(Math.round(promedioMes)), 'personas por mes'],
      ['Mes de mayor cobertura', mesPico ? cap(MESES[+mesPico.slice(5) - 1]) : '—', mesPico ? `${nf.format(serie[mesPico])} personas` : ''],
      ['Actividades del mes', nf.format(actividades), 'con registro de desarrollo'],
      ['Intervenciones', nf.format(intervenciones), 'realizadas en el mes'],
      ['Personas por intervención', intervenciones ? nf.format(personas / intervenciones) : '—', 'promedio del mes'],
      ['Mayor convocatoria', convocatoria ? nf.format(totalPersonas(convocatoria)) : '—', convocatoria ? convocatoria.actividad : 'personas'],
      ['Niños y jóvenes', hayEdades && personas ? Math.round((jovenes / personas) * 100) + ' %' : '—', hayEdades ? `${nf.format(jovenes)} personas` : 'del público atendido'],
      ['Actividades adicionales', nf.format(adicionales), 'fuera de la programación'],
      ['Recipientes del año', nf.format(recipientes), `entregados en ${anio}`],
      ['Promedio de recipientes', clavesReci.length ? nf.format(recipientes / clavesReci.length) : '—', 'entregados por mes'],
      ['Evidencia fotográfica', nf.format(fotosMes), 'fotografías del mes'],
    ]);

    dona('#d-publico', hayEdades ? [{ n: 'Personas adultas', v: adultos }, { n: 'Niños y jóvenes', v: jovenes }] : [], nf.format(personas), 'personas');
    dona('#d-metas', conMeta.length ? [
      { n: 'Superadas', v: superadas }, { n: 'Cumplidas al 100 %', v: cumplidas - superadas }, { n: 'En avance', v: conMeta.length - cumplidas },
    ] : [], conMeta.length ? Math.round((cumplidas / conMeta.length) * 100) + ' %' : '', 'cumplidas');
    dona('#d-ejec', ejecutadas ? [{ n: 'Programadas', v: ejecutadas - adicionales }, { n: 'Adicionales', v: adicionales }] : [], nf.format(ejecutadas), 'ejecutadas');

    const filasMeta = conMeta.map((x) => ({ n: x.actividad, v: pct(x), t: pct(x) + ' %' })).sort((a, b) => b.v - a.v);
    barras('#res-metas', filasMeta, '', 'Sin metas programadas en este mes.');
    barras('#res-convocatoria', conGente.slice().sort((a, b) => totalPersonas(b) - totalPersonas(a)).map((p) => ({ n: p.actividad, v: totalPersonas(p) })), 'teal');
    barras('#res-interv', ind.personas.filter((p) => p.intervenciones).slice().sort((a, b) => b.intervenciones - a.intervenciones).map((p) => ({ n: p.actividad, v: p.intervenciones })), 'amarillo');
    columnas('#res-reci', serieReci);
    area('#res-acumulado', serie);
    barras('#g-metas', filasMeta, '', 'Sin metas programadas en este mes.');
    columnas('#res-personas', personasMes());
    columnas('#g-per-mes', personasMes());

    kpis('#kpis-metas', [
      ['Actividades programadas', nf.format(programadas), 'meta del mes'],
      ['Actividades ejecutadas', nf.format(suma(ind.metas, (x) => x.ejecutado)), 'incluye las no programadas'],
      ['Metas cumplidas', conMeta.length ? `${cumplidas} de ${conMeta.length}` : '—', '100 % o más'],
      ['Ejecución', ejecucion, 'sobre lo programado'],
      ['Metas superadas', nf.format(superadas), 'más del 100 %'],
      ['Actividades adicionales', nf.format(adicionales), 'fuera de la programación'],
    ]);
    tabla('#tb-metas', [
      { h: 'Actividad', l: 1, wrap: 1, f: (x) => x.actividad },
      { h: 'Meta', f: (x) => (x.meta ? nf.format(x.meta) : '—') },
      { h: 'Ejecutado', f: (x) => nf.format(x.ejecutado) },
      { h: 'Cumplimiento', f: (x) => (x.meta ? pct(x) + ' %' : '—') },
    ], ind.metas);

    kpis('#kpis-personas', [
      ['Total del mes', nf.format(personas), 'personas'],
      ['Personas adultas', hayEdades ? nf.format(adultos) : '—', 'capacitadas'],
      ['Niños y jóvenes', hayEdades ? nf.format(jovenes) : '—', 'capacitados'],
      ['Promedio por intervención', intervenciones ? nf.format(personas / intervenciones) : '—', 'personas'],
      ['Mayor convocatoria', convocatoria ? nf.format(totalPersonas(convocatoria)) : '—', convocatoria ? convocatoria.actividad : ''],
      ['Acumulado del año', nf.format(acumulado), `enero a ${nombre}`],
    ]);
    barras('#g-per-act', ind.personas.filter((p) => totalPersonas(p) > 0).sort((a, b) => totalPersonas(b) - totalPersonas(a)).map((p) => ({ n: p.actividad, v: totalPersonas(p) })), 'teal');
    tabla('#tb-personas', [
      { h: 'Actividad', l: 1, wrap: 1, f: (p) => p.actividad },
      ...(hayEdades ? [{ h: 'Adultos', f: (p) => nf.format(p.adultos || 0) }, { h: 'Niños y jóvenes', f: (p) => nf.format(p.jovenes || 0) }] : []),
      { h: 'Total', f: (p) => nf.format(totalPersonas(p)) },
      { h: 'Intervenciones', f: (p) => nf.format(p.intervenciones) },
    ], ind.personas);

    kpis('#kpis-apro', [
      ['Material recolectado', nf.format(ind.plastico) + ' kg', 'en el mes'],
      ['Recipientes del mes', reci != null ? nf.format(reci) : '—', 'entregados'],
      ['Recipientes del año', nf.format(recipientes), anio],
      ['Promedio mensual', clavesReci.length ? nf.format(recipientes / clavesReci.length) : '—', 'recipientes por mes'],
      ['Mes de mayor entrega', picoReci && serieReci[picoReci] ? cap(MESES[+picoReci.slice(5) - 1]) : '—', picoReci && serieReci[picoReci] ? `${nf.format(serieReci[picoReci])} recipientes` : ''],
    ]);
    columnas('#g-reci', recipientesPorMes());
    columnas('#g-kg', kgMes());

    const linea = (id) => filas.filter((r) => r.linea === id);
    kpis('#kpis-app', [
      ['Capacitaciones', nf.format(linea('capacitacion').length), 'registros'],
      ['Jornadas', nf.format(linea('jornada').length), 'registros'],
      ['Visitas puerta a puerta', nf.format(linea('visita').length), 'registros'],
      ['Reuniones', nf.format(linea('reunion').length), 'registros'],
      ['Seguimientos', nf.format(linea('seguimiento').length), 'registros'],
      ['Hombres y mujeres', `${nf.format(suma(filas, (r) => r.hombres))} / ${nf.format(suma(filas, (r) => r.mujeres))}`, 'en capacitaciones'],
    ]);
    tabla('#tb-app', [
      { h: 'Fecha', l: 1, f: (r) => fecha(r.f) },
      { h: 'Línea', l: 1, f: (r) => r.svc },
      { h: 'Actividad', l: 1, wrap: 1, f: (r) => r.actividad },
      { h: 'Lugar', l: 1, wrap: 1, f: (r) => r.lugar },
      { h: 'Personas', f: (r) => (r.personas ? nf.format(r.personas) : '—') },
      { h: 'Desarrollo / hallazgos', l: 1, wrap: 1, f: (r) => r.detalle },
    ], filas);

    pintarGaleria(m, filas);
  };

  const ampliar = (f) => { $('#lb-img').src = f.u; $('#lb-img').alt = f.cap; $('#lb-cap').textContent = f.cap; $('#lb').hidden = false; };
  const foto = (f) => {
    const b = el('button', 'lx-ph'), img = el('img'); b.type = 'button'; img.src = f.u; img.alt = f.cap; img.loading = 'lazy';
    b.append(img, el('span', '', f.cap));
    b.addEventListener('click', () => ampliar(f));
    return b;
  };

  const pintarGaleria = async (m, filas) => {
    const grupos = informe.meses[m]
      ? informe.meses[m].fichas.map((f) => ({ rutas: f.fotos, cap: f.nombre }))
      : filas.map((r) => ({ rutas: r.fotos, cap: `${r.actividad} · ${fecha(r.f)}` }));
    const listas = await Promise.all(grupos.map(async (g) => (await miniaturas(g.rutas)).map((u) => ({ u, cap: g.cap }))));
    if (m !== st.mes) return;
    const gal = $('#gal'); gal.replaceChildren();
    const fotos = listas.flat();
    const vacio = () => el('p', 'lx-empty', 'Las fotografías de las actividades se muestran aquí a medida que se registran en la aplicación.');
    if (!fotos.length) gal.appendChild(vacio());
    fotos.forEach((f) => gal.appendChild(foto(f)));
    // Mosaico del resumen: primero una foto de cada actividad y luego las siguientes.
    const varias = [];
    for (let i = 0; varias.length < Math.min(12, fotos.length); i++) listas.forEach((l) => { if (l[i] && varias.length < 12) varias.push(l[i]); });
    const mos = $('#mosaico'); mos.replaceChildren();
    if (!varias.length) mos.appendChild(vacio());
    varias.forEach((f) => mos.appendChild(foto(f)));
  };

  const TABS = [['resumen', 'Resumen'], ['metas', 'Cumplimiento de metas'], ['personas', 'Personas intervenidas'], ['aprovechamiento', 'Aprovechamiento y recipientes'], ['registro', 'Registro de actividades'], ['fotos', 'Fotos']];
  const abrir = (t) => {
    st.tab = t;
    document.querySelectorAll('.lx-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    document.querySelectorAll('.lx-page').forEach((p) => { p.hidden = p.dataset.page !== t; });
  };
  TABS.forEach(([id, n]) => {
    const b = el('button', 'lx-tab', n); b.type = 'button'; b.dataset.tab = id; b.setAttribute('role', 'tab');
    b.addEventListener('click', () => abrir(id));
    $('#tabs').appendChild(b);
  });
  const llenarMeses = () => {
    if (!st.elegido || !meses().includes(st.mes)) { st.mes = masReciente(); st.elegido = false; }
    $('#f-mes').replaceChildren(...meses().map((m) => new Option(nombreMes(m), m)));
    $('#f-mes').value = st.mes;
  };
  $('#f-mes').addEventListener('change', (e) => { st.mes = e.target.value; st.elegido = st.mes !== masReciente(); dibujar(); });
  $('#ver-fotos').addEventListener('click', () => { abrir('fotos'); window.scrollTo(0, 0); });
  $('#lb-x').addEventListener('click', () => { $('#lb').hidden = true; });

  $('#btn-informe').addEventListener('click', async (e) => {
    const b = e.currentTarget, texto = b.textContent;
    b.disabled = true; b.textContent = 'Preparando informe…';
    try {
      const r = await window.InformeSocial.generar(st.mes, informe, datos, miniaturas);
      const a = el('a'); a.href = URL.createObjectURL(r.blob); a.download = r.nombre;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (err) {
      alert('No fue posible generar el informe. ' + err.message);
    } finally {
      b.disabled = false; b.textContent = texto;
    }
  });

  // Vista para la hoja de Looker (?vista=looker): solo el resumen, sin encabezado ni pestañas.
  if (new URLSearchParams(location.search).get('vista') === 'looker') document.body.classList.add('sg-looker');

  llenarMeses(); abrir('resumen'); dibujar();

  // Datos en línea: se consultan al abrir, cada minuto y al volver a la pestaña.
  // ?refresh=<milisegundos> acorta el intervalo para pruebas (mínimo 10 s).
  if (window.AMALFI_SOCIAL_API) {
    const cada = Math.max(10000, Number(new URLSearchParams(location.search).get('refresh')) || 60 * 1000);
    const estado = (texto, falla) => { const s = $('#f-estado'); s.textContent = texto; s.classList.toggle('falla', !!falla); };
    const hora = () => new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    let firma = null, ocupado = false, ultima = 0, correcta = '';
    const traer = async () => {
      if (ocupado) return;
      ocupado = true;
      const control = new AbortController(), limite = setTimeout(() => control.abort(), 45000);
      try {
        const r = await fetch(window.AMALFI_SOCIAL_API + '?api=call&fn=getSocialData&args=%5B%5D', { credentials: 'omit', cache: 'no-store', signal: control.signal }).then((x) => x.json());
        if (!r.ok || !r.data) throw new Error(r.error || 'sin datos');
        const nueva = JSON.stringify(r.data);
        if (nueva !== firma) { firma = nueva; datos = r.data; llenarMeses(); dibujar(); }
        correcta = hora();
        estado('Datos al día · consultado a las ' + correcta);
      } catch (e) {
        console.warn('No se pudo actualizar', e);
        estado(correcta ? 'Sin conexión · últimos datos de las ' + correcta : 'Conectando con la base de datos…', true);
      } finally {
        clearTimeout(limite); ocupado = false; ultima = Date.now();
      }
    };
    estado('Conectando con la base de datos…');
    traer();
    setInterval(() => { if (document.visibilityState === 'visible') traer(); }, cada);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - ultima > 10000) traer(); });
  }
})();
