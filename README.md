# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Seguridad de la API local

- La API escucha solo en `127.0.0.1` y rechaza (421) cualquier cabecera `Host` que no esté en
  `ALLOWED_HOSTS` (por defecto `localhost:<API_PORT>` y `127.0.0.1:<API_PORT>`), lo que bloquea ataques de DNS rebinding.
- Todas las rutas `/api` exigen la cabecera `X-API-Token` igual a `API_TOKEN` del `.env`.
  Si no se define, la API genera uno aleatorio al arrancar y lo muestra en consola.
- En desarrollo, el proxy de Vite (`vite.config.ts`) lee `API_TOKEN` del `.env` y añade la cabecera
  en cada petición a `/api`; el token no se incluye en el código del navegador. Por eso **define `API_TOKEN` en `.env`**
  antes de ejecutar `npm run api` y `npm run dev`.
- `DB_USER` y `DB_PASSWORD` son obligatorios (la API no arranca con `root` sin contraseña).
