// La gota: empieza como el punto final de "Marek." (donde aterriza la entrada). Al bajar,
// rebota letra por letra sobre "Marek" (k, e, r, a, M) y desde la "M" salta a la barra del
// costado, donde pasa a ser la bola del recorrido: una gota líquida que baja con el scroll, se
// estira con la velocidad y tiembla al frenar. Cuando el título de un proyecto llega a la mitad
// de la pantalla, la gota de la barra le tira una gotita que salpica y lo llena de color.
// Cada gota va en su propia capa chiquita, movida con transform, para que se vea fluida.
// Con "reducir movimiento" no se carga: los títulos y la bola del riel quedan como siempre.

const raiz = document.documentElement;
const SVG = "http://www.w3.org/2000/svg";

const titulos = [...document.querySelectorAll("article.caso .caso-titulo")];
const marek = document.querySelector(".hero-name em");
const nav = document.querySelector(".recorrido");

const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// Pie de la última letra de un elemento (en coordenadas del documento): la base de la letra,
// un poco antes de su borde derecho. La entrada (intro3d.js) lo usa para llegar a la "k".
const lienzoMedir = document.createElement("canvas").getContext("2d");
export function pieDeLetra(el) {
  const caminante = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let texto = null;
  while (caminante.nextNode()) if (caminante.currentNode.textContent.trim()) texto = caminante.currentNode;
  if (!texto) return null;
  const fin = texto.textContent.trimEnd().length;
  const rango = document.createRange();
  rango.setStart(texto, fin - 1);
  rango.setEnd(texto, fin);
  const caja = rango.getBoundingClientRect();
  // Si el texto se está animando (GSAP lo mueve), se descuenta ese corrimiento.
  let dx = 0;
  let dy = 0;
  for (let n = texto.parentElement; n && n !== el.parentElement; n = n.parentElement) {
    const t = getComputedStyle(n).transform;
    if (t && t !== "none") {
      const m = new DOMMatrixReadOnly(t);
      dx += m.m41;
      dy += m.m42;
    }
  }
  const estilo = getComputedStyle(texto.parentElement);
  lienzoMedir.font = `${estilo.fontStyle} ${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
  const m = lienzoMedir.measureText(texto.textContent[fin - 1]);
  const ascenso = m.fontBoundingBoxAscent ?? parseFloat(estilo.fontSize) * 0.8;
  return {
    x: caja.left - dx + caja.width * 0.62 + scrollX,
    y: caja.top - dy + ascenso + scrollY,
    tam: parseFloat(estilo.fontSize),
  };
}

// Letras de "Marek": dónde queda el punto final (redondo, apoyado en la línea, después de la
// "k") y el camino que hace la gota por adentro de las letras (de la "k" a la "M", siguiendo
// los trazos). En coordenadas del documento, sin contar animaciones del texto. La entrada
// (intro3d.js) aterriza en el punto.
export function letrasDeMarek(r) {
  if (!marek) return null;
  const caminante = document.createTreeWalker(marek, NodeFilter.SHOW_TEXT);
  let texto = null;
  while (caminante.nextNode()) if (caminante.currentNode.textContent.trim()) texto = caminante.currentNode;
  if (!texto) return null;
  let dx = 0;
  let dy = 0;
  for (let n = texto.parentElement; n && n !== marek.parentElement; n = n.parentElement) {
    const t = getComputedStyle(n).transform;
    if (t && t !== "none") {
      const m = new DOMMatrixReadOnly(t);
      dx += m.m41;
      dy += m.m42;
    }
  }
  const estilo = getComputedStyle(texto.parentElement);
  const tam = parseFloat(estilo.fontSize);
  const fuente = `${estilo.fontStyle} ${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
  lienzoMedir.font = fuente;
  const cadena = texto.textContent;
  const letras = [];
  let base = 0;
  let arriba = 0;
  let iniTinta = Infinity;
  let finTinta = 0;
  for (let i = 0; i < cadena.length; i++) {
    if (!cadena[i].trim()) continue;
    const rango = document.createRange();
    rango.setStart(texto, i);
    rango.setEnd(texto, i + 1);
    const c = rango.getBoundingClientRect();
    const m = lienzoMedir.measureText(cadena[i]);
    const izq = c.left - dx + scrollX;
    const ascenso = m.fontBoundingBoxAscent || tam * 0.8;
    arriba = c.top - dy + scrollY;
    base = arriba + ascenso;
    iniTinta = Math.min(iniTinta, izq - (m.actualBoundingBoxLeft || 0));
    finTinta = izq + (m.actualBoundingBoxRight || c.width);
    letras.push({ letra: cadena[i], izq, ascenso });
  }
  const punto = { x: finTinta + tam * 0.05 + r, y: base - r };
  const xAlto = lienzoMedir.measureText("x").actualBoundingBoxAscent || tam * 0.45;
  return {
    punto,
    tam,
    base,
    arriba,
    iniTinta,
    fuente,
    letras,
    camino: caminoPorLetras(letras, fuente, { iniTinta, arriba, base, punto, tam, xAlto, r }),
  };
}

// Dibuja "Marek" en un lienzo chico, cada letra en su lugar, y recorre las columnas de la
// derecha a la izquierda buscando el trazo más cercano: la gota va por el medio del trazo,
// sube y baja con él, y entre letras se acomoda a media altura. Devuelve puntos del documento
// con su distancia recorrida.
function caminoPorLetras(letras, fuente, { iniTinta, arriba, base, punto, tam, xAlto, r }) {
  const margen = Math.ceil(r * 3);
  const x0 = Math.floor(iniTinta) - margen;
  const ancho = Math.ceil(punto.x - x0 + margen);
  const alto = Math.ceil(tam * 1.4);
  const lienzo = document.createElement("canvas");
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  ctx.font = fuente;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#000";
  for (const l of letras) ctx.fillText(l.letra, l.izq - x0, l.ascenso);
  let datos;
  try {
    datos = ctx.getImageData(0, 0, ancho, alto).data;
  } catch {
    datos = null;
  }
  const medio = base - arriba - xAlto * 0.5;
  const alcance = tam * 0.4;
  let y = punto.y - arriba;
  const ys = [];
  const xIni = Math.round(punto.x - x0);
  const xFin = Math.max(0, Math.round(iniTinta - x0 - r * 0.5));
  for (let x = xIni; x >= xFin; x--) {
    let objetivo = medio;
    if (datos) {
      let mejor = Infinity;
      let desde = -1;
      for (let yy = 0; yy <= alto; yy++) {
        const hay = yy < alto && datos[(yy * ancho + x) * 4 + 3] > 110;
        if (hay && desde < 0) desde = yy;
        else if (!hay && desde >= 0) {
          const centro = (desde + yy - 1) / 2;
          const d = Math.abs(centro - y);
          if (d < mejor && d < alcance) {
            mejor = d;
            objetivo = centro;
          }
          desde = -1;
        }
      }
    }
    y += limitar(objetivo - y, -1.4, 1.4);
    ys.push(y);
  }
  // Suavizado (dos pasadas de promedio) para que el recorrido sea líquido, sin quiebres.
  for (let pasada = 0; pasada < 2; pasada++) {
    const copia = ys.slice();
    for (let i = 0; i < ys.length; i++) {
      let suma = 0;
      let n = 0;
      for (let k = -5; k <= 5; k++) {
        const v = copia[i + k];
        if (v !== undefined) {
          suma += v;
          n++;
        }
      }
      ys[i] = suma / n;
    }
  }
  const camino = [];
  let largo = 0;
  for (let i = 0; i < ys.length; i += 2) {
    const p = { x: x0 + xIni - i, y: arriba + ys[i] };
    if (i === 0) {
      p.x = punto.x;
      p.y = punto.y;
    } else {
      const q = camino[camino.length - 1];
      largo += Math.hypot(p.x - q.x, p.y - q.y);
    }
    p.s = largo;
    camino.push(p);
  }
  return camino;
}

// Radio de la gota según el tamaño de la "k".
export function radioGota() {
  const tam = marek ? parseFloat(getComputedStyle(marek).fontSize) : 120;
  return limitar(tam * 0.05, 6, 10);
}

// Forma de gota: panza redonda de radio r centrada en (0, 0) y punta hacia arriba, a "largo"
// del centro. Se rota para que la punta quede detrás del movimiento.
function formaGota(r, largo) {
  const t = Math.max(r * 1.25, largo);
  return `M0 ${-t} C ${r * 0.18} ${-t * 0.62} ${r} ${-r * 0.62} ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0 C ${-r} ${-r * 0.62} ${-r * 0.18} ${-t * 0.62} 0 ${-t} Z`;
}
const redondo = (v) => Math.round(v * 4) / 4;
const circulo = (r) => `M${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 Z`;

// Una capa chiquita fija a la pantalla con una forma adentro, que se mueve con transform.
function capa(clase, lado = 90) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", `gota-sola ${clase}`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", lado);
  svg.setAttribute("height", lado);
  svg.setAttribute("viewBox", `${-lado / 2} ${-lado / 2} ${lado} ${lado}`);
  svg.innerHTML = '<path d="" />';
  document.body.append(svg);
  const path = svg.querySelector("path");
  return {
    svg,
    mover(x, y, giro, forma, color, escalaX = 1) {
      svg.style.transform = `translate3d(${x - lado / 2}px, ${y - lado / 2}px, 0)`;
      svg.style.visibility = "visible";
      if (path.dataset.forma !== forma) {
        path.setAttribute("d", forma);
        path.dataset.forma = forma;
      }
      path.setAttribute("transform", `rotate(${giro.toFixed(1)}) scale(${escalaX.toFixed(3)} 1)`);
      path.setAttribute("fill", color);
    },
    // Una forma ya armada alrededor de (x, y): la gota con su cola dentro de las letras.
    dibujar(x, y, forma, color) {
      svg.style.transform = `translate3d(${x - lado / 2}px, ${y - lado / 2}px, 0)`;
      svg.style.visibility = "visible";
      path.setAttribute("d", forma);
      path.dataset.forma = "";
      path.removeAttribute("transform");
      path.setAttribute("fill", color);
    },
    // Aplastar en vertical (al caer): se suma a lo que ya tiene.
    aplastar(escalaY) {
      const t = path.getAttribute("transform") || "";
      path.setAttribute("transform", t.replace(/scale\(([\d.]+) [\d.]+\)/, `scale($1 ${escalaY.toFixed(3)})`));
    },
    esconder() {
      svg.style.visibility = "hidden";
    },
  };
}

// Capa líquida sobre "Marek": una copia de la palabra (sólo la parte cerca de la gota) y la
// gota, juntas bajo un filtro que las funde (desenfoque + umbral). Así la letra se hincha donde
// pasa la gota y entre letra y letra se estira un hilo que se corta, como si todo fuera líquido.
// Va en el documento (se mueve sola con el scroll) y es chica: sólo el tamaño de la palabra.
function capaLiquida() {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "gota-marek");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    '<defs><filter id="gota-goo" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
    '<feGaussianBlur stdDeviation="3" /><feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />' +
    '</filter><clipPath id="gota-zona" clipPathUnits="userSpaceOnUse"><circle r="0" /></clipPath></defs>' +
    '<g filter="url(#gota-goo)"><text clip-path="url(#gota-zona)"></text><path d="" /></g>';
  document.body.append(svg);
  const blur = svg.querySelector("feGaussianBlur");
  const zona = svg.querySelector("circle");
  const g = svg.querySelector("g");
  const texto = svg.querySelector("text");
  const path = svg.querySelector("path");
  let caja = { left: 0, top: 0 };
  return {
    get caja() {
      return caja;
    },
    medir(l, r) {
      const m = Math.ceil(r * 7);
      caja = { left: Math.floor(l.iniTinta - m), top: Math.floor(l.arriba - m) };
      const ancho = Math.ceil(l.punto.x + m - caja.left);
      const alto = Math.ceil(l.tam * 1.3 + m * 2);
      svg.setAttribute("width", ancho);
      svg.setAttribute("height", alto);
      svg.setAttribute("viewBox", `0 0 ${ancho} ${alto}`);
      svg.style.left = `${caja.left}px`;
      svg.style.top = `${caja.top}px`;
      texto.setAttribute("style", `font: ${l.fuente}; letter-spacing: 0`);
      texto.setAttribute("x", l.letras.map((c) => (c.izq - caja.left).toFixed(2)).join(" "));
      texto.setAttribute("y", (l.base - caja.top).toFixed(2));
      texto.textContent = l.letras.map((c) => c.letra).join("");
      blur.setAttribute("stdDeviation", limitar(l.tam * 0.022, 1.3, 3.6).toFixed(2));
    },
    // (x, y) y la forma, en coordenadas de la capa; "alcance": radio de letra que se funde.
    dibujar(x, y, forma, alcance, color) {
      zona.setAttribute("cx", x.toFixed(1));
      zona.setAttribute("cy", y.toFixed(1));
      zona.setAttribute("r", alcance.toFixed(1));
      path.setAttribute("d", forma);
      g.setAttribute("fill", color);
      svg.style.visibility = "visible";
    },
    esconder() {
      svg.style.visibility = "hidden";
    },
  };
}

function iniciar() {
  if (!marek || !titulos.length || !nav) return;
  raiz.classList.add("gota-activa");

  const gota = capa("gota-principal", 160);
  const liquida = capaLiquida();

  // Colores: el acento, el de la bola del riel (cambia por sección) y el de cada proyecto.
  const muestra = document.createElement("span");
  muestra.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  nav.append(muestra);
  const leer = (valor) => {
    muestra.style.color = valor;
    return getComputedStyle(muestra).color;
  };
  let colorAcento = "";
  let colorRiel = "";
  const colorTitulo = new Map();
  const leerColores = () => {
    colorAcento = leer("var(--hi)");
    colorRiel = leer("var(--bola-color)");
    titulos.forEach((t) => colorTitulo.set(t, leer(getComputedStyle(t.closest(".caso")).getPropertyValue("--acento") || "var(--hi)")));
  };
  const mezclar = (a, b, t) => {
    const ca = a.match(/\d+(\.\d+)?/g).map(Number);
    const cb = b.match(/\d+(\.\d+)?/g).map(Number);
    return `rgb(${ca.slice(0, 3).map((v, i) => Math.round(lerp(v, cb[i], t))).join(",")})`;
  };

  let letras = null;
  let r = 8;
  let rRiel = 8;
  let barraIzquierda = true;
  let caja = { left: 0, top: 0 }; // la barra es fija: se mide al cambiar el tamaño
  let cajasTitulo = new Map(); // títulos en coordenadas del documento (sin leer el DOM por cuadro)
  function medir() {
    r = radioGota();
    rRiel = innerWidth >= 1360 ? 10 : innerWidth >= 720 ? 8 : 7;
    letras = letrasDeMarek(r);
    if (letras) liquida.medir(letras, r);
    const cn = nav.getBoundingClientRect();
    caja = { left: cn.left, top: cn.top };
    if (letras) {
      barraIzquierda = caja.left < letras.punto.x - scrollX;
    }
    cajasTitulo = new Map(
      titulos.map((t) => {
        const c = t.getBoundingClientRect();
        return [t, { top: c.top + scrollY, bottom: c.bottom + scrollY, left: c.left + scrollX, tam: parseFloat(getComputedStyle(t).fontSize) }];
      }),
    );
    leerColores();
    pedir();
  }

  // Dónde está la bola del riel (en la pantalla).
  const enRiel = () => {
    const e = nav.estadoBola ?? { y: 0, estiramiento: 0 };
    return { x: caja.left, y: caja.top + e.y, estiramiento: e.estiramiento };
  };

  // Punto del recorrido a una distancia s (en la pantalla). Tramos: por adentro de las letras
  // (de la "k" a la "M"), la salida hasta la línea de la barra (si la barra está del lado de la
  // "k", pasa por debajo de la palabra, así nunca cruza texto) y la barra hasta la bola.
  // Apenas sale de la "M" el camino de salida queda fijo en la pantalla: si siguiera atado a la
  // palabra (que sube con la página), la gota subiría y después bajaría hasta la bola.
  let salidaFija = null;
  function armarTramos(riel) {
    const cam = letras.camino;
    const fin = cam[cam.length - 1];
    let puntos = salidaFija;
    if (!puntos) {
      const e = { x: fin.x - scrollX, y: fin.y - scrollY };
      puntos = [e];
      if (barraIzquierda) puntos.push({ x: riel.x, y: e.y });
      else {
        const abajo = letras.base + letras.tam * 0.16 - scrollY;
        puntos.push({ x: e.x - r, y: abajo }, { x: riel.x, y: abajo });
      }
      if (avance >= fin.s) salidaFija = puntos;
    }
    puntos = [...puntos];
    puntos.push({ x: riel.x, y: riel.y });
    const tramos = [];
    let s = fin.s;
    for (let i = 1; i < puntos.length; i++) {
      const l = Math.hypot(puntos[i].x - puntos[i - 1].x, puntos[i].y - puntos[i - 1].y);
      tramos.push({ a: puntos[i - 1], b: puntos[i], desde: s, largo: l });
      s += l;
    }
    return { tramos, total: s, enLetras: fin.s };
  }
  function puntoEn(s, rec) {
    const cam = letras.camino;
    if (s <= rec.enLetras) {
      s = Math.max(0, s);
      // Búsqueda binaria en el camino de las letras.
      let lo = 0;
      let hi = cam.length - 1;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (cam[m].s <= s) lo = m;
        else hi = m;
      }
      const a = cam[lo];
      const b = cam[hi];
      const u = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
      return { x: lerp(a.x, b.x, u) - scrollX, y: lerp(a.y, b.y, u) - scrollY, tramo: -1 };
    }
    for (let i = 0; i < rec.tramos.length; i++) {
      const t = rec.tramos[i];
      if (s <= t.desde + t.largo || i === rec.tramos.length - 1) {
        const u = t.largo ? limitar((s - t.desde) / t.largo) : 1;
        return { x: lerp(t.a.x, t.b.x, u), y: lerp(t.a.y, t.b.y, u), tramo: i };
      }
    }
  }

  let avance = 0; // distancia recorrida (px); va hacia lo que pide el scroll, a su ritmo
  let velocidad = 0;

  // Temblor: al frenar o al soltar una gotita, la gota se ensancha y angosta un momento.
  let temblor = { desde: -1e9, fuerza: 0 };
  const temblar = (fuerza) => {
    temblor = { desde: performance.now(), fuerza };
    pedir();
  };
  nav.addEventListener("bote", () => temblar(0.22));
  nav.addEventListener("bola", () => pedir());
  nav.addEventListener("color", () => {
    colorRiel = leer("var(--bola-color)");
    pedir();
  });

  // Títulos ya llenos y gotitas en vuelo.
  const llenos = new Set();
  const vuelos = [];

  // Llenar un título de color desde un punto (en coordenadas del documento).
  function llenar(t, punto, animado) {
    if (llenos.has(t)) return;
    llenos.add(t);
    const c = cajasTitulo.get(t);
    const ancho = t.offsetWidth;
    const altoT = t.offsetHeight;
    const gx = punto.x - c.left;
    const gy = punto.y - c.top;
    t.style.setProperty("--gx", `${gx}px`);
    t.style.setProperty("--gy", `${gy}px`);
    const total = Math.hypot(Math.max(gx, ancho - gx), Math.max(gy, altoT - gy)) + 20;
    if (!animado) {
      t.style.setProperty("--gr", `${total}px`);
      t.classList.add("gota-llena");
      return;
    }
    const inicio = performance.now();
    const paso = (ahora) => {
      const p = limitar((ahora - inicio) / 1100);
      t.style.setProperty("--gr", `${total * (1 - (1 - p) ** 3)}px`);
      if (p < 1) requestAnimationFrame(paso);
      else t.classList.add("gota-llena");
    };
    requestAnimationFrame(paso);
    salpicar(punto, colorTitulo.get(t));
  }

  // Gotitas que saltan al caer sobre el título (en su propia capa, en el documento).
  function salpicar(punto, color) {
    const lado = 140;
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "gota-salpicadura");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", lado);
    svg.setAttribute("height", lado);
    svg.setAttribute("viewBox", `${-lado / 2} ${-lado / 2} ${lado} ${lado}`);
    svg.style.transform = `translate(${punto.x - lado / 2}px, ${punto.y - lado / 2}px)`;
    document.body.append(svg);
    const gotas = Array.from({ length: 7 }, (_, k) => {
      const c = document.createElementNS(SVG, "circle");
      c.setAttribute("fill", color);
      svg.append(c);
      const ang = -Math.PI * (0.12 + (0.76 * k) / 6) + (Math.random() - 0.5) * 0.3;
      return { c, ang, vel: 2.2 + Math.random() * 2.2, tam: r * (0.22 + Math.random() * 0.25) };
    });
    const inicio = performance.now();
    const paso = (ahora) => {
      const t = (ahora - inicio) / 600;
      gotas.forEach((g) => {
        const d = g.vel * t * 20;
        g.c.setAttribute("cx", Math.cos(g.ang) * d);
        g.c.setAttribute("cy", Math.sin(g.ang) * d + 28 * t * t);
        g.c.setAttribute("r", Math.max(0, g.tam * (1 - t)));
      });
      if (t < 1) requestAnimationFrame(paso);
      else svg.remove();
    };
    requestAnimationFrame(paso);
  }

  // Dónde cae la gotita en un título: sobre su primera letra.
  const blanco = (t) => {
    const c = cajasTitulo.get(t);
    return { x: c.left + c.tam * 0.32, y: c.top + c.tam * 0.28 };
  };

  // Soltar una gotita desde el riel hasta la primera letra del título.
  function lanzar(t, desde) {
    const inicio = { x: desde.x + scrollX, y: desde.y + scrollY };
    vuelos.push({ t, inicio, hasta: blanco(t), desde: performance.now(), dur: 650, capa: capa("gota-vuela", 60) });
    llenos.add(t); // reservado: se llena al llegar
    temblar(0.35);
  }

  // La gota dentro de las letras: cabeza redonda y una cola de gotas más chicas que la sigue
  // por el mismo trazo (más larga cuanto más rápido va). Con el filtro se funden en un hilo.
  // Salpicaduras: mientras avanza por las letras suelta gotitas que saltan, caen y se achican
  // (en la capa líquida, así se despegan con un hilo). Coordenadas del documento.
  const gotitas = [];
  let recorridoDesdeGotita = 0;
  function salpicarAlPasar(p, ahora, cuanto, rc) {
    recorridoDesdeGotita += cuanto;
    const cada = rc * 2.6;
    while (recorridoDesdeGotita > cada && gotitas.length < 18) {
      recorridoDesdeGotita -= cada;
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const v = rc * (0.2 + Math.random() * 0.16);
      gotitas.push({
        x: p.x + scrollX,
        y: p.y + scrollY,
        vx: Math.cos(ang) * v - Math.sign(velocidad) * rc * 0.05,
        vy: Math.sin(ang) * v,
        tam: rc * (0.5 + Math.random() * 0.3),
        caida: rc * 0.014,
        nace: ahora,
        vida: 420 + Math.random() * 260,
      });
    }
  }
  function gotitasEn(origen, ahora) {
    let d = "";
    for (let k = gotitas.length - 1; k >= 0; k--) {
      const g = gotitas[k];
      const t = (ahora - g.nace) / g.vida;
      if (t >= 1) {
        gotitas.splice(k, 1);
        continue;
      }
      const f = (ahora - g.nace) / 16.7; // en cuadros
      const x = redondo(g.x + g.vx * f - scrollX - origen.x);
      const y = redondo(g.y + g.vy * f + g.caida * f * f - scrollY - origen.y);
      const rk = redondo(g.tam * (1 - t * t));
      if (rk > 0.3) d += ` M${x - rk} ${y} A ${rk} ${rk} 0 1 0 ${x + rk} ${y} A ${rk} ${rk} 0 1 0 ${x - rk} ${y} Z`;
    }
    return d;
  }

  function cuerpoLiquido(rec, origen, rc) {
    const sep = rc * 0.75 + Math.min(Math.abs(velocidad), 14) * 0.5;
    let d = "";
    let lejos = 0;
    for (let k = 0; k <= 6; k++) {
      const p = puntoEn(avance - k * sep, rec);
      const ox = redondo(p.x - origen.x);
      const oy = redondo(p.y - origen.y);
      const rk = redondo(rc * (1 - k * 0.12));
      d += ` M${ox - rk} ${oy} A ${rk} ${rk} 0 1 0 ${ox + rk} ${oy} A ${rk} ${rk} 0 1 0 ${ox - rk} ${oy} Z`;
      lejos = k * sep;
    }
    return { d, lejos };
  }

  let pedido = false;
  let primeraVez = true;
  function cuadro(ahora) {
    pedido = false;
    if (!letras || letras.camino.length < 2) return;
    let seguir = false;
    const s = scrollY;
    const alto = innerHeight;
    const riel = enRiel();

    // Temblor que se apaga solo.
    const tt = (ahora - temblor.desde) / 1000;
    const tiembla = tt < 0.9 ? temblor.fuerza * Math.sin(tt * 26) * Math.exp(-tt * 5) : 0;
    if (tt < 0.9) seguir = true;

    // El scroll dice hasta dónde debería llegar; la gota va a su ritmo (fluye, sin saltar)
    // aunque se baje rápido: hasta "finLetras" recorre las letras y en 90 px más llega a la bola.
    const rec = armarTramos(riel);
    // Sin retroceso: la gota sale de la "M" justo cuando la palabra (que sube con la página)
    // llega a la altura de la bola, así se une a la barra de costado y desde ahí sólo baja.
    const salida = barraIzquierda ? letras.camino[letras.camino.length - 1].y : letras.base + letras.tam * 0.16;
    const tramoSalida = 60;
    // Scroll en el que la salida queda a la altura de la bola: ahí deja la "M".
    const finLetras = limitar(salida - riel.y, 110, 1200);
    const objetivo =
      s <= finLetras ? (s / finLetras) * rec.enLetras : lerp(rec.enLetras, rec.total, limitar((s - finLetras) / tramoSalida));
    if (primeraVez) avance = objetivo;
    if (avance < rec.enLetras) salidaFija = null;
    const antes = avance;
    // Si "Marek" ya salió de la pantalla (se bajó rápido), no tiene sentido que siga por las
    // letras donde nadie la ve: saltea lo que falta y va directo a la barra.
    if (objetivo > avance && avance < rec.enLetras && letras.base - s < 70) avance = rec.enLetras;
    // Lo mismo con la salida hacia la barra si pasa por arriba de la pantalla: entra por la barra.
    const ultimoTramo = rec.tramos[rec.tramos.length - 1];
    if (objetivo > avance && avance >= rec.enLetras && puntoEn(avance, rec).y < -r * 3) {
      avance = Math.max(avance, ultimoTramo.desde + Math.max(0, -ultimoTramo.a.y - r * 3));
    }
    const falta = objetivo - avance;
    // Cuanto más atrasada, más rápido: nunca tarda más de ~20 cuadros en alcanzar al scroll.
    const tope = Math.max(11, Math.abs(falta) / 20);
    avance += Math.abs(falta) < 0.4 ? falta : limitar(falta * (Math.abs(falta) > 60 ? 0.2 : 0.12), -tope, tope) + Math.sign(falta) * 0.4;
    if (Math.abs(objetivo - avance) > 0.4) seguir = true;
    velocidad = lerp(velocidad, avance - antes, 0.35);
    if (Math.abs(velocidad) > 0.05) seguir = true;
    const enBarra = avance >= rec.total - 0.5;
    const ultimo = rec.tramos[rec.tramos.length - 1];

    const blando = (v, ancho) => limitar(v / ancho); // entra y sale suave de cada tramo
    if (avance <= 0.4) {
      // Punto final de "Marek.": redondo, apoyado en la línea.
      const p = puntoEn(0, rec);
      gota.mover(p.x, p.y, 0, circulo(redondo(r)), colorAcento, 1 + tiembla);
      gota.aplastar(1);
      liquida.esconder();
    } else if (avance < rec.enLetras + r * 4) {
      // Por adentro de las letras: la gota y la letra son el mismo líquido. Donde pasa, el trazo
      // se hincha; al cruzar de una letra a otra se estira un hilo que después se corta.
      const p = puntoEn(avance, rec);
      const origen = { x: liquida.caja.left - scrollX, y: liquida.caja.top - scrollY };
      // Del tamaño del trazo: en letras chicas (celular) una gota grande borraría la palabra.
      const rc = lerp(r, limitar(letras.tam * 0.055, 3, r * 0.85), blando(avance, r * 3));
      const { d, lejos } = cuerpoLiquido(rec, origen, rc);
      salpicarAlPasar(p, ahora, Math.abs(avance - antes), rc);
      liquida.dibujar(p.x - origen.x, p.y - origen.y, d + gotitasEn(origen, ahora), r * 3.2 + lejos, colorAcento);
      if (gotitas.length) seguir = true;
      gota.esconder();
      seguir = true;
    } else if (!enBarra && avance < ultimo.desde) {
      // Saliendo hasta la barra: gota con la punta hacia atrás, cambia al color del riel.
      const p = puntoEn(avance, rec);
      const sig = puntoEn(avance + 2, rec);
      const giro = (Math.atan2(sig.y - p.y, sig.x - p.x) * 180) / Math.PI - 90;
      liquida.esconder();
      const u = suave(limitar((avance - rec.enLetras) / Math.max(1, ultimo.desde - rec.enLetras)));
      const rr = lerp(r * 0.85, rRiel, u);
      const estira = 1.5 + Math.min(Math.abs(velocidad), 12) * 0.08;
      gota.mover(p.x, p.y, giro, formaGota(redondo(rr), redondo(rr * estira)), mezclar(colorAcento, colorRiel, u));
      gota.aplastar(1);
      seguir = true;
    } else if (!enBarra) {
      // Por la línea de la barra hasta el lugar de la bola.
      const p = puntoEn(avance, rec);
      liquida.esconder();
      const giro = riel.y < ultimo.a.y ? 180 : 0;
      gota.mover(riel.x, p.y, giro, formaGota(redondo(rRiel), redondo(rRiel * 2.05)), colorRiel);
      gota.aplastar(1);
      seguir = true;
    } else {
      // En la barra: la gota es la bola. Panza redonda y punta larga hacia arriba; se estira
      // con la velocidad y tiembla al frenar o al soltar una gotita.
      avance = Math.min(avance, rec.total);
      liquida.esconder();
      const e = riel.estiramiento ?? 0;
      gota.mover(riel.x, riel.y, 0, formaGota(redondo(rRiel / Math.sqrt(1 + e * 0.5)), redondo(rRiel * (2.05 + e * 2.4))), colorRiel, 1 + tiembla);
      gota.aplastar(1);
    }

    // Títulos: cuando uno llega a la mitad de la pantalla, la gota del riel le tira una gotita.
    // Los que ya quedaron arriba (por un salto con un link o la bola) se llenan directo.
    for (const t of titulos) {
      if (llenos.has(t)) continue;
      const c = cajasTitulo.get(t);
      const arriba = c.top - s;
      if (c.bottom - s < 0 || (primeraVez && arriba < alto * 0.55)) llenar(t, blanco(t), false);
      else if (arriba < alto * 0.55 && enBarra) lanzar(t, riel);
    }
    primeraVez = false;

    // Gotitas en vuelo: un arco del riel a la letra, con la punta hacia atrás.
    for (let k = vuelos.length - 1; k >= 0; k--) {
      const v = vuelos[k];
      const p = limitar((ahora - v.desde) / v.dur);
      const salto = Math.min(160, Math.abs(v.hasta.x - v.inicio.x) * 0.35 + 40);
      const lugar = (u) => ({
        x: lerp(v.inicio.x, v.hasta.x, u),
        y: lerp(v.inicio.y, v.hasta.y, u) - Math.sin(Math.PI * u) * salto,
      });
      const u = suave(p);
      const pt = lugar(u);
      const sig = lugar(suave(Math.min(1, p + 0.03)));
      const giro = (Math.atan2(sig.y - pt.y, sig.x - pt.x) * 180) / Math.PI - 90;
      v.capa.mover(pt.x - scrollX, pt.y - scrollY, giro, formaGota(redondo(rRiel * 0.75), redondo(rRiel * 1.7)), mezclar(colorRiel, colorTitulo.get(v.t), u));
      if (p >= 1) {
        v.capa.svg.remove();
        vuelos.splice(k, 1);
        llenos.delete(v.t);
        llenar(v.t, v.hasta, true);
      } else seguir = true;
    }

    if (seguir) pedir();
  }

  function pedir() {
    if (!pedido) {
      pedido = true;
      requestAnimationFrame(cuadro);
    }
  }

  let espera;
  const remedir = () => {
    clearTimeout(espera);
    espera = setTimeout(medir, 150);
  };
  addEventListener("scroll", pedir, { passive: true });
  addEventListener("resize", remedir);
  addEventListener("load", remedir);
  document.fonts?.ready.then(remedir);
  new ResizeObserver(remedir).observe(document.body);
  const alCambiarTema = () => {
    leerColores();
    pedir();
  };
  new MutationObserver(alCambiarTema).observe(raiz, { attributes: true, attributeFilter: ["data-tema"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", alCambiarTema);
  medir();
}

// Arranca cuando termina la entrada (la esfera ya llegó a la "k") o enseguida si no hay entrada.
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const listo = () => !raiz.classList.contains("con-intro");
  if (listo()) iniciar();
  else {
    const obs = new MutationObserver(() => {
      if (listo()) {
        obs.disconnect();
        iniciar();
      }
    });
    obs.observe(raiz, { attributes: true, attributeFilter: ["class"] });
  }
}
