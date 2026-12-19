'use strict';

/**
 * Qué versión publicar y si hay que publicarla. Lo usa .github/workflows/ci.yml
 * (ver docs/decisiones/0010-integracion-y-publicacion-continuas.md).
 *
 * - El número sale de las etiquetas v<x.y.z> de las versiones ya publicadas: la siguiente sube el último
 *   número (1.0.4 → 1.0.5). Si package.json dice una versión mayor (puesta a mano, por ejemplo 1.1.0), se usa esa.
 * - Solo se publica desde main, nunca en una pull request.
 * - Solo se publica si cambia la app desde la última versión: si solo cambian documentos, pruebas o la
 *   integración continua, la app sería la misma y le saldría el aviso de versión nueva para nada.
 * - Nunca se publica un commit que ya tiene versión, ni uno más antiguo que la última versión publicada.
 *
 * Se ejecuta desde la raíz del repositorio. Escribe «version=...» y «publicar=true|false» (para $GITHUB_OUTPUT)
 * y el motivo en la salida de errores y en el resumen de la ejecución.
 */

const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)$/;

/** Ficheros que no van en la app instalada. */
const NOT_IN_APP = [
  /^docs\//,
  /^tests\//,
  /^\.github\//,
  /^\.vscode\//,
  /^[^/]+\.md$/i,
  /^\.gitignore$/,
  /^playwright\.config\.ts$/,
  /^vitest\.config\.mts$/,
];

/** @returns {number[] | undefined} [mayor, menor, parche] */
function parseVersion(text) {
  const match = VERSION.exec(String(text).trim());
  return match ? match.slice(1, 4).map(Number) : undefined;
}

function compareVersions(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function highestVersion(tags) {
  return tags.map(parseVersion).filter(Boolean).sort(compareVersions).pop();
}

const format = (version) => version.join('.');

/** La versión siguiente: un número más que la última publicada, o la de package.json si es mayor. */
function nextVersion(packageVersion, tags) {
  const own = parseVersion(packageVersion);
  if (!own) throw new Error(`La versión de package.json tiene que ser x.y.z, y es «${packageVersion}».`);
  const latest = highestVersion(tags);
  if (!latest || compareVersions(own, latest) > 0) return format(own);
  return format([latest[0], latest[1], latest[2] + 1]);
}

function affectsApp(file) {
  return !NOT_IN_APP.some((pattern) => pattern.test(file));
}

/**
 * @param {object} input
 * @param {string} input.packageVersion la de package.json
 * @param {string[]} input.tags todas las etiquetas del repositorio
 * @param {string[]} input.headTags las etiquetas del commit que se prueba
 * @param {boolean} input.latestIsAncestor si la última versión publicada es anterior a este commit
 * @param {string[]} input.changedFiles los ficheros cambiados desde la última versión publicada
 * @param {string} input.event GITHUB_EVENT_NAME
 * @param {string} input.ref GITHUB_REF
 * @returns {{ version: string, publish: boolean, reason: string }}
 */
function planRelease({ packageVersion, tags, headTags, latestIsAncestor, changedFiles, event, ref }) {
  const version = nextVersion(packageVersion, tags);
  const latest = highestVersion(tags);
  const published = highestVersion(headTags);
  const skip = (reason) => ({ version, publish: false, reason });

  if (event === 'pull_request') return skip(`Pull request: se prueba, pero no se publica. Al fusionarla se publicaría la ${version}.`);
  if (ref !== 'refs/heads/main') return skip('Solo se publica desde main.');
  if (published) {
    return { version: format(published), publish: false, reason: `Este commit ya está publicado como v${format(published)}.` };
  }
  if (latest && !latestIsAncestor) {
    return skip(`La v${format(latest)} no es anterior a este commit (¿es un commit antiguo, o se reescribió main?): no se publica.`);
  }
  if (latest && !changedFiles.some(affectsApp)) {
    return skip(`Desde la v${format(latest)} solo han cambiado documentos, pruebas o la integración continua: la app es la misma y no se publica.`);
  }
  return { version, publish: true, reason: `Se publica la versión ${version}.` };
}

function git(...args) {
  return execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8' })
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function isAncestor(commit, descendant) {
  const { status } = spawnSync('git', ['merge-base', '--is-ancestor', commit, descendant]);
  if (status !== 0 && status !== 1) throw new Error(`git merge-base falló (${status}).`);
  return status === 0;
}

function main() {
  const packageVersion = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
  const tags = git('tag', '--list', 'v*');
  const latest = highestVersion(tags);
  const latestTag = latest && tags.find((tag) => compareVersions(parseVersion(tag), latest) === 0);
  const plan = planRelease({
    packageVersion,
    tags,
    headTags: git('tag', '--points-at', 'HEAD', '--list', 'v*'),
    latestIsAncestor: latestTag ? isAncestor(latestTag, 'HEAD') : false,
    changedFiles: latestTag ? git('diff', '--name-only', latestTag, 'HEAD') : [],
    event: process.env['GITHUB_EVENT_NAME'] ?? '',
    ref: process.env['GITHUB_REF'] ?? '',
  });
  console.error(plan.reason);
  if (process.env['GITHUB_STEP_SUMMARY']) {
    fs.appendFileSync(process.env['GITHUB_STEP_SUMMARY'], `### Versión\n\n${plan.reason}\n`);
  }
  process.stdout.write(`version=${plan.version}\npublicar=${plan.publish}\n`);
}

if (require.main === module) main();

module.exports = { nextVersion, planRelease, affectsApp };
