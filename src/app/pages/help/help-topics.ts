export interface HelpTopic {
  /** Dirección dentro de la ayuda: «/help/<route>». */
  route: string;
  label: string;
  group: string;
}

/** Temas de la ayuda, en el orden en que conviene leerlos. Cada uno tiene su ruta en `app.routing.ts`. */
export const HELP_TOPICS: readonly HelpTopic[] = [
  { route: 'introduction', label: 'Primeros pasos', group: 'Para empezar' },
  { route: 'materials', label: 'Materiales', group: 'Lo que usas' },
  { route: 'tools', label: 'Herramientas', group: 'Lo que usas' },
  { route: 'purchases', label: 'Compras', group: 'Lo que usas' },
  { route: 'products', label: 'Productos y variantes', group: 'Lo que haces' },
  { route: 'production', label: 'Piezas hechas', group: 'Lo que haces' },
  { route: 'prices', label: 'Cómo se calcula el precio', group: 'Lo que haces' },
  { route: 'clients', label: 'Clientes', group: 'Lo que vendes' },
  { route: 'orders', label: 'Encargos', group: 'Lo que vendes' },
  { route: 'sales', label: 'Ventas', group: 'Lo que vendes' },
  { route: 'deleting', label: 'Borrar cosas', group: 'Tus datos' },
  { route: 'backups', label: 'Copias de seguridad', group: 'Tus datos' },
];

/** Los temas agrupados para el menú de la ayuda. */
export function helpGroups(topics: readonly HelpTopic[] = HELP_TOPICS): { name: string; topics: HelpTopic[] }[] {
  const groups: { name: string; topics: HelpTopic[] }[] = [];
  for (const topic of topics) {
    const group = groups.find((item) => item.name === topic.group);
    if (group) {
      group.topics.push(topic);
    } else {
      groups.push({ name: topic.group, topics: [topic] });
    }
  }
  return groups;
}

/** El tema que se está viendo, según la dirección («/help/materials» → materiales). Sin tema, el primero. */
export function currentHelpTopic(url: string, topics: readonly HelpTopic[] = HELP_TOPICS): HelpTopic | undefined {
  const route = url.replace(/^[#/]+/, '').split(/[?#]/)[0].split('/')[1];
  return route ? topics.find((topic) => topic.route === route) : topics[0];
}
