/*
 * The one thing `tsc --noEmit` needs to know about the virtual module
 * build/plugin.ts creates. `npm run build:de` runs `tsc --noEmit` BEFORE
 * `vite build`, so nothing here may depend on a build-generated .ts file —
 * this declaration is committed, and it is all tsc ever sees.
 */
declare module 'spur:catalog' {
  const catalog: import('./types').Catalog;
  export default catalog;
}
