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
// "k") y la cima de cada letra, donde rebota el punto al ir hacia la barra. En coordenadas del
// documento, sin contar animaciones del texto. La entrada (intro3d.js) aterriza en el punto.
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
  lienzoMedir.font = `${estilo.fontStyle} ${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
  const cadena = texto.textContent;
  const cimas = [];
  let base = 0;
  let finTinta = 0;
  for (let i = 0; i < cadena.length; i++) {
    if (!cadena[i].trim()) continue;
    const rango = document.createRange();
    rango.setStart(texto, i);
    rango.setEnd(texto, i + 1);
    const c = rango.getBoundingClientRect();
    const m = lienzoMedir.measureText(cadena[i]);
    const izq = c.left - dx + scrollX;
    base = c.top - dy + scrollY + (m.fontBoundingBoxAscent ?? tam * 0.8);
    const tintaI = izq - (m.actualBoundingBoxLeft ?? 0);
    const tintaD = izq + (m.actualBoundingBoxRight ?? c.width);
    const alto = m.actualBoundingBoxAscent ?? tam * 0.5;
    // La cursiva corre la parte de arriba de la letra hacia la derecha.
    cimas.push({ x: (tintaI + tintaD) / 2 + alto * 0.1, y: base - alto - r * 0.95 });
    finTinta = tintaD;
  }
  return { punto: { x: finTinta + tam * 0.05 + r, y: base - r }, cimas, tam };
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

function iniciar() {
  if (!marek || !titulos.length || !nav) return;
  raiz.classList.add("gota-activa");

  const gota = capa("gota-principal");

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
  let saltos = []; // puntos donde se apoya: el punto final y las cimas de las letras
  function medir() {
    r = radioGota();
    rRiel = innerWidth >= 1360 ? 10 : innerWidth >= 720 ? 8 : 6;
    letras = letrasDeMarek(r);
    if (letras) {
      // Si la barra está del lado de la "M", rebota letra por letra (k, e, r, a, M) hasta ella;
      // si está del lado de la "k", salta directo desde el punto.
      const barraIzquierda = nav.getBoundingClientRect().left < letras.punto.x - scrollX;
      saltos = barraIzquierda ? [letras.punto, ...[...letras.cimas].reverse()] : [letras.punto];
    }
    leerColores();
    pedir();
  }

  // Cuánto hay que bajar para llegar a la barra (mientras "Marek" se sigue viendo).
  const RECORRIDO = () => (letras ? limitar(letras.cimas[0].y - 140, 120, 320) : 240);
  let avance = 0; // saltos hechos (con decimales); va hacia lo que pide el scroll a su ritmo

  // Dónde está la bola del riel (en la pantalla).
  const enRiel = () => {
    const caja = nav.getBoundingClientRect();
    const e = nav.estadoBola ?? { y: 0, estiramiento: 0 };
    return { x: caja.left, y: caja.top + e.y, estiramiento: e.estiramiento };
  };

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
    const caja = t.getBoundingClientRect();
    const gx = punto.x - scrollX - caja.left;
    const gy = punto.y - scrollY - caja.top;
    t.style.setProperty("--gx", `${gx}px`);
    t.style.setProperty("--gy", `${gy}px`);
    const total = Math.hypot(Math.max(gx, caja.width - gx), Math.max(gy, caja.height - gy)) + 20;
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

  // Soltar una gotita desde el riel hasta la primera letra del título.
  function lanzar(t, desde) {
    const caja = t.getBoundingClientRect();
    const tam = parseFloat(getComputedStyle(t).fontSize);
    const hasta = { x: caja.left + tam * 0.32 + scrollX, y: caja.top + tam * 0.28 + scrollY };
    const inicio = { x: desde.x + scrollX, y: desde.y + scrollY };
    vuelos.push({ t, inicio, hasta, desde: performance.now(), dur: 650, capa: capa("gota-vuela", 60) });
    llenos.add(t); // reservado: se llena al llegar
    temblar(0.35);
  }

  let pedido = false;
  let primeraVez = true;
  function cuadro(ahora) {
    pedido = false;
    if (!letras) return;
    let seguir = false;
    const s = scrollY;
    const alto = innerHeight;
    const riel = enRiel();

    // Temblor que se apaga solo.
    const tt = (ahora - temblor.desde) / 1000;
    const tiembla = tt < 0.9 ? temblor.fuerza * Math.sin(tt * 26) * Math.exp(-tt * 5) : 0;
    if (tt < 0.9) seguir = true;

    // Saltos: el scroll dice hasta dónde debería llegar; el punto va a su ritmo (cada salto
    // completo, sin teletransportarse) aunque se baje rápido. Tramos: de apoyo en apoyo (punto
    // final y cimas de las letras), un salto hasta la línea de la barra a esa misma altura (así
    // nunca cruza el texto de arriba) y una subida por la barra hasta el lugar de la bola.
    const total = saltos.length + 1;
    const objetivo = limitar(s / RECORRIDO()) * total;
    if (primeraVez) avance = objetivo;
    const paso = 1 / 15; // un tramo cada ~15 cuadros
    avance += limitar(objetivo - avance, -paso, paso);
    if (Math.abs(objetivo - avance) > 1e-3) seguir = true;
    const enBarra = avance >= total - 1e-3;
    const apoyo = (k) => ({ x: saltos[k].x - scrollX, y: saltos[k].y - scrollY });
    const ultimo = apoyo(saltos.length - 1);
    const pieBarra = { x: riel.x, y: ultimo.y };

    if (avance <= 1e-3) {
      // Punto final de "Marek.": redondo, apoyado en la línea.
      const p = apoyo(0);
      gota.mover(p.x, p.y, 0, circulo(redondo(r)), colorAcento, 1 + tiembla);
    } else if (avance < total - 1) {
      // Saltando: de un apoyo al siguiente (o a la barra) por un arco. Se aplasta al caer y
      // despegar, y en el aire se estira apenas con la punta hacia atrás.
      const i = Math.floor(avance);
      const u = avance - i;
      const a = apoyo(i);
      const aBarra = i + 1 >= saltos.length;
      const b = aBarra ? pieBarra : apoyo(i + 1);
      const altura = aBarra ? Math.min(40, 16 + Math.abs(b.x - a.x) * 0.08) : 26 + Math.abs(b.x - a.x) * 0.18;
      const lugar = (v) => ({ x: lerp(a.x, b.x, v), y: lerp(a.y, b.y, v) - Math.sin(Math.PI * v) * altura });
      const pt = lugar(u);
      const sig = lugar(Math.min(1, u + 0.02));
      const giro = (Math.atan2(sig.y - pt.y, sig.x - pt.x) * 180) / Math.PI - 90;
      const rr = aBarra ? lerp(r, rRiel, suave(u)) : r;
      const color = aBarra ? mezclar(colorAcento, colorRiel, suave(u)) : colorAcento;
      const piso = Math.min(u, 1 - u);
      if (piso < 0.12) {
        const ap = 1 - piso / 0.12;
        gota.mover(pt.x, pt.y + rr * 0.25 * ap, 0, circulo(redondo(rr)), color, 1 + 0.35 * ap);
        gota.aplastar(1 - 0.28 * ap);
      } else {
        gota.mover(pt.x, pt.y, giro, formaGota(redondo(rr), redondo(rr * 1.5)), color);
        gota.aplastar(1);
      }
      seguir = true;
    } else if (!enBarra) {
      // Subiendo (o bajando) por la línea de la barra hasta el lugar de la bola.
      const u = suave(avance - (total - 1));
      const y = lerp(pieBarra.y, riel.y, u);
      const giro = riel.y < pieBarra.y ? 180 : 0;
      gota.mover(riel.x, y, giro, formaGota(redondo(rRiel), redondo(rRiel * 2.05)), colorRiel);
      gota.aplastar(1);
      seguir = true;
    } else {
      // En la barra: la gota es la bola. Panza redonda y punta larga hacia arriba; se estira
      // con la velocidad y tiembla al frenar o al soltar una gotita.
      const e = riel.estiramiento ?? 0;
      gota.mover(riel.x, riel.y, 0, formaGota(redondo(rRiel / Math.sqrt(1 + e * 0.5)), redondo(rRiel * (2.05 + e * 2.4))), colorRiel, 1 + tiembla);
      gota.aplastar(1);
    }

    // Títulos: cuando uno llega a la mitad de la pantalla, la gota del riel le tira una gotita.
    // Los que ya quedaron arriba (por un salto con un link o la bola) se llenan directo.
    for (const t of titulos) {
      if (llenos.has(t)) continue;
      const caja = t.getBoundingClientRect();
      if (caja.bottom < 0 || (primeraVez && caja.top < alto * 0.55)) {
        const tam = parseFloat(getComputedStyle(t).fontSize);
        llenar(t, { x: caja.left + tam * 0.32 + scrollX, y: caja.top + tam * 0.28 + scrollY }, false);
      } else if (caja.top < alto * 0.55 && enBarra) {
        lanzar(t, riel);
      }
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
