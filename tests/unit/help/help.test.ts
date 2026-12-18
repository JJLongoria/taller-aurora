import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { currentHelpTopic, HELP_TOPICS, helpGroups } from 'src/app/pages/help/help-topics';

const ROOT = path.resolve(__dirname, '../../..');
const HELP_PAGES = path.join(ROOT, 'src/app/pages/help/pages');
const HELP_IMAGES = path.join(ROOT, 'src/assets/img/help');

function helpTemplates(): { file: string; html: string }[] {
  return fs.readdirSync(HELP_PAGES).flatMap((folder) => fs.readdirSync(path.join(HELP_PAGES, folder))
    .filter((file) => file.endsWith('.html'))
    .map((file) => ({ file: `${folder}/${file}`, html: fs.readFileSync(path.join(HELP_PAGES, folder, file), 'utf8') })));
}

function matches(text: string, pattern: RegExp): string[] {
  return Array.from(text.matchAll(pattern), (match) => match[1]);
}

describe('temas de la ayuda', () => {
  it('cada tema tiene su ruta y su página', () => {
    const routing = fs.readFileSync(path.join(ROOT, 'src/app/app.routing.ts'), 'utf8');
    const helpRoutes = routing.slice(routing.indexOf("path: 'help'"));
    for (const topic of HELP_TOPICS) {
      expect(helpRoutes, topic.route).toMatch(new RegExp(`path: '${topic.route}', component: \\w+Component`));
    }
    expect(new Set(HELP_TOPICS.map((topic) => topic.route)).size).toBe(HELP_TOPICS.length);
    expect(helpTemplates()).toHaveLength(HELP_TOPICS.length);
  });

  it('ninguna página de la ayuda mete una página dentro de otra (U31)', () => {
    for (const { file, html } of helpTemplates()) {
      expect(html, file).not.toContain('<app-page');
      expect(html, file).toMatch(/^<article class="help-topic">/);
    }
  });

  it('los enlaces entre temas van a temas que existen', () => {
    const routes = HELP_TOPICS.map((topic) => topic.route);
    for (const { file, html } of helpTemplates()) {
      for (const link of matches(html, /routerLink="\/help\/([\w-]+)"/g)) {
        expect(routes, `${file} → ${link}`).toContain(link);
      }
    }
  });

  it('se agrupan en el orden de lectura', () => {
    const groups = helpGroups();
    expect(groups.map((group) => group.name)).toEqual(['Para empezar', 'Lo que usas', 'Lo que haces', 'Lo que vendes', 'Tus datos']);
    expect(groups.flatMap((group) => group.topics)).toEqual(HELP_TOPICS);
  });

  it('sabe qué tema se está viendo', () => {
    expect(currentHelpTopic('/help/prices')?.label).toBe('Cómo se calcula el precio');
    expect(currentHelpTopic('/help')?.route).toBe('introduction');
    expect(currentHelpTopic('/help/no-existe')).toBeUndefined();
  });
});

describe('capturas de la ayuda', () => {
  const referenced = new Set(helpTemplates().flatMap(({ html }) => matches(html, /assets\/img\/help\/([\w-]+)\.png/g)));
  const generated = new Set(matches(fs.readFileSync(path.join(ROOT, 'tests/capturas/ayuda.spec.ts'), 'utf8'), /shot\('([\w-]+)'/g));
  const files = new Set(fs.readdirSync(HELP_IMAGES).filter((file) => file.endsWith('.png')).map((file) => file.slice(0, -4)));

  it('cada captura que usa la ayuda existe y la hace `npm run capturas-ayuda`', () => {
    expect(referenced.size).toBeGreaterThan(10);
    for (const name of referenced) {
      expect(files, name).toContain(name);
      expect(generated, name).toContain(name);
    }
  });

  it('no quedan capturas viejas sin usar', () => {
    expect([...files].filter((name) => !referenced.has(name))).toEqual([]);
    expect([...generated].filter((name) => !referenced.has(name))).toEqual([]);
  });
});
