# Amigo invisible

Web para sortear el amigo invisible con un enlace, sin cuentas.

## Cómo se usa

1. Crea un grupo y comparte el enlace.
2. Cada persona entra y mete su papeleta con su nombre.
3. Con 3 o más, cualquiera del grupo pulsa **Sortear**.
4. Cada uno desdobla su papeleta y la guarda en fotos.

Cada papeleta solo se ve desde el navegador con el que se apuntó esa persona, o con su enlace privado.
Los grupos se borran solos a los 120 días.

## Desarrollo

No tiene dependencias.

```bash
npm run dev     # http://localhost:8787, con los datos en memoria
npm test
```

## Despliegue

Vercel (plan gratuito Hobby) con una base de datos Upstash Redis, también gratuita.

1. Importa el repositorio en Vercel.
2. En el proyecto, **Storage → Upstash → Redis**, plan Free, y conéctala al proyecto.
3. Vuelve a desplegar para que se apliquen las variables de entorno.

La fuente Caveat se distribuye bajo la licencia OFL (`public/caveat-LICENSE.txt`).
