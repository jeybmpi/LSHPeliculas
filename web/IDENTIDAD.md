# Identidad visual: Doble función

**Doble función** es el nombre de marca del buscador (en cine, la doble función son dos películas que se proyectan juntas).
El nombre largo, *Buscador de películas parecidas con LSH*, queda como descriptor debajo. Para cambiar el nombre basta con
editar `web/src/componentes/Marca.jsx` y el `<title>` de `web/index.html`.

## La idea

Cada película es el conjunto de usuarios a los que les gustó, y dos películas se parecen en lo que esos conjuntos
comparten: el Jaccard. La marca es ese dibujo: **dos círculos y la lente que comparten**.

- **Modo claro, tinta sobre papel.** Rojo y turquesa se imprimen uno sobre otro y donde se cruzan queda la tinta oscura del texto.
- **Modo oscuro, luz proyectada.** Los mismos colores, pero la luz se suma: el cruce es lo más claro de la pantalla.

El dibujo no es solo logo. En **Buscar parecidas**, cada resultado lleva su propio dibujo, y el solapamiento es exactamente su
Jaccard (área de la lente dividida entre el área total, calculada en `distanciaVenn`, `web/src/logica.js`). Los círculos son
siempre iguales: el dibujo cuenta cuánto se parecen, no cuántos usuarios tiene cada película.

## Color

| Nombre | Claro | Oscuro | Uso |
|---|---|---|---|
| Tinta A (rojo) | `#d32f46` | `#ff5c70` | Película elegida, acciones, foco, pestaña activa |
| Tinta B (turquesa) | `#12a5bb` | `#3dd0e4` | Película parecida, datos |
| Intersección | `#12203f` | `#ffe6f2` | Lo que comparten |
| Fondo | `#f6f7f9` | `#0b1022` | Página |
| Superficie | `#e9ecf2` | `#151c36` | Paneles, cabeceras de tabla |
| Texto | `#101c3a` | `#edf0fa` | Texto principal |

Regla: **rojo = hacer algo, turquesa = datos**. El ámbar queda reservado para avisos y colisiones (nunca es color de marca).
Los pares de colores de texto y de controles cumplen contraste WCAG AA en los dos modos.

## Tipografía

- **Bricolage Grotesque** (titulares y nombre, ancho 86): una grotesca con carácter, para el nombre y los títulos de sección.
- **Atkinson Hyperlegible Next** (texto, formularios y tablas): diseñada para que no se confundan letras ni cifras, algo
  útil en un proyecto lleno de números, tablas y valores de Jaccard.

Las dos fuentes se instalan con `npm install` (paquetes `@fontsource`) y se sirven desde el propio proyecto: no hay llamadas a Google Fonts.

## Movimiento

Hay uno solo "porque sí": al abrir la página, los círculos del signo se acercan y aparece la lente. Además, el mensaje de
*cargando* usa los mismos círculos acercándose y alejándose. Con `prefers-reduced-motion` todo queda quieto.

## Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Colores, fuentes y medidas | Variables al inicio de `web/src/estilos.css` |
| Signo y nombre | `web/src/componentes/Marca.jsx` |
| Dibujo del Jaccard | `web/src/componentes/Venn.jsx` y `distanciaVenn` en `web/src/logica.js` |
| Ícono de la pestaña | `web/public/favicon.svg` (cambia solo con el modo claro/oscuro) |
