# Invoice Spike Scout

Crea una app web en español llamada "Alerta de precios" para dueños de restaurantes.

1. El usuario sube una factura de proveedor en PDF o imagen.
2. Usando IA, extrae proveedor, fecha, producto, cantidad, unidad y precio unitario.
3. Muestra los datos en una tabla editable y pide confirmación antes de guardarlos.
4. Compara cada precio con la factura anterior del mismo proveedor y resalta las subidas de más del 5 %, con el impacto en euros según la cantidad.
5. Muestra un resumen en lenguaje sencillo: qué subió, cuánto cuesta y qué revisar.
6. Si la IA no está segura de un dato, márcalo para revisión; no lo inventes.

Diseño limpio y pensado para móvil. Sin registro de usuarios.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/1d45621f-0bf0-4dfc-8e23-30ba6ca7beb0).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
