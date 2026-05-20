---
title: "Usa console.table en lugar de console.log"
seoTitle: "Usa console.table en lugar de console.log para mostrar un objeto"
seoDescription: "Aprende como utilizar console.table para mostrar de una forma visual los datos que contienen tus Array u objetos."
datePublished: Mon Feb 21 2022 19:58:12 GMT+0000 (Coordinated Universal Time)
cuid: ckzx4fl1h00tv14nvckd7bsbp
slug: usa-consoletable-en-lugar-de-consolelog
cover: https://cdn.hashnode.com/res/hashnode/image/upload/v1645475742436/m-tOX4dCp.png
tags: javascript, tips, logging, programming-tips

---

Una forma interesante de mostrar los resultados de un array o un objeto es utilizar `console.table`. Esta función toma un argumento obligatorio: `data`, que debe ser un `array` o un `objeto`, y un parámetro adicional: `columns`.

## Colecciones de tipos primitivos
```javascript
// Array de string
console.table(['Manzana', 'Pera', 'Melón']);
```

![image.png](https://cdn.hashnode.com/res/hashnode/image/upload/v1645472655115/WDgKzSjm4.png)

```javascript
// Objeto con propiedades de tipo strings
function Persona(nombres, apellidos) {
  this.nombres = nombres;
  this.apellidos = apellidos;
}

var yo = new Persona("Fernando", "Barrios");

console.table(yo);
```
![image.png](https://cdn.hashnode.com/res/hashnode/image/upload/v1645472681381/Q4nwYb5s3.png)

## Colecciones de tipos compuestos

Si `data` es un `array` y sus elementos son `array`, o bien cuando `data` sea un objeto y sus propiedades sean un `array` sus propiedades o elementos se enumerarán en la fila.

```javascript
// un array de arrays

var personas = [["Fernando", "Barrios"], ["Juan", "Carlos"], ["Carmen", "María"]]
console.table(personas);
```
![image.png](https://cdn.hashnode.com/res/hashnode/image/upload/v1645472977487/dX1V6mO36.png)

```javascript
// un array de objetos

console.table([{
    nombre: "Fernando",
    apellido: "Barrios"
}, {
    nombre: "John",
    apellido: "Doe"
}])
```
![image.png](https://cdn.hashnode.com/res/hashnode/image/upload/v1645473295171/uvxmrnE5k.png)

## Restringiendo las columnas mostradas
```javascript
// un array de objetos, donde se mostrará solo la columna apellido

console.table([{
    nombre: "Fernando",
    apellido: "Barrios"
}, {
    nombre: "John",
    apellido: "Doe"
}], ['apellido'])
```
![image.png](https://cdn.hashnode.com/res/hashnode/image/upload/v1645473387454/tID3Hq0Kv.png)
