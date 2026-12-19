import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = path.resolve(__dirname, '../../../.github/scripts/next-version.js');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { nextVersion, planRelease, affectsApp } = require(SCRIPT);

describe('nextVersion', () => {
  it('la primera versión es la de package.json', () => {
    expect(nextVersion('1.0.0', [])).toBe('1.0.0');
  });

  it('sube el último número de la última versión publicada', () => {
    expect(nextVersion('1.0.0', ['v1.0.0', 'v1.0.1'])).toBe('1.0.2');
  });

  it('compara los números como números, no como texto', () => {
    expect(nextVersion('1.0.0', ['v1.0.9', 'v1.0.10', 'v1.0.2'])).toBe('1.0.11');
  });

  it('usa la de package.json si es mayor (un salto puesto a mano)', () => {
    expect(nextVersion('1.1.0', ['v1.0.7'])).toBe('1.1.0');
    expect(nextVersion('1.1.0', ['v1.0.7', 'v1.1.0'])).toBe('1.1.1');
  });

  it('no hace caso de las etiquetas que no son una versión x.y.z', () => {
    expect(nextVersion('1.0.0', ['v1.0.3', 'prueba', 'v2.0.0-beta.1', 'v1.0'])).toBe('1.0.4');
  });

  it('no sigue si la versión de package.json está mal escrita', () => {
    expect(() => nextVersion('1.0', [])).toThrow(/x\.y\.z/);
  });
});

describe('affectsApp', () => {
  it('cuenta como parte de la app todo lo que no es documentación, pruebas o integración continua', () => {
    for (const file of ['src/app/app.component.ts', 'main.js', 'electron/updates.js', 'package.json', 'package-lock.json',
      'electron-builder.yml', 'build/icon.png', 'angular.json', 'src/assets/notas.md']) {
      expect(affectsApp(file), file).toBe(true);
    }
    for (const file of ['docs/plan.md', 'tests/e2e/app.ts', '.github/workflows/ci.yml', '.github/scripts/next-version.js',
      'README.md', 'CLAUDE.md', '.gitignore', 'playwright.config.ts', 'vitest.config.mts']) {
      expect(affectsApp(file), file).toBe(false);
    }
  });
});

describe('planRelease', () => {
  const base = {
    packageVersion: '1.0.0',
    tags: ['v1.0.0'],
    headTags: [],
    latestIsAncestor: true,
    changedFiles: ['src/app/app.component.ts'],
    event: 'push',
    ref: 'refs/heads/main',
  };

  it('publica la siguiente versión cuando llega a main un cambio de la app', () => {
    expect(planRelease(base)).toMatchObject({ version: '1.0.1', publish: true });
    expect(planRelease({ ...base, event: 'workflow_dispatch' })).toMatchObject({ version: '1.0.1', publish: true });
  });

  it('publica la primera versión aunque no haya ninguna antes', () => {
    expect(planRelease({ ...base, tags: [], changedFiles: [] })).toMatchObject({ version: '1.0.0', publish: true });
  });

  it('en una pull request solo prueba, y dice qué versión saldría', () => {
    const plan = planRelease({ ...base, event: 'pull_request', ref: 'refs/pull/3/merge' });
    expect(plan).toMatchObject({ version: '1.0.1', publish: false });
    expect(plan.reason).toContain('1.0.1');
  });

  it('no publica desde otra rama', () => {
    expect(planRelease({ ...base, event: 'workflow_dispatch', ref: 'refs/heads/pruebas' }).publish).toBe(false);
  });

  it('no vuelve a publicar un commit que ya tiene versión', () => {
    expect(planRelease({ ...base, headTags: ['v1.0.0'] })).toMatchObject({ version: '1.0.0', publish: false });
  });

  it('no publica un commit más antiguo que la última versión publicada', () => {
    expect(planRelease({ ...base, latestIsAncestor: false }).publish).toBe(false);
  });

  it('no publica si solo han cambiado documentos, pruebas o la integración continua', () => {
    const onlyDocs = ['docs/plan.md', 'README.md', 'tests/e2e/datos.spec.ts', '.github/workflows/ci.yml'];
    expect(planRelease({ ...base, changedFiles: onlyDocs }).publish).toBe(false);
    expect(planRelease({ ...base, changedFiles: [...onlyDocs, 'src/styles.css'] }).publish).toBe(true);
  });
});

describe('el script con git de verdad', () => {
  let dir: string;
  let env: NodeJS.ProcessEnv;

  beforeEach(() => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'taller-version-'));
    dir = path.join(root, 'repo');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(root, 'gitconfig'), '');
    // Sin la configuración de git de quien ejecuta las pruebas, ni las variables de GitHub Actions.
    env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(GIT|GITHUB)_/.test(key)));
    Object.assign(env, {
      GIT_CONFIG_GLOBAL: path.join(root, 'gitconfig'),
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Pruebas',
      GIT_AUTHOR_EMAIL: 'pruebas@example.invalid',
      GIT_COMMITTER_NAME: 'Pruebas',
      GIT_COMMITTER_EMAIL: 'pruebas@example.invalid',
    });
    git('init', '-q', '-b', 'main');
  });

  afterEach(() => {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true, maxRetries: 5 });
  });

  function git(...args: string[]) {
    const result = spawnSync('git', args, { cwd: dir, env, encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(0);
  }

  function commit(files: Record<string, string>) {
    for (const [name, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      fs.writeFileSync(path.join(dir, name), content);
    }
    git('add', '.');
    git('commit', '-q', '-m', Object.keys(files).join(' '));
  }

  function run(extra: NodeJS.ProcessEnv = {}) {
    const result = spawnSync(process.execPath, [SCRIPT], {
      cwd: dir,
      env: { ...env, GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main', ...extra },
      encoding: 'utf8',
    });
    expect(result.status, result.stderr).toBe(0);
    return { output: result.stdout, reason: result.stderr.trim() };
  }

  it('la primera versión, una ya publicada, solo documentos, un arreglo y un commit antiguo', () => {
    commit({ 'package.json': '{ "version": "1.0.0" }', 'src/app.ts': 'uno' });
    const summary = path.join(path.dirname(dir), 'resumen.md');
    expect(run({ GITHUB_STEP_SUMMARY: summary }).output).toBe('version=1.0.0\npublicar=true\n');
    expect(fs.readFileSync(summary, 'utf8')).toContain('Se publica la versión 1.0.0.');

    git('tag', 'v1.0.0');
    expect(run().output).toBe('version=1.0.0\npublicar=false\n');

    commit({ 'docs/notas.md': 'notas', 'README.md': 'léeme' });
    expect(run()).toEqual({ output: 'version=1.0.1\npublicar=false\n', reason: expect.stringContaining('solo han cambiado documentos') });

    commit({ 'src/app.ts': 'dos' });
    expect(run().output).toBe('version=1.0.1\npublicar=true\n');

    git('tag', 'v1.0.1');
    git('checkout', '-q', 'HEAD~1');
    expect(run()).toEqual({ output: 'version=1.0.2\npublicar=false\n', reason: expect.stringContaining('no es anterior a este commit') });
  }, 30_000);
});
